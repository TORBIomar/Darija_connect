import { Injectable } from '@nestjs/common';

export interface TextChunk {
  index: number;
  content: string;
}

@Injectable()
export class ChunkingService {
  splitText(rawText: string, maxChars = 1100, overlapChars = 180): TextChunk[] {
    const clean = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!clean) return [];
    const chunks: TextChunk[] = [];
    const push = (content: string) =>
      chunks.push({ index: chunks.length, content: content.trim() });
    let buffer = '';

    for (const paragraph of clean.split(/\n\n+/)) {
      const joined = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
      if (joined.length <= maxChars || paragraph.length > maxChars) {
        buffer = joined;
      } else {
        push(buffer);
        const withTail = `${buffer.slice(-overlapChars)}\n\n${paragraph}`;
        buffer = withTail.length <= maxChars ? withTail : paragraph;
      }

      // Paragraphe plus long qu'un passage : on coupe entre deux mots.
      while (buffer.length > maxChars) {
        const space = buffer.lastIndexOf(' ', maxChars);
        const cut = space > maxChars / 2 ? space : maxChars;
        push(buffer.slice(0, cut));
        const overlap = buffer.indexOf(' ', cut - overlapChars);
        buffer = buffer
          .slice(overlap === -1 || overlap > cut ? cut : overlap)
          .trim();
      }
    }

    if (buffer.trim()) push(buffer);
    return chunks;
  }
}
