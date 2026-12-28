import { Inject, Injectable } from '@nestjs/common';
import { inspectAndSanitizePii } from '../../common/security/pii-sanitizer.util';
import {
  detectPromptInjection,
  escapeXmlAttribute,
  escapeXmlContent,
} from '../../common/security/prompt-injection.util';
import { DarijaProcessorService } from '../language-processing/darija-processor.service';
import {
  languageRule,
  resolveLanguage,
} from '../language-processing/response-language';
import {
  replyLanguage,
  SYSTEM_MESSAGES,
} from '../language-processing/system-messages';
import { AnswerCache } from '../ai-orchestration/answer-cache';
import {
  expectedScript,
  generateJson,
  text,
  textList,
} from '../ai-orchestration/generate-json';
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
    private readonly cache: AnswerCache,
  ) {}

  async generate(query: string, targetLang?: string) {
    const analysis = this.darija.analyze(query);
    const lang = resolveLanguage(analysis.detectedLang, targetLang);
    const messages = SYSTEM_MESSAGES[replyLanguage(lang)];

    const pii = inspectAndSanitizePii(query);
    if (pii.hasSensitiveData) {
      return this.refusal(
        'PII_WARNING',
        messages.personalData(pii.detectedTypes.join(', ')),
      );
    }
    if (detectPromptInjection(query)) {
      return this.refusal('OUT_OF_SCOPE', messages.injection);
    }
    if (analysis.isOutOfScopeCandidate) {
      return this.refusal('OUT_OF_SCOPE', messages.outOfScope);
    }
    if (analysis.isVagueRequest || analysis.smallTalk) {
      return this.refusal('CLARIFICATION', messages.chooseProcedure);
    }

    const insufficient = () =>
      this.refusal(
        'INSUFFICIENT_SOURCES',
        messages.insufficientSources(analysis.officialSite),
      );
    const chunks = await this.rag.retrieveRelevantChunks(analysis);
    if (chunks.length === 0) return insufficient();

    const context = chunks
      .map(
        (c, i) =>
          `<document id="S${i + 1}" title="${escapeXmlAttribute(c.documentTitle)}" organization="${escapeXmlAttribute(c.organization)}" url="${escapeXmlAttribute(c.officialUrl)}">\n${escapeXmlContent(c.content)}\n</document>`,
      )
      .join('\n\n');

    const parsed =
      (await generateJson(
        this.llm,
        [
          {
            role: 'system',
            content: [
              'Genere un parcours administratif structure UNIQUEMENT a partir des balises <document>.',
              `${languageRule(lang)} Ne cree aucune piece ni etape non mentionnee dans les sources.`,
              'Le titre est le nom courant de la demarche, en quelques mots. Une piece par element de liste, sans repetition.',
              'Retourne uniquement du JSON : {"title":"...","organization":"...","summary":"...","conditions":["..."],"requiredDocuments":["..."],"steps":[{"id":"1","title":"...","detail":"..."}],"citedLabels":["S1"]}.',
            ].join('\n'),
          },
          {
            role: 'user',
            content: `${context}\n\nDemarche demandee : ${query}`,
          },
        ],
        { cache: this.cache, script: expectedScript(lang) },
      )) ?? {};

    const requiredDocuments = textList(parsed.requiredDocuments);
    const steps = this.readSteps(parsed.steps);
    if (requiredDocuments.length === 0 && steps.length === 0) {
      return insufficient();
    }

    const cited = textList(parsed.citedLabels);
    const used = chunks.filter((_, i) => cited.includes(`S${i + 1}`));
    const allowedUrls = new Map<string, { label: string; url: string }>();
    for (const c of used.length > 0 ? used : chunks) {
      allowedUrls.set(c.officialUrl, {
        label: c.organization,
        url: c.officialUrl,
      });
    }

    return {
      status: 'READY',
      journey: {
        title: text(parsed.title) ?? query,
        organization: text(parsed.organization) ?? chunks[0].organization,
        summary: text(parsed.summary) ?? '',
        conditions: textList(parsed.conditions),
        requiredDocuments,
        steps,
        officialLinks: Array.from(allowedUrls.values()),
      },
    };
  }

  /** Le modele renvoie parfois une etape sous forme de simple phrase. */
  private readSteps(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value
      .map((step: unknown) => {
        const { title, detail } = (
          typeof step === 'string' ? { title: step } : (step ?? {})
        ) as { title?: unknown; detail?: unknown };
        return { title: text(title), detail: text(detail) ?? '' };
      })
      .filter((step) => step.title !== undefined)
      .map((step, i) => ({ id: String(i + 1), ...step }));
  }

  private refusal(
    status:
      'PII_WARNING' | 'OUT_OF_SCOPE' | 'CLARIFICATION' | 'INSUFFICIENT_SOURCES',
    message: string,
  ) {
    return { status, message, journey: null };
  }
}
