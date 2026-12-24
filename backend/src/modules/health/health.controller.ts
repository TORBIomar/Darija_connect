import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "Verifie la sante de l'API, de PostgreSQL/pgvector et la config IA",
  })
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    const extensions = await this.prisma.$queryRaw<Array<{ extname: string }>>`
      SELECT extname FROM pg_extension WHERE extname IN ('vector', 'pg_trgm')
    `;
    const extNames = extensions.map((e) => e.extname);

    const llmUrl = this.config.get<string>('LLM_BASE_URL') ?? '';
    const llmModel = this.config.get<string>('LLM_MODEL') ?? '';
    const llmKey = this.config.get<string>('LLM_API_KEY') ?? '';
    const embUrl = this.config.get<string>('EMBEDDING_BASE_URL') ?? llmUrl;
    const embModel = this.config.get<string>('EMBEDDING_MODEL') ?? '';
    const embKey = this.config.get<string>('EMBEDDING_API_KEY') ?? llmKey;
    const isLocalUrl = (u: string) =>
      u.includes('localhost') ||
      u.includes('127.0.0.1') ||
      u.includes('host.docker.internal');

    return {
      status: 'ok',
      database: 'connected',
      extensions: {
        pgvector: extNames.includes('vector'),
        pg_trgm: extNames.includes('pg_trgm'),
      },
      aiConfigured: {
        llm: Boolean(llmUrl && llmModel && (llmKey || isLocalUrl(llmUrl))),
        llmModel: llmModel || null,
        embeddings: Boolean(embUrl && embModel && (embKey || isLocalUrl(embUrl))),
        embeddingModel: embModel || null,
      },
      voiceEnabled: this.config.get<string>('VOICE_ENABLED') === 'true',
      timestamp: new Date().toISOString(),
    };
  }
}