import { ChunkingService } from '../src/modules/rag/chunking.service';

describe('Decoupage des documents', () => {
  const chunker = new ChunkingService();
  const words = Array.from({ length: 900 }, (_, i) => `mot${i}`);

  it('decoupe un long paragraphe meme quand un titre le precede', () => {
    const chunks = chunker.splitText(`Un titre\n\n${words.join(' ')}`);
    expect(Math.max(...chunks.map((c) => c.content.length))).toBeLessThanOrEqual(
      1100,
    );
    const all = chunks.map((c) => c.content).join(' ');
    expect(words.filter((w) => !all.includes(w))).toEqual([]);
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
  });

  it('garde ensemble les paragraphes courts', () => {
    expect(chunker.splitText('Un titre\n\nUne phrase.')).toEqual([
      { index: 0, content: 'Un titre\n\nUne phrase.' },
    ]);
  });
});
