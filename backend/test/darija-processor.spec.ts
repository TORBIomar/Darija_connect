import { DarijaProcessorService } from '../src/modules/language-processing/darija-processor.service';

describe('DarijaProcessorService', () => {
  const service = new DarijaProcessorService();

  it('detecte la darija arabe et etend les termes metier', () => {
    const res = service.analyze(
      "\u0628\u063A\u064A\u062A \u0646\u062E\u0631\u062C \u0634\u0647\u0627\u062F\u0629 \u0627\u0644\u0633\u0643\u0646\u0649 \u0639\u0627\u0641\u0627\u0643 \u0634\u0646\u0648 \u0627\u0644\u0648\u0631\u0627\u0642\u061F",
    );
    expect(res.detectedLang).toBe('darija_ar');
    expect(res.direction).toBe('rtl');
    expect(res.expandedTerms).toContain("certificat de r\u00E9sidence");
    expect(res.expandedTerms).toContain("\u0634\u0647\u0627\u062F\u0629 \u0627\u0644\u0633\u0643\u0646\u0649");
  });

  it("detecte l'arabizi et conserve la question originale", () => {
    const input = 'ch7al khass wra9 l 3a9d zdiyad?';
    const res = service.analyze(input);
    expect(res.detectedLang).toBe('darija_arabizi');
    expect(res.originalQuery).toBe(input);
    expect(res.expandedTerms).toContain('acte de naissance');
  });

  it('detecte le code-switching arabe/francais', () => {
    const res = service.analyze(
      "\u0628\u063A\u064A\u062A \u0646\u062F\u064A\u0631 l\u00E9galisation de signature",
    );
    expect(res.detectedLang).toBe('mixed');
    expect(res.expandedTerms).toContain("l\u00E9galisation de signature");
    expect(res.expandedTerms).toContain("\u062A\u0635\u062D\u064A\u062D \u0627\u0644\u0625\u0645\u0636\u0627\u0621");
  });

  it('normalise les variantes orthographiques arabes et dialectales', () => {
    const norm = service.normalizeArabic("\u0623 \u0625 \u0622 \u0671 \u0649 \u06AD \u06A4 \u067E");
    expect(norm).toBe("\u0627 \u0627 \u0627 \u0627 \u064A \u0643 \u0641 \u0628");
    expect(service.normalizeArabic("\u0623\u0625\u0622\u0671")).toBe("\u0627\u0627");
  });

  it('signale les questions hors perimetre en francais et en arabe', () => {
    expect(
      service.analyze('Donne moi la recette du couscous et la meteo').isOutOfScopeCandidate,
    ).toBe(true);
    expect(
      service.analyze("\u0634\u0646\u0648 \u0647\u0648 \u0627\u0644\u0637\u0642\u0633 \u063A\u062F\u0627\u061F").isOutOfScopeCandidate,
    ).toBe(true);
  });

  it.each([
    ['salam', 'greeting', 'darija_arabizi'],
    ['Salaaam khouya, labas ?', 'greeting', 'darija_arabizi'],
    ['salam 3alaykoum', 'greeting', 'darija_arabizi'],
    ['السلام عليكم ورحمة الله', 'greeting', 'darija_ar'],
    ['صباح الخير', 'greeting', 'darija_ar'],
    ['Bonjour !', 'greeting', 'fr'],
    ['Bonsoir, ça va ?', 'greeting', 'fr'],
    ['merci beaucoup', 'thanks', 'fr'],
    ['chokran bzaf', 'thanks', 'darija_arabizi'],
    ['شكرا جزيلا', 'thanks', 'darija_ar'],
  ])('reconnait « %s » comme une politesse', (text, smallTalk, lang) => {
    expect(new DarijaProcessorService().analyze(text)).toMatchObject({
      smallTalk,
      detectedLang: lang,
    });
  });

  it.each([
    'salam, bghit nkhrj chahadat sokna',
    'السلام عليكم، شنو الوراق ديال البطاقة الوطنية؟',
    'Bonjour, comment obtenir un acte de naissance ?',
    'merci, et pour le passeport ?',
    'acte de naissance',
    '??',
  ])('traite « %s » comme une question', (text) => {
    expect(new DarijaProcessorService().analyze(text).smallTalk).toBeNull();
  });
});
