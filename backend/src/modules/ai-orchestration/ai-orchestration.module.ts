import { Module } from '@nestjs/common';
import {
  EMBEDDING_PROVIDER,
  LLM_PROVIDER,
} from './ai-providers.interface';
import {
  OpenAiCompatibleEmbeddingProvider,
  OpenAiCompatibleLlmProvider,
} from './openai-compatible.provider';

@Module({
  providers: [
    { provide: LLM_PROVIDER, useClass: OpenAiCompatibleLlmProvider },
    { provide: EMBEDDING_PROVIDER, useClass: OpenAiCompatibleEmbeddingProvider },
  ],
  exports: [LLM_PROVIDER, EMBEDDING_PROVIDER],
})
export class AiOrchestrationModule {}