import { Module } from '@nestjs/common';
import { AiOrchestrationModule } from '../ai-orchestration/ai-orchestration.module';
import { RagModule } from '../rag/rag.module';
import { AdminDocumentsController } from './admin-documents.controller';
import { DocumentsExplainController } from './documents-explain.controller';
import { DocumentsExplainService } from './documents-explain.service';
import { DocumentsIngestionService } from './documents-ingestion.service';

@Module({
  imports: [AiOrchestrationModule, RagModule],
  controllers: [AdminDocumentsController, DocumentsExplainController],
  providers: [DocumentsIngestionService, DocumentsExplainService],
  exports: [DocumentsIngestionService],
})
export class DocumentsModule {}