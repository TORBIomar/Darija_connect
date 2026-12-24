import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './modules/health/health.module';
import { LanguageProcessingModule } from './modules/language-processing/language-processing.module';
import { AiOrchestrationModule } from './modules/ai-orchestration/ai-orchestration.module';
import { RagModule } from './modules/rag/rag.module';
import { SourcesModule } from './modules/sources/sources.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { JourneysModule } from './modules/journeys/journeys.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { VoiceModule } from './modules/voice/voice.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: Number(config.get<string>('RATE_LIMIT_TTL_MS') ?? 60_000),
          limit: Number(config.get<string>('RATE_LIMIT_MAX') ?? 30),
        },
      ],
    }),
    PrismaModule,
    HealthModule,
    LanguageProcessingModule,
    AiOrchestrationModule,
    RagModule,
    SourcesModule,
    DocumentsModule,
    ConversationsModule,
    JourneysModule,
    FeedbackModule,
    AnalyticsModule,
    VoiceModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}