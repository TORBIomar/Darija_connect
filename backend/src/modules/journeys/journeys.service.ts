import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  escapeXmlAttribute,
  escapeXmlContent,
} from '../../common/security/prompt-injection.util';
import { DarijaProcessorService } from '../language-processing/darija-processor.service';
import { RagPipelineService } from '../rag/rag-pipeline.service';
import {
  LLM_PROVIDER,
  type LlmProvider,
} from '../ai-orchestration/ai-providers.interface';

@Injectable()
export class JourneysService {
  constructor(
    private readonly config: ConfigService,
    private readonly darija: DarijaProcessorService,
    private readonly rag: RagPipelineService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async generate(query: string, targetLang?: string) {
    const analysis = this.darija.analyze(query);
    const chunks = await this.rag.retrieveRelevantChunks(analysis);
    const minSim = Number(this.config.get<string>('RAG_MIN_SIMILARITY') ?? 0.35);

    if (chunks.length === 0 || (chunks[0]?.score ?? 0) < minSim) {
      return {
        status: 'INSUFFICIENT_SOURCES',
        message:
          'Aucune source officielle suffisante dans le corpus pour generer un parcours fiable.',
        journey: null,
      };
    }

    const context = chunks
      .map(
        (c, i) =>
          `<document id="S${i + 1}" title="${escapeXmlAttribute(c.documentTitle)}" organization="${escapeXmlAttribute(c.organization)}" url="${escapeXmlAttribute(c.officialUrl)}">\n${escapeXmlContent(c.content)}\n</document>`,
      )
      .join('\n\n');

    const lang = targetLang && targetLang !== 'auto' ? targetLang : analysis.detectedLang;

    const raw = await this.llm.generate({
      jsonMode: true,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content: [
            'Genere un parcours administratif structure UNIQUEMENT a partir des balises <document>.',
            `Langue : ${lang}. Ne cree aucune piece ni etape non mentionnee dans les sources.`,
            'Retourne uniquement du JSON : {"title":"...","organization":"...","summary":"...","conditions":["..."],"requiredDocuments":["..."],"steps":[{"id":"1","title":"...","detail":"..."}],"citedLabels":["S1"]}.',
          ].join('\n'),
        },
        {
          role: 'user',
          content: `${context}\n\nDemarche demandee : ${query}`,
        },
      ],
    });

    const parsed = this.rag.parseJsonSafely(raw) as {
      title?: string;
      organization?: string;
      summary?: string;
      conditions?: string[];
      requiredDocuments?: string[];
      steps?: Array<{ id: string; title: string; detail: string }>;
      citedLabels?: string[];
    };

    const allowedUrls = new Map<string, { label: string; url: string }>();
    for (const c of chunks) {
      allowedUrls.set(c.officialUrl, { label: c.organization, url: c.officialUrl });
    }

    return {
      status: 'READY',
      journey: {
        title: parsed.title ?? query,
        organization: parsed.organization ?? chunks[0].organization,
        summary: parsed.summary ?? '',
        conditions: Array.isArray(parsed.conditions) ? parsed.conditions : [],
        requiredDocuments: Array.isArray(parsed.requiredDocuments)
          ? parsed.requiredDocuments
          : [],
        steps: Array.isArray(parsed.steps) ? parsed.steps : [],
        officialLinks: Array.from(allowedUrls.values()),
      },
    };
  }
}