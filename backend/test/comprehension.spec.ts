import { languageRule } from '../src/modules/language-processing/response-language';
import { findTopics } from '../src/modules/language-processing/topics';
import { DarijaProcessorService } from '../src/modules/language-processing/darija-processor.service';

const service = new DarijaProcessorService();

/** Chaque demarche, ecrite comme on l'ecrit vraiment : fautes, arabizi, darija. */
const SPELLINGS: Record<string, string[]> = {
  passeport: [
    'bghit nsaib passeport',
    'bghit njadad lpaspor dyali',
    'kifach n9ad passport l weldi',
    'بغيت نصاوب الباسبور',
    'شحال كيدير باصبور؟',
    'جواز السفر ديالي سالا، شنو ندير',
  ],
  carte_nationale: [
    'bghit nbedel la carte nationale',
    'tlfat liya lacarte',
    'lkarta lwataniya tsalat',
    'bghit njaded lcarte dyali',
    'ضاعت ليا لاكارط ناسيونال',
    'البطاقة الوطنية تسرقات ليا',
    'لاكارط ديالي سالات',
    'khassni la cin jdida',
    'bghit cin',
    'bghit lcarte dyal weldi',
  ],
  residence: [
    'bghit chahadat soukna',
    'chahadat sakan fin kaddar',
    'bghit certificat d residence',
    'certeficat de residence',
    'شهادة السكنة شنو خاصني',
    'شهاده السكني',
  ],
  naissance: [
    'bghit 3e9d lizdiyad',
    'bghit nkhrej 3a9d ziyada',
    'nos7a kamla mn 3a9d l izdiyad',
    'extrait dacte de naissance',
    "l'acte de naissances de mon fils",
    'بغيت نسخة كاملة ديال الازدياد',
  ],
  livret_famille: [
    'fin ndir lkonnach d l7ala lmadaniya',
    'كناش الحالة المدنية فين كنطلبو',
  ],
  legalisation: [
    'bghit nsa7e7 limda',
    'bghit nleggalizi wa7d lwar9a',
    'bghit n legaliser we9a',
    'فين نليغاليزي هاد الورقة',
    'بغيت نصحح الامضا',
    'ليكاليزاسيون',
  ],
  copie_conforme: ['copie conforme', 'نسخة مطابقة للأصل'],
  permis: [
    'bghit permi',
    'bghit lpermis',
    'kifach ndwez lpirmi',
    'بغيت نجدد البيرمي',
  ],
  carte_grise: [
    'bghit lakart gris',
    'bghit nbeddel lcarte grise',
    'لاكارط گريز ديال الطوموبيل',
  ],
  casier: [
    'casier',
    'bghit lcasier judiciaire',
    'السجل العدلي منين كيتخرج',
    'la fiche anthropometrique',
  ],
  reclamation: ['bghit ndir chikaya b jma3a', 'بغيت نشتكي بالجماعة'],
  mariage: ['bghit nzewej chno lwra9', 'وثائق الزواج'],
};

describe('Comprehension des demarches', () => {
  it.each(
    Object.entries(SPELLINGS).flatMap(([topic, texts]) =>
      texts.map((text) => [text, topic]),
    ),
  )('« %s » parle de %s', (text, topic) => {
    expect(service.analyze(text).topicIds).toEqual([topic]);
  });

  it.each([
    'Quel est le délai pour un permis de construire ?',
    'رخصة البناء',
    'Quelle date de naissance faut-il écrire ?',
    'ana saken f kaza',
    'la carte bancaire dyali tlfat',
    'lcarte dyal lbanka',
    'zawji msafer',
    'fin nmchi',
    'الحالة المدنية فين كاينة',
    'w ch7al dyal lwe9t',
    'wach kayn chi khedma',
    'sans rendez-vous',
    'Mr Lahlou est là',
    'la prime est promise parmi eux',
    'les calculs dans la marge',
  ])('« %s » ne designe aucune demarche connue', (text) => {
    expect(service.analyze(text).topicIds).toEqual([]);
  });

  it.each([
    'tlfat liya lacarte',
    'lkarta lwataniya tsalat',
    'allah yrhem lwalidin',
    'nkhdem f lbiro',
  ])('« %s » est de la darija en lettres latines', (text) => {
    expect(service.analyze(text).detectedLang).toBe('darija_arabizi');
  });

  it.each(['livre de caisse', 'lire la ligne', 'nid', 'nièce', 'lycée'])(
    '« %s » reste du francais',
    (text) => {
      expect(service.analyze(text).detectedLang).toBe('fr');
    },
  );

  it.each([
    ['allah yrhem lwalidin', 'thanks'],
    ['safi chokran', 'thanks'],
    ['nta chkoun', 'help'],
    ['ach kat3ref dir', 'help'],
    ['chno t9der dir liya', 'help'],
    ['kifach kat khdem', 'help'],
    ['شنو تقدر دير', 'help'],
    ['كيفاش كتخدم', 'help'],
  ])('« %s » recoit une reponse immediate', (text, kind) => {
    expect(service.analyze(text).smallTalk).toBe(kind);
  });

  it.each([
    'bghit ntiyeb tajine',
    'chkoun rbe7 lmatch lbar7',
    'شكون ربح الماتش',
    'kif dayr ljaw ghdda',
    'بغيت نطيب كسكسو',
    '9ol liya nokta',
  ])('« %s » est hors sujet', (text) => {
    expect(service.analyze(text).isOutOfScopeCandidate).toBe(true);
  });

  it('garde la demarche quand la suite demande si une piece est necessaire', () => {
    const next = service.withContext(
      service.analyze('wach darori la carte nationale ?'),
      ['bghit chahadat sokna'],
    );
    expect(next.topicIds).toEqual(['residence', 'carte_nationale']);
  });

  it('change de demarche quand la suite en demande une autre', () => {
    const next = service.withContext(service.analyze('daba bghit passeport'), [
      'bghit chahadat sokna',
    ]);
    expect(next.topicIds).toEqual(['passeport']);
  });
});

// Une piece citee en exemple dans la consigne finit dans les reponses.
it.each(['fr', 'ar', 'darija_ar', 'darija_arabizi'] as const)(
  'la consigne de langue %s ne nomme aucune demarche ni piece',
  (lang) => {
    expect(findTopics(languageRule(lang))).toEqual([]);
  },
);
