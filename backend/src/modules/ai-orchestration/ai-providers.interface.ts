export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmGenerateOptions {
  messages: ChatMessage[];
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;
}

export interface LlmProvider {
  readonly name: string;
  generate(options: LlmGenerateOptions): Promise<string>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface RankedChunk {
  id: string;
  documentId: string;
  documentTitle: string;
  domain: string;
  organization: string;
  officialUrl: string;
  collectedAt: Date;
  sourceUpdatedAt: Date | null;
  content: string;
  /** Similarite cosinus seule : c'est elle que le seuil de pertinence compare. */
  similarity: number;
  /** Score de classement (cosinus, plein texte et bonus) : sert a trier. */
  score: number;
}

export interface SpeechToTextProvider {
  transcribe(
    audioBuffer: Buffer,
    mimeType: string,
    languageHint?: string,
  ): Promise<string>;
}

export interface TextToSpeechProvider {
  synthesize(text: string, lang: 'ar' | 'fr'): Promise<Buffer>;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');
