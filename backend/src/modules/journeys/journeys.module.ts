import { Module } from '@nestjs/common';
import { AiOrchestrationModule } from '../ai-orchestration/ai-orchestration.module';
import { LanguageProcessingModule } from '../language-processing/language-processing.module';
import { RagModule } from '../rag/rag.module';
import { JourneysController } from './journeys.controller';
import { JourneysService } from './journeys.service';

@Module({
  imports: [AiOrchestrationModule, LanguageProcessingModule, RagModule],
  controllers: [JourneysController],
  providers: [JourneysService],
})
export class JourneysModule {}