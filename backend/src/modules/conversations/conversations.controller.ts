import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { isUUID } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { inspectAndSanitizePii } from '../../common/security/pii-sanitizer.util';
import {
  activeSession,
  requireSession,
  SESSION_HEADER,
  sessionExpiry,
} from '../../common/security/session-id.util';
import { detectPromptInjection } from '../../common/security/prompt-injection.util';
import { DarijaProcessorService } from '../language-processing/darija-processor.service';
import {
  resolveLanguage,
  textDirection,
  usesArabicScript,
} from '../language-processing/response-language';
import { RagPipelineService } from '../rag/rag-pipeline.service';
import { CreateConversationDto, SendMessageDto } from './dto/chat.dto';

const HISTORY_SIZE = 10;
const UNTITLED = 'Nouvelle démarche';

@ApiTags('Conversations')
@Controller('conversations')
export class ConversationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly darija: DarijaProcessorService,
    private readonly rag: RagPipelineService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Cree une nouvelle conversation (session anonyme)' })
  async createConversation(@Body() dto: CreateConversationDto) {
    const expiresAt = sessionExpiry();
    let sessionId = dto.sessionId;
    const renewed = sessionId
      ? await this.prisma.anonymousSession.updateMany({
          where: activeSession(sessionId),
          data: { expiresAt },
        })
      : null;

    if (!sessionId || !renewed?.count) {
      const session = await this.prisma.anonymousSession.create({
        data: {
          preferredLang: dto.preferredLang ?? 'auto',
          expiresAt,
        },
      });
      sessionId = session.id;
    }

    return this.prisma.conversation.create({
      data: { sessionId, title: UNTITLED },
    });
  }

  @Get()
  @ApiOperation({ summary: "Liste les conversations d'une session anonyme" })
  async listBySession(
    @Headers(SESSION_HEADER) sessionId?: string,
  ) {
    if (!sessionId || !isUUID(sessionId)) return [];

    return this.prisma.conversation.findMany({
      where: { session: activeSession(sessionId) },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        sessionId: true,
        title: true,
        detectedLang: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { messages: true } },
      },
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Recupere une conversation avec ses messages et citations' })
  async getConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers(SESSION_HEADER) sessionHeader?: string,
  ) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id, session: requireSession(sessionHeader) },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { citations: true, feedback: true },
        },
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation introuvable.');
    }
    return {
      ...conversation,
      messages: conversation.messages.map((m) => ({
        ...m,
        direction: textDirection(m.detectedLang, m.content),
      })),
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Supprime une conversation anonyme' })
  async deleteConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers(SESSION_HEADER) sessionHeader?: string,
  ) {
    const { count } = await this.prisma.conversation.deleteMany({
      where: { id, session: requireSession(sessionHeader) },
    });
    if (count === 0) throw new NotFoundException('Conversation introuvable.');
    return { deleted: true, id };
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envoie une question au pipeline Darija + RAG verifie' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
    @Headers(SESSION_HEADER) sessionHeader?: string,
  ) {
    const startedAt = performance.now();

    const conv = await this.prisma.conversation.findFirst({
      where: { id, session: requireSession(sessionHeader) },
    });
    if (!conv) {
      throw new NotFoundException('Conversation introuvable.');
    }

    const analysis = this.darija.analyze(dto.content);
    const answerLang = resolveLanguage(
      analysis.detectedLang,
      dto.preferredLang,
    );

    const pii = inspectAndSanitizePii(dto.content);
    if (pii.hasSensitiveData) {
      const types = pii.detectedTypes.join(', ');
      return this.refusal(
        'PII_WARNING',
        answerLang,
        `Votre message contient des données personnelles (${types}). Il n'a été ni enregistré, ni envoyé au modèle d'IA. Reformulez-le sans ces informations.`,
        `الرسالة ديالك فيها معلومات شخصية (${types}). ما تسجلاتش وما تصيفطاتش للذكاء الاصطناعي. عاود كتبها بلا هاد المعلومات.`,
        startedAt,
      );
    }

    if (detectPromptInjection(dto.content)) {
      return this.refusal(
        'OUT_OF_SCOPE',
        answerLang,
        'Ce message contient des instructions destinées au système. DarijaConnect répond uniquement aux questions sur les démarches administratives.',
        'هاد الرسالة فيها تعليمات موجهة للنظام. DarijaConnect كيجاوب غير على الأسئلة ديال المساطر الإدارية.',
        startedAt,
      );
    }

    const historyRows = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_SIZE,
    });
    historyRows.reverse();

    const askedAt = new Date();
    const ragResult = await this.rag.execute(
      analysis,
      historyRows.map((m) => ({
        role: m.role === 'USER' ? 'user' : 'assistant',
        content: m.content,
      })),
      dto.preferredLang,
    );

    const latencyMs = Math.round(performance.now() - startedAt);
    // Question et reponse sont enregistrees ensemble, une fois la reponse obtenue :
    // un nouvel essai apres une panne ne cree donc pas de doublon.
    const [, assistantMsg] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId: id,
          role: 'USER',
          content: analysis.originalQuery,
          detectedLang: analysis.detectedLang,
          createdAt: askedAt,
        },
      }),
      this.prisma.message.create({
        data: {
          conversationId: id,
          role: 'ASSISTANT',
          content: ragResult.answer,
          detectedLang: answerLang,
          status: ragResult.status,
          followUps: ragResult.followUps,
          uncertaintyNote: ragResult.uncertaintyNote,
          latencyMs,
          createdAt: new Date(Math.max(Date.now(), askedAt.getTime() + 1)),
          citations: {
            create: ragResult.citations.map((c) => ({
              chunkId: c.chunkId,
              label: c.label,
              documentTitle: c.documentTitle,
              organization: c.organization,
              officialUrl: c.officialUrl,
              similarityScore: c.similarityScore,
              excerpt: c.excerpt,
            })),
          },
        },
      }),
      this.prisma.conversation.update({
        where: { id },
        data: {
          updatedAt: new Date(),
          session: { update: { expiresAt: sessionExpiry() } },
          // Une salutation ne dit pas de quoi parle la discussion.
          ...(conv.title === UNTITLED && !analysis.smallTalk
            ? {
                title: analysis.originalQuery.slice(0, 72),
                detectedLang: analysis.detectedLang,
              }
            : {}),
        },
      }),
    ]);

    return {
      messageId: assistantMsg.id,
      status: ragResult.status,
      answer: ragResult.answer,
      detectedLang: answerLang,
      direction: textDirection(answerLang, ragResult.answer),
      followUps: ragResult.followUps,
      citations: ragResult.citations,
      uncertaintyNote: ragResult.uncertaintyNote,
      latencyMs,
    };
  }

  /** Reponse immediate, sans enregistrement ni appel au modele. */
  private refusal(
    status: 'PII_WARNING' | 'OUT_OF_SCOPE',
    lang: string,
    french: string,
    arabic: string,
    startedAt: number,
  ) {
    const inArabic = usesArabicScript(lang);
    return {
      status,
      answer: inArabic ? arabic : french,
      detectedLang: inArabic ? lang : 'fr',
      direction: inArabic ? 'rtl' : 'ltr',
      followUps: [],
      citations: [],
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }
}
