import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import type { CreateSourceDto, UpdateSourceDto } from './dto/source.dto';

@Injectable()
export class SourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private get staleMs(): number {
    const days = Number(this.config.get<string>('SOURCE_STALE_DAYS') ?? 90);
    return days * 86_400_000;
  }

  async listPublic() {
    const sources = await this.prisma.officialSource.findMany({
      where: { verified: true },
      orderBy: [{ domain: 'asc' }, { name: 'asc' }],
      include: {
        documents: {
          select: {
            id: true,
            title: true,
            status: true,
            language: true,
            collectedAt: true,
            indexedAt: true,
          },
        },
      },
    });
    const now = Date.now();
    return sources.map((s) => ({
      ...s,
      isStale: now - s.collectedAt.getTime() > this.staleMs,
      indexedDocumentCount: s.documents.filter((d) => d.status === 'INDEXED')
        .length,
    }));
  }

  async listAllAdmin() {
    return this.prisma.officialSource.findMany({
      orderBy: { collectedAt: 'desc' },
      include: { _count: { select: { documents: true } } },
    });
  }

  async create(dto: CreateSourceDto) {
    return this.prisma.officialSource.create({
      data: {
        name: dto.name.trim(),
        organization: dto.organization.trim(),
        officialUrl: dto.officialUrl.trim(),
        domain: dto.domain,
        verified: dto.verified ?? false,
        lastReviewedAt: dto.verified ? new Date() : null,
      },
    });
  }

  async update(id: string, dto: UpdateSourceDto) {
    return this.prisma.officialSource.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.organization !== undefined
          ? { organization: dto.organization.trim() }
          : {}),
        ...(dto.domain !== undefined ? { domain: dto.domain } : {}),
        ...(dto.verified !== undefined
          ? { verified: dto.verified, lastReviewedAt: new Date() }
          : {}),
      },
    });
  }

  async remove(id: string) {
    return this.prisma.officialSource.delete({ where: { id } });
  }
}