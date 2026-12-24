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
    const paragraphs = clean.split(/\n\n+/);
    const chunks: TextChunk[] = [];
    let buffer = '';

    for (const paragraph of paragraphs) {
      if ((buffer + '\n\n' + paragraph).length <= maxChars) {
        buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
      } else {
        if (buffer) {
          chunks.push({ index: chunks.length, content: buffer.trim() });
          const tail = buffer.slice(Math.max(0, buffer.length - overlapChars));
          buffer = `${tail}\n\n${paragraph}`.trim();
        } else {
          const step = Math.max(100, maxChars - overlapChars);
          for (let start = 0; start < paragraph.length; start += step) {
            chunks.push({
              index: chunks.length,
              content: paragraph.slice(start, start + maxChars).trim(),
            });
          }
          buffer = '';
        }
      }
    }

    if (buffer.trim()) {
      chunks.push({ index: chunks.length, content: buffer.trim() });
    }
    return chunks;
  }
}