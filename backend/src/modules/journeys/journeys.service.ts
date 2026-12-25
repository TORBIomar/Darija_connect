import { Inject, Injectable } from '@nestjs/common';
import { inspectAndSanitizePii } from '../../common/security/pii-sanitizer.util';
import {
  escapeXmlAttribute,
  escapeXmlContent,
} from '../../common/security/prompt-injection.util';
import { DarijaProcessorService } from '../language-processing/darija-processor.service';
import {
  languageRule,
  resolveLanguage,
} from '../language-processing/response-language';
import { RagPipelineService } from '../rag/rag-pipeline.service';
import {
  LLM_PROVIDER,
  type LlmProvider,
} from '../ai-orchestration/ai-providers.interface';

@Injectable()
export class JourneysService {
  constructor(
    private readonly darija: DarijaProcessorService,
    private readonly rag: RagPipelineService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async generate(query: string, targetLang?: string) {
    const pii = inspectAndSanitizePii(query);
    if (pii.hasSensitiveData) {
      return {
        status: 'PII_WARNING',
        message: `Données personnelles détectées (${pii.detectedTypes.join(', ')}). La demande n'a pas été transmise. Indiquez seulement le nom de la démarche.`,
        journey: null,
      };
    }

    const analysis = this.darija.analyze(query);
    const chunks = await this.rag.retrieveRelevantChunks(analysis);
    if (chunks.length === 0)
      return this.insufficientSources(analysis.officialSite);

    const context = chunks
      .map(
        (c, i) =>
          `<document id="S${i + 1}" title="${escapeXmlAttribute(c.documentTitle)}" organization="${escapeXmlAttribute(c.organization)}" url="${escapeXmlAttribute(c.officialUrl)}">\n${escapeXmlContent(c.content)}\n</document>`,
      )
      .join('\n\n');

    const lang = resolveLanguage(analysis.detectedLang, targetLang);

    const raw = await this.llm.generate({
      jsonMode: true,
      messages: [
        {
          role: 'system',
          content: [
            'Genere un parcours administratif structure UNIQUEMENT a partir des balises <document>.',
            `${languageRule(lang)} Ne cree aucune piece ni etape non mentionnee dans les sources.`,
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

    const requiredDocuments = Array.isArray(parsed.requiredDocuments)
      ? parsed.requiredDocuments
      : [];
    const steps = Array.isArray(parsed.steps) ? parsed.steps : [];
    if (requiredDocuments.length === 0 && steps.length === 0) {
      return this.insufficientSources(analysis.officialSite);
    }

    const allowedUrls = new Map<string, { label: string; url: string }>();
    for (const c of chunks) {
      allowedUrls.set(c.officialUrl, {
        label: c.organization,
        url: c.officialUrl,
      });
    }

    return {
      status: 'READY',
      journey: {
        title: parsed.title ?? query,
        organization: parsed.organization ?? chunks[0].organization,
        summary: parsed.summary ?? '',
        conditions: Array.isArray(parsed.conditions) ? parsed.conditions : [],
        requiredDocuments,
        steps,
        officialLinks: Array.from(allowedUrls.values()),
      },
    };
  }

  private insufficientSources(officialSite: string) {
    return {
      status: 'INSUFFICIENT_SOURCES',
      message: `Aucune source officielle indexée ne décrit assez précisément cette démarche. Vous trouverez l'information sur le site officiel :\n${officialSite}`,
      journey: null,
    };
  }
}
