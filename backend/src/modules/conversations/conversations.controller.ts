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
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../../prisma/prisma.service';
import { inspectAndSanitizePii } from '../../common/security/pii-sanitizer.util';
import { detectPromptInjection } from '../../common/security/prompt-injection.util';
import { DarijaProcessorService } from '../language-processing/darija-processor.service';
import { RagPipelineService } from '../rag/rag-pipeline.service';
import { CreateConversationDto, SendMessageDto } from './dto/chat.dto';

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
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);
    let session = dto.sessionId
      ? await this.prisma.anonymousSession.findUnique({
          where: { id: dto.sessionId },
        })
      : null;

    if (!session) {
      session = await this.prisma.anonymousSession.create({
        data: {
          preferredLang: dto.preferredLang ?? 'auto',
          expiresAt,
        },
      });
    }

    const conversation = await this.prisma.conversation.create({
      data: {
        sessionId: session.id,
        title: 'Nouvelle demarche',
      },
    });
    return { ...conversation, sessionId: session.id };
  }

  @Get()
  @ApiOperation({ summary: "Liste les conversations d'une session anonyme" })
  async listBySession(
    @Query('sessionId') querySessionId?: string,
    @Headers('x-session-id') headerSessionId?: string,
  ) {
    const sessionId = headerSessionId ?? querySessionId;
    if (!sessionId) return [];
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(sessionId)) return [];

    return this.prisma.conversation.findMany({
      where: { sessionId },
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
  async getConversation(@Param('id', ParseUUIDPipe) id: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id },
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
    return conversation;
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Supprime une conversation anonyme' })
  async deleteConversation(@Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.conversation.delete({ where: { id } });
    return { deleted: true, id };
  }

  @Post(':id/messages')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Envoie une question au pipeline Darija + RAG verifie' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    const startedAt = performance.now();

    const conv = await this.prisma.conversation.findUnique({ where: { id } });
    if (!conv) {
      throw new NotFoundException('Conversation introuvable.');
    }

    const pii = inspectAndSanitizePii(dto.content);
    if (pii.hasSensitiveData) {
      return {
        status: 'PII_WARNING',
        answer: `Attention : pour votre securite, ne saisissez jamais de donnees personnelles sensibles (${pii.detectedTypes.join(', ')}). Votre message n'a pas ete enregistre ni envoye au modele d'IA. Reformulez sans identifiant personnel.`,
        detectedLang: 'fr',
        direction: 'ltr',
        followUps: [],
        citations: [],
        latencyMs: Math.round(performance.now() - startedAt),
      };
    }

    if (detectPromptInjection(dto.content)) {
      return {
        status: 'OUT_OF_SCOPE',
        answer:
          "Votre message contient des instructions systeme non autorisees. DarijaConnect repond uniquement aux questions d'orientation administrative.",
        detectedLang: 'fr',
        direction: 'ltr',
        followUps: [],
        citations: [],
        latencyMs: Math.round(performance.now() - startedAt),
      };
    }

    const analysis = this.darija.analyze(dto.content);
    const historyRows = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });

    await this.prisma.message.create({
      data: {
        conversationId: id,
        role: 'USER',
        content: analysis.originalQuery,
        detectedLang: analysis.detectedLang,
      },
    });

    if (historyRows.length === 0) {
      await this.prisma.conversation.update({
        where: { id },
        data: {
          title: analysis.originalQuery.slice(0, 72),
          detectedLang: analysis.detectedLang,
        },
      });
    }

    const ragResult = await this.rag.execute(
      analysis,
      historyRows.map((m) => ({
        role: m.role === 'USER' ? 'user' : 'assistant',
        content: m.content,
      })),
      dto.preferredLang,
    );

    const latencyMs = Math.round(performance.now() - startedAt);
    const assistantMsg = await this.prisma.message.create({
      data: {
        conversationId: id,
        role: 'ASSISTANT',
        content: ragResult.answer,
        detectedLang: analysis.detectedLang,
        status: ragResult.status,
        followUps: ragResult.followUps,
        latencyMs,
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
    });

    return {
      messageId: assistantMsg.id,
      status: ragResult.status,
      answer: ragResult.answer,
      detectedLang: analysis.detectedLang,
      direction: analysis.direction,
      followUps: ragResult.followUps,
      citations: ragResult.citations,
      uncertaintyNote: ragResult.uncertaintyNote,
      latencyMs,
    };
  }
}