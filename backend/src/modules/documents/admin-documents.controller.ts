import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { AdminKeyGuard } from '../../common/guards/admin-key.guard';
import { IngestFileMetaDto, IngestTextDto } from './dto/document.dto';
import { DocumentsIngestionService } from './documents-ingestion.service';

interface UploadedFilePayload {
  mimetype: string;
  buffer: Buffer;
  originalname: string;
  size: number;
}

@ApiTags('Admin Documents')
@ApiSecurity('admin-key')
@UseGuards(AdminKeyGuard)
@Controller('admin/documents')
export class AdminDocumentsController {
  constructor(private readonly ingestion: DocumentsIngestionService) {}

  @Get()
  @ApiOperation({ summary: 'Liste tous les documents et leur statut de fraicheur' })
  list() {
    return this.ingestion.listAll();
  }

  @Post('ingest')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Importe et indexe un fichier PDF, HTML ou TXT officiel' })
  ingestFile(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body() meta: IngestFileMetaDto,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('Fichier manquant (champ "file").');
    }
    return this.ingestion.ingestBuffer({
      sourceId: meta.sourceId,
      title: meta.title,
      language: meta.language ?? 'fr',
      mimeType: file.mimetype,
      buffer: file.buffer,
      sourceUpdatedAt: meta.sourceUpdatedAt
        ? new Date(meta.sourceUpdatedAt)
        : undefined,
    });
  }

  @Post('ingest-text')
  @ApiOperation({ summary: "Indexe directement le texte/HTML verifie d'une page officielle" })
  ingestText(@Body() dto: IngestTextDto) {
    return this.ingestion.ingestBuffer({
      sourceId: dto.sourceId,
      title: dto.title,
      language: dto.language ?? 'fr',
      mimeType: dto.mimeType ?? 'text/plain',
      buffer: Buffer.from(dto.content, 'utf8'),
      sourceUpdatedAt: dto.sourceUpdatedAt
        ? new Date(dto.sourceUpdatedAt)
        : undefined,
    });
  }

  @Post(':id/reindex')
  @ApiOperation({ summary: 'Re-decoupe et re-indexe un document dans pgvector' })
  reindex(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingestion.reindexDocument(id);
  }

  @Post('check-stale')
  @ApiOperation({ summary: 'Marque comme STALE les documents depassant le seuil de fraicheur' })
  checkStale() {
    return this.ingestion.markStaleDocuments();
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Supprime un document et ses chunks' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.ingestion.deleteDocument(id);
  }
}