import {
  Body,
  Controller,
  Headers,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { inspectAndSanitizePii } from '../../common/security/pii-sanitizer.util';
import {
  requireSessionId,
  SESSION_HEADER,
} from '../../common/security/session-id.util';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateFeedbackDto } from './dto/feedback.dto';

@ApiTags('Feedback')
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @ApiOperation({ summary: 'Enregistre un feedback anonymise sur une reponse' })
  async submit(
    @Body() dto: CreateFeedbackDto,
    @Headers(SESSION_HEADER) sessionHeader?: string,
  ) {
    const message = await this.prisma.message.findFirst({
      where: {
        id: dto.messageId,
        conversation: { sessionId: requireSessionId(sessionHeader) },
      },
      select: { id: true },
    });
    if (!message) throw new NotFoundException('Message introuvable.');

    const comment = dto.comment?.trim()
      ? inspectAndSanitizePii(dto.comment.trim()).sanitizedText
      : null;
    return this.prisma.feedback.upsert({
      where: { messageId: dto.messageId },
      create: {
        messageId: dto.messageId,
        rating: dto.rating,
        helpful: dto.helpful,
        comment,
      },
      update: {
        rating: dto.rating,
        helpful: dto.helpful,
        comment,
      },
    });
  }
}
