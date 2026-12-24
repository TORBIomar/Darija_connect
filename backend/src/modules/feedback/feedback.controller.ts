import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateFeedbackDto } from './dto/feedback.dto';

@ApiTags('Feedback')
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @ApiOperation({ summary: 'Enregistre un feedback anonymise sur une reponse' })
  submit(@Body() dto: CreateFeedbackDto) {
    return this.prisma.feedback.upsert({
      where: { messageId: dto.messageId },
      create: {
        messageId: dto.messageId,
        rating: dto.rating,
        helpful: dto.helpful,
        comment: dto.comment?.trim() || null,
      },
      update: {
        rating: dto.rating,
        helpful: dto.helpful,
        comment: dto.comment?.trim() || null,
      },
    });
  }
}