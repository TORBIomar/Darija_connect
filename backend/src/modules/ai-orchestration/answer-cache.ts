import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ChatMessage } from './ai-providers.interface';

const MAX_ENTRIES = 500;
const LIFETIME_MS = 24 * 60 * 60_000;

/**
 * Reponses deja obtenues, en memoire seulement. La cle couvre la consigne, la
 * discussion et les documents transmis : une source modifiee change la cle.
 */
@Injectable()
export class AnswerCache {
  private readonly entries = new Map<
    string,
    { value: Record<string, unknown>; expiresAt: number }
  >();

  get(messages: ChatMessage[]): Record<string, unknown> | undefined {
    const entry = this.entries.get(this.key(messages));
    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  set(messages: ChatMessage[], value: Record<string, unknown>): void {
    if (this.entries.size >= MAX_ENTRIES) {
      const [oldest] = this.entries.keys();
      this.entries.delete(oldest);
    }
    this.entries.set(this.key(messages), {
      value,
      expiresAt: Date.now() + LIFETIME_MS,
    });
  }

  clear(): void {
    this.entries.clear();
  }

  private key(messages: ChatMessage[]): string {
    return createHash('sha256').update(JSON.stringify(messages)).digest('hex');
  }
}
