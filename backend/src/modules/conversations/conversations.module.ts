import { Module } from '@nestjs/common';
import { LanguageProcessingModule } from '../language-processing/language-processing.module';
import { RagModule } from '../rag/rag.module';
import { ConversationsController } from './conversations.controller';

@Module({
  imports: [LanguageProcessingModule, RagModule],
  controllers: [ConversationsController],
})
export class ConversationsModule {}