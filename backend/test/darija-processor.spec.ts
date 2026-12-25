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

  it.each([
    ['Au revoir', 'goodbye', 'fr'],
    ['bslama khouya', 'goodbye', 'darija_arabizi'],
    ['بسلامة', 'goodbye', 'darija_ar'],
    ['kidayr, labas 3lik?', 'greeting', 'darija_arabizi'],
    ['مرحبا كيف حالك', 'greeting', 'ar'],
    ['lah ykhalik', 'thanks', 'darija_arabizi'],
    ['Bonjour, tu peux m’aider ?', 'help', 'fr'],
    ['Qui es-tu ?', 'help', 'fr'],
    ['chkoun nta?', 'help', 'darija_arabizi'],
    ['3awni 3afak', 'help', 'darija_arabizi'],
    ['شكون نتا؟', 'help', 'darija_ar'],
    ['من أنت؟', 'help', 'ar'],
  ])('accueille « %s » sans chercher de source', (text, smallTalk, lang) => {
    expect(service.analyze(text)).toMatchObject({
      smallTalk,
      detectedLang: lang,
    });
  });

  it.each([
    'Le bureau ferme à 17h30 ?',
    'Rendez-vous à 9h à la commune',
    'Commune du 7e arrondissement',
    'Dossier au 2ème étage',
    'Mon fils a 5ans',
    'photocopie format A5 ?',
    'Mon logement T2 suffit-il ?',
    'Quelle est la fin de validité du certificat ?',
  ])('reconnait « %s » comme du francais', (text) => {
    expect(service.analyze(text).detectedLang).toBe('fr');
  });

  it.each([
    ['mnin nakhod livret de famille', 'darija_arabizi'],
    ['lwraq dial lpasport', 'darija_arabizi'],
    ['fin nakhod l acte de naissance', 'darija_arabizi'],
    ['fin kayna lmoqata3a', 'darija_arabizi'],
    ['ما هي عاصمة اليابان؟', 'ar'],
  ])('reconnait la langue de « %s »', (text, lang) => {
    expect(service.analyze(text).detectedLang).toBe(lang);
  });

  it.each([
    ["fin nakhod 3a9d l'izdiyad", 'acte de naissance'],
    ['kifach nakhod chahadat soukna', 'certificat de résidence'],
    ['bghit nlegalizi lwra9', 'légalisation de signature'],
    ['كيف أحصل على نسخة من رسم الولادة؟', 'acte de naissance'],
    ['المصادقة على التوقيع', 'légalisation de signature'],
    ['kifach njdd permis', 'permis de conduire'],
  ])('comprend de quelle demarche parle « %s »', (text, term) => {
    expect(service.analyze(text).expandedTerms).toContain(term);
  });

  it.each([
    'Est-ce que je vais devoir me déplacer ?',
    'Où se trouve la recette de l’administration fiscale ?',
    'Quelle autorisation pour organiser un match de football ?',
  ])('ne prend pas « %s » pour un hors sujet', (text) => {
    expect(service.analyze(text).isOutOfScopeCandidate).toBe(false);
  });

  describe('question de suite', () => {
    const earlier = ['Comment obtenir un acte de naissance ?', 'merci'];

    it.each(['Combien ça coûte ?', 'w ch7al?', 'شحال كيسوى؟'])(
      'cherche « %s » avec la demarche dont on parlait',
      (text) => {
        const result = service.withContext(service.analyze(text), earlier);
        expect(result.expandedTerms).toContain('acte de naissance');
        expect(result.originalQuery).toBe(text);
      },
    );

    it('laisse seule une question qui nomme sa propre demarche', () => {
      const own = service.analyze('Et pour le passeport ?');
      expect(service.withContext(own, earlier)).toBe(own);
    });

    it('laisse seule la premiere question', () => {
      const first = service.analyze('Combien ça coûte ?');
      expect(service.withContext(first, [])).toBe(first);
    });
  });

  it.each([
    ['مشيت للمقاطعة وما قبلوش', 'darija_ar'],
    ['Il habite au 5bis rue de Fès', 'fr'],
    ['kanqelleb 3la wraq ljawaz', 'darija_arabizi'],
  ])('reconnait aussi la langue de « %s »', (text, lang) => {
    expect(service.analyze(text).detectedLang).toBe(lang);
  });

  it.each([
    'Combien coûte la carte grise ?',
    'Je veux renouveler la carte de séjour',
    'بغيت لاكارط كريز',
  ])('ne prend pas « %s » pour la carte nationale', (text) => {
    expect(service.analyze(text).expandedTerms).not.toContain('CNIE');
  });

  it.each(['bghit njdd la carte', 'Où refaire la carte d’identité ?', 'بغيت نجدد لاكارط'])(
    'reconnait la carte nationale dans « %s »',
    (text) => {
      expect(service.analyze(text).expandedTerms).toContain('CNIE');
    },
  );

  it.each([
    'Je veux un certificat',
    'Bonjour, il me faut une attestation svp',
    'certificat',
    'Quels papiers ?',
    'bghit chi chahada 3afak',
    'chno lwra9 ?',
    'بغيت شهادة',
    'أريد وثيقة',
  ])('voit que « %s » ne dit pas quel document', (text) => {
    expect(service.analyze(text).isVagueRequest).toBe(true);
  });

  it.each([
    'Je veux un certificat de résidence',
    'Je veux un certificat médical',
    'Je veux un certificat de travail',
    'bghit chahadat sokna',
    'بغيت شهادة السكنى',
    'شهادة العزوبة',
    'Combien ça coûte ?',
  ])('voit que « %s » est assez précis', (text) => {
    expect(service.analyze(text).isVagueRequest).toBe(false);
  });

  it('garde la demarche en cours quand la suite reste vague', () => {
    const next = service.withContext(service.analyze('Quels papiers ?'), [
      'Comment obtenir un acte de naissance ?',
    ]);
    expect(next.isVagueRequest).toBe(false);
  });

  it.each([
    ['bghit nsaib passeport', 'https://www.passeport.ma'],
    ['بغيت نصاوب الباسبور', 'https://www.passeport.ma'],
    ['Combien coûte la carte grise ?', 'https://www.narsa.ma'],
    ['Comment refaire ma carte nationale ?', 'https://www.cnie.ma'],
    ['Comment créer une entreprise au Maroc ?', 'https://www.idarati.ma'],
  ])('connait le site officiel de « %s »', (question, site) => {
    expect(service.analyze(question).officialSite).toBe(site);
  });

  it('garde le site de la demarche dont on parlait', () => {
    const next = service.withContext(service.analyze('Et combien ça coûte ?'), [
      'bghit nsaib passeport',
    ]);
    expect(next.officialSite).toBe('https://www.passeport.ma');
  });
});
