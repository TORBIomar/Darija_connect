import type { LlmGenerateOptions } from '../src/modules/ai-orchestration/ai-providers.interface';
import { generateJson } from '../src/modules/ai-orchestration/generate-json';

const QUESTION: LlmGenerateOptions['messages'] = [
  { role: 'user', content: 'شهادة السكنى' },
];
const FRANCAIS = {
  title: 'شهادة السكنى',
  steps: [{ title: "déposer la demande à l'arrondissement" }],
};
const DARIJA = {
  title: 'شهادة السكنى',
  organization: 'Commune de Rabat centre',
  steps: [{ title: 'حط الطلب فالمقاطعة' }],
  citedLabels: ['S1'],
};

function model(...replies: object[]) {
  const calls: LlmGenerateOptions[] = [];
  return {
    calls,
    name: 'essai',
    generate(options: LlmGenerateOptions) {
      calls.push(options);
      return Promise.resolve(
        JSON.stringify(replies[Math.min(calls.length, replies.length) - 1]),
      );
    },
  };
}

describe('ecriture de la reponse', () => {
  it('redemande en darija une liste recopiee en francais', async () => {
    const llm = model(FRANCAIS, DARIJA);
    expect(await generateJson(llm, QUESTION, { script: 'arabic' })).toEqual(
      DARIJA,
    );
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1].messages.at(-1)?.content).toContain('lettres arabes');
  });

  it("accepte le nom francais d'une administration ou d'un terme", async () => {
    const llm = model(DARIJA);
    await generateJson(llm, QUESTION, { script: 'arabic' });
    expect(llm.calls).toHaveLength(1);
  });

  it('redemande en lettres latines une reponse qui contient de l’arabe', async () => {
    const llm = model(DARIJA, { answer: 'khassk tjib la carte' });
    expect(await generateJson(llm, QUESTION, { script: 'latin' })).toEqual({
      answer: 'khassk tjib la carte',
    });
    expect(llm.calls[1].messages.at(-1)?.content).toContain('lettres latines');
  });

  it('garde la reponse melangee plutot que rien', async () => {
    const llm = model(FRANCAIS);
    expect(await generateJson(llm, QUESTION, { script: 'arabic' })).toEqual(
      FRANCAIS,
    );
    expect(llm.calls).toHaveLength(2);
  });
});
