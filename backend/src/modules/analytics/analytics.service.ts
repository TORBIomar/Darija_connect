import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [totalConversations, messages, feedbacks, sourcesCount, docsCount] =
      await Promise.all([
        this.prisma.conversation.count(),
        this.prisma.message.findMany({
          where: { role: 'ASSISTANT' },
          select: {
            status: true,
            detectedLang: true,
            latencyMs: true,
            citations: { select: { id: true, organization: true } },
          },
        }),
        this.prisma.feedback.findMany({
          select: { rating: true, helpful: true },
        }),
        this.prisma.officialSource.count({ where: { verified: true } }),
        this.prisma.document.count({ where: { status: 'INDEXED' } }),
      ]);

    const totalResponses = messages.length;
    const citedResponses = messages.filter((m) => m.citations.length > 0).length;
    const insufficientCount = messages.filter(
      (m) => m.status === 'INSUFFICIENT_SOURCES',
    ).length;
    const outOfScopeCount = messages.filter(
      (m) => m.status === 'OUT_OF_SCOPE',
    ).length;

    const latencies = messages
      .map((m) => m.latencyMs)
      .filter((v): v is number => typeof v === 'number')
      .sort((a, b) => a - b);

    const percentile = (p: number) =>
      latencies.length === 0
        ? null
        : latencies[
            Math.min(
              latencies.length - 1,
              Math.floor((p / 100) * latencies.length),
            )
          ];

    const languageBreakdown: Record<string, number> = {};
    const statusBreakdown: Record<string, number> = {};
    const topOrganizations: Record<string, number> = {};

    for (const msg of messages) {
      const langKey = msg.detectedLang ?? 'unknown';
      languageBreakdown[langKey] = (languageBreakdown[langKey] ?? 0) + 1;
      const statusKey = msg.status ?? 'UNKNOWN';
      statusBreakdown[statusKey] = (statusBreakdown[statusKey] ?? 0) + 1;
      for (const c of msg.citations) {
        topOrganizations[c.organization] =
          (topOrganizations[c.organization] ?? 0) + 1;
      }
    }

    const avgRating =
      feedbacks.length === 0
        ? null
        : Number(
            (
              feedbacks.reduce((acc, f) => acc + f.rating, 0) / feedbacks.length
            ).toFixed(2),
          );

    return {
      totalConversations,
      totalResponses,
      verifiedSourcesCount: sourcesCount,
      indexedDocumentsCount: docsCount,
      sourcedRatePercent:
        totalResponses === 0
          ? null
          : Number(((citedResponses / totalResponses) * 100).toFixed(1)),
      insufficientCount,
      outOfScopeCount,
      medianLatencyMs: percentile(50),
      p95LatencyMs: percentile(95),
      languageBreakdown,
      statusBreakdown,
      topOrganizations,
      feedbackCount: feedbacks.length,
      averageRating: avgRating,
      helpfulRatePercent:
        feedbacks.length === 0
          ? null
          : Number(
              (
                (feedbacks.filter((f) => f.helpful).length / feedbacks.length) *
                100
              ).toFixed(1),
            ),
    };
  }
}