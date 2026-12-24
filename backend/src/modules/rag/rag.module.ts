import { Module } from '@nestjs/common';
import { AiOrchestrationModule } from '../ai-orchestration/ai-orchestration.module';
import { LanguageProcessingModule } from '../language-processing/language-processing.module';
import { ChunkingService } from './chunking.service';
import { RagPipelineService } from './rag-pipeline.service';

@Module({
  imports: [AiOrchestrationModule, LanguageProcessingModule],
  providers: [ChunkingService, RagPipelineService],
  exports: [ChunkingService, RagPipelineService],
})
export class RagModule {}