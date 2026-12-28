import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import * as cheerio from 'cheerio';
import * as pdfParseModule from 'pdf-parse';
import { PrismaService } from '../../prisma/prisma.service';
import { cleanText } from '../../common/security/clean-text.util';
import { ChunkingService } from '../rag/chunking.service';
import {
  EMBEDDING_PROVIDER,
  type EmbeddingProvider,
} from '../ai-orchestration/ai-providers.interface';

const ALLOWED_MIMES = new Set(['application/pdf', 'text/html', 'text/plain']);

type PdfParserFn = (buf: Buffer) => Promise<{ text: string }>;
const parsePdf: PdfParserFn = (
  typeof pdfParseModule === 'function'
    ? pdfParseModule
    : (pdfParseModule as unknown as { default: PdfParserFn }).default
) as PdfParserFn;

@Injectable()
export class DocumentsIngestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly chunker: ChunkingService,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
  ) {}

  private get maxBytes(): number {
    return (
      Number(this.config.get<string>('MAX_UPLOAD_SIZE_MB') ?? 8) * 1024 * 1024
    );
  }

  private get staleDays(): number {
    return Number(this.config.get<string>('SOURCE_STALE_DAYS') ?? 90);
  }

  async listAll() {
    const docs = await this.prisma.document.findMany({
      orderBy: { collectedAt: 'desc' },
      select: {
        id: true,
        sourceId: true,
        title: true,
        language: true,
        mimeType: true,
        contentHash: true,
        status: true,
        sourceUpdatedAt: true,
        collectedAt: true,
        indexedAt: true,
        source: {
          select: {
            name: true,
            organization: true,
            officialUrl: true,
            verified: true,
          },
        },
        _count: { select: { chunks: true } },
      },
    });
    const staleThreshold = Date.now() - this.staleDays * 86_400_000;
    return docs.map((d) => ({
      ...d,
      chunkCount: d._count.chunks,
      isOlderThanThreshold: d.collectedAt.getTime() < staleThreshold,
    }));
  }

  async extractCleanText(buffer: Buffer, mimeType: string): Promise<string> {
    if (!ALLOWED_MIMES.has(mimeType)) {
      throw new BadRequestException(
        'Type MIME non autorise (PDF, HTML ou TXT uniquement).',
      );
    }
    if (buffer.length === 0 || buffer.length > this.maxBytes) {
      throw new BadRequestException('Taille de fichier invalide ou excessive.');
    }
    if (mimeType === 'application/pdf') {
      const magic = buffer.subarray(0, 5).toString('ascii');
      if (magic !== '%PDF-') {
        throw new BadRequestException(
          'Fichier PDF invalide (signature binaire incorrecte).',
        );
      }
      try {
        return cleanText((await parsePdf(buffer)).text);
      } catch {
        throw new BadRequestException(
          'Ce PDF est abîmé ou protégé par un mot de passe. Enregistrez-le à nouveau, ou collez son texte.',
        );
      }
    }
    if (mimeType === 'text/html') {
      const $ = cheerio.load(buffer.toString('utf8'));
      $('script, style, nav, footer, noscript, iframe').remove();
      return cleanText($('body').text().replace(/\s+/g, ' '));
    }
    return cleanText(buffer.toString('utf8'));
  }

  async ingestBuffer(params: {
    sourceId: string;
    title: string;
    language: 'fr' | 'ar' | 'darija_ar';
    mimeType: string;
    buffer: Buffer;
    sourceUpdatedAt?: Date;
  }) {
    const source = await this.prisma.officialSource.findUnique({
      where: { id: params.sourceId },
    });
    if (!source) {
      throw new NotFoundException('Source officielle introuvable.');
    }

    const extractedText = await this.extractCleanText(
      params.buffer,
      params.mimeType,
    );
    if (extractedText.length < 50) {
      throw new BadRequestException(
        'Contenu extractible insuffisant pour indexation (minimum 50 caracteres).',
      );
    }

    const contentHash = createHash('sha256')
      .update(extractedText)
      .digest('hex');
    const chunks = this.chunker.splitText(extractedText);
    const vectors = await this.embedChunks(params.title.trim(), chunks);

    const document = await this.prisma.document.create({
      data: {
        sourceId: params.sourceId,
        title: params.title.trim(),
        language: params.language,
        mimeType: params.mimeType,
        contentHash,
        rawContent: extractedText,
        status: 'PENDING',
        sourceUpdatedAt: params.sourceUpdatedAt ?? null,
      },
    });

    try {
      await this.insertChunks(
        document.id,
        params.title.trim(),
        chunks,
        vectors,
      );
      return await this.prisma.document.update({
        where: { id: document.id },
        data: { status: 'INDEXED', indexedAt: new Date() },
        include: { _count: { select: { chunks: true } } },
      });
    } catch (err) {
      await this.prisma.document.update({
        where: { id: document.id },
        data: { status: 'FAILED' },
      });
      throw err;
    }
  }

  async reindexDocument(documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
    });
    if (!doc) {
      throw new NotFoundException('Document introuvable.');
    }
    if (!doc.rawContent || doc.rawContent.trim().length < 50) {
      throw new BadRequestException(
        'Contenu brut absent pour ce document : reimportez le fichier.',
      );
    }

    const chunks = this.chunker.splitText(doc.rawContent);
    const vectors = await this.embedChunks(doc.title, chunks);

    await this.prisma.$transaction(async (tx) => {
      await tx.documentChunk.deleteMany({ where: { documentId: doc.id } });
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const vectorLiteral = `[${vectors[i]
          .map((v) => {
            const n = Number(v);
            if (!Number.isFinite(n)) throw new Error('Vecteur invalide.');
            return n.toFixed(6);
          })
          .join(',')}]`;
        const meta = JSON.stringify({
          title: doc.title,
          chunkIndex: chunk.index,
        });
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO "DocumentChunk" (id, "documentId", "chunkIndex", content, metadata, embedding)
          VALUES (gen_random_uuid(), ${doc.id}::uuid, ${chunk.index}, ${chunk.content}, ${meta}::jsonb, ${vectorLiteral}::vector)
        `);
      }
      await tx.document.update({
        where: { id: doc.id },
        data: { status: 'INDEXED', indexedAt: new Date() },
      });
    });

    return {
      documentId: doc.id,
      status: 'INDEXED',
      chunkCount: chunks.length,
    };
  }

  async markStaleDocuments() {
    const threshold = new Date(Date.now() - this.staleDays * 86_400_000);
    const result = await this.prisma.document.updateMany({
      where: { status: 'INDEXED', collectedAt: { lt: threshold } },
      data: { status: 'STALE' },
    });
    return { markedStale: result.count, thresholdDays: this.staleDays };
  }

  async deleteDocument(id: string) {
    return this.prisma.document.delete({ where: { id } });
  }

  /** Le milieu d'un long document ne dit plus de quoi il parle : le titre le rappelle. */
  private embedChunks(title: string, chunks: Array<{ content: string }>) {
    return this.embeddings.embed(chunks.map((c) => `${title}\n${c.content}`));
  }

  private async insertChunks(
    documentId: string,
    title: string,
    chunks: Array<{ index: number; content: string }>,
    vectors: number[][],
  ) {
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const vectorLiteral = `[${vectors[i]
        .map((v) => {
          const n = Number(v);
          if (!Number.isFinite(n)) throw new Error('Vecteur invalide.');
          return n.toFixed(6);
        })
        .join(',')}]`;
      const meta = JSON.stringify({ title, chunkIndex: chunk.index });
      await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO "DocumentChunk" (id, "documentId", "chunkIndex", content, metadata, embedding)
        VALUES (gen_random_uuid(), ${documentId}::uuid, ${chunk.index}, ${chunk.content}, ${meta}::jsonb, ${vectorLiteral}::vector)
      `);
    }
  }
}
