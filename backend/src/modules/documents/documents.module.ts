import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { AiOrchestrationModule } from '../ai-orchestration/ai-orchestration.module';
import { RagModule } from '../rag/rag.module';
import { AdminDocumentsController } from './admin-documents.controller';
import { DocumentsExplainController } from './documents-explain.controller';
import { DocumentsExplainService } from './documents-explain.service';
import { DocumentsIngestionService } from './documents-ingestion.service';

@Module({
  imports: [
    AiOrchestrationModule,
    RagModule,
    // Interrompt un envoi trop lourd au lieu de le charger en memoire.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        limits: {
          fileSize:
            Number(config.get<string>('MAX_UPLOAD_SIZE_MB') ?? 8) * 1024 * 1024,
        },
      }),
    }),
  ],
  controllers: [AdminDocumentsController, DocumentsExplainController],
  providers: [DocumentsIngestionService, DocumentsExplainService],
  exports: [DocumentsIngestionService],
})
export class DocumentsModule {}