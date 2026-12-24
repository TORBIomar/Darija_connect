import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExplainTextDto } from './dto/document.dto';
import { DocumentsExplainService } from './documents-explain.service';
import { DocumentsIngestionService } from './documents-ingestion.service';

interface UploadedFilePayload {
  mimetype: string;
  buffer: Buffer;
  size: number;
}

@ApiTags('Document Explainer')
@Controller('documents')
export class DocumentsExplainController {
  constructor(
    private readonly explainer: DocumentsExplainService,
    private readonly ingestion: DocumentsIngestionService,
  ) {}

  @Post('explain')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Explique un texte de document administratif public sans le stocker',
  })
  explainText(@Body() dto: ExplainTextDto) {
    return this.explainer.explain({
      content: dto.content,
      targetLang: dto.targetLang ?? 'darija_ar',
      question: dto.question,
    });
  }

  @Post('explain-file')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Extrait et explique un fichier public (PDF/HTML/TXT) sans stockage',
  })
  async explainFile(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body('targetLang') targetLang?: 'darija_ar' | 'ar' | 'fr',
    @Body('question') question?: string,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Fichier manquant (champ "file").');
    }
    const text = await this.ingestion.extractCleanText(
      file.buffer,
      file.mimetype,
    );
    return this.explainer.explain({
      content: text,
      targetLang: targetLang ?? 'darija_ar',
      question,
    });
  }
}