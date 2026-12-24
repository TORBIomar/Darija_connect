import { Module } from '@nestjs/common';
import { DarijaProcessorService } from './darija-processor.service';

@Module({
  providers: [DarijaProcessorService],
  exports: [DarijaProcessorService],
})
export class LanguageProcessingModule {}