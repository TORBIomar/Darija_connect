import type { SupportedLanguage } from './darija-processor.service';

export type ReplyLanguage = Exclude<SupportedLanguage, 'mixed'>;

/** Un texte mixte recoit les messages fixes en darija, lettres arabes. */
export function replyLanguage(lang: SupportedLanguage): ReplyLanguage {
  return lang === 'mixed' ? 'darija_ar' : lang;
}

interface SystemMessages {
  /** Message trop court pour savoir ce qui est demande. */
  unclear: string;
  /** Un papier est demande, sans dire lequel. */
  whichDocument: string;
  insufficientSources: string;
  outOfScope: string;
  injection: string;
  personalData: (types: string) => string;
  examples: string[];
}

/** Messages ecrits par l'application, sans modele : chacun dans sa langue. */
export const SYSTEM_MESSAGES: Record<ReplyLanguage, SystemMessages> = {
  fr: {
    unclear:
      "Je n'ai rien trouvé pour ce message. Quelle démarche voulez-vous préparer ? Voici deux exemples.",
    whichDocument: 'De quel document avez-vous besoin ? Voici deux exemples.',
    insufficientSources:
      "Je n'ai pas trouvé de source officielle qui réponde assez directement à votre question, et je préfère ne pas inventer une procédure. Consultez le portail officiel compétent ou reformulez votre question.",
    outOfScope:
      'Je réponds uniquement aux questions sur les démarches administratives marocaines. Celle-ci sort de mon périmètre.',
    injection:
      'Ce message contient des instructions destinées au système. DarijaConnect répond uniquement aux questions sur les démarches administratives.',
    personalData: (types) =>
      `Votre message contient des données personnelles (${types}). Il n'a été ni enregistré, ni envoyé au modèle d'IA. Reformulez-le sans ces informations.`,
    examples: [
      'Comment obtenir un acte de naissance ?',
      'Quels documents pour un certificat de résidence ?',
    ],
  },
  ar: {
    unclear:
      'لم أجد شيئا لهذه الرسالة. ما هي المسطرة التي تريد القيام بها؟ إليك مثالين.',
    whichDocument: 'ما هي الوثيقة التي تحتاجها بالضبط؟ إليك مثالين.',
    insufficientSources:
      'لم أجد مصدرا رسميا يجيب بدقة عن سؤالك، ولا أريد أن أخترع معلومة. راجع البوابة الرسمية المختصة أو أعد صياغة السؤال.',
    outOfScope:
      'أجيب فقط عن الأسئلة المتعلقة بالمساطر الإدارية المغربية، وهذا السؤال خارج هذا الإطار.',
    injection:
      'تتضمن هذه الرسالة تعليمات موجهة إلى النظام. يجيب DarijaConnect فقط عن الأسئلة المتعلقة بالمساطر الإدارية.',
    personalData: (types) =>
      `تتضمن رسالتك معلومات شخصية (${types}). لم يتم تسجيلها ولا إرسالها إلى الذكاء الاصطناعي. أعد كتابتها دون هذه المعلومات.`,
    examples: ['كيف أحصل على عقد الازدياد؟', 'ما هي وثائق شهادة السكنى؟'],
  },
  darija_ar: {
    unclear:
      'ما لقيت والو لهاد الرسالة. شنو هي الوثيقة ولا المسطرة اللي بغيتي؟ هانا جوج أمثلة.',
    whichDocument: 'أشمن وثيقة بغيتي بالضبط؟ هانا جوج أمثلة.',
    insufficientSources:
      'ما لقيتش مصادر رسمية كافية فقاعدة المعرفة باش نجاوبك بدقة وما بغيتش نخترع معلومة. عافاك تأكد مباشرة من البوابة الرسمية المختصة أو عاود صغ السؤال.',
    outOfScope:
      'أنا مساعد مخصص غير للمعلومات والتوجيه حول المساطر الإدارية المغربية العمومية. ما نقدرش نجاوب على مواضيع خارج هاد الإطار.',
    injection:
      'هاد الرسالة فيها تعليمات موجهة للنظام. DarijaConnect كيجاوب غير على الأسئلة ديال المساطر الإدارية.',
    personalData: (types) =>
      `الرسالة ديالك فيها معلومات شخصية (${types}). ما تسجلاتش وما تصيفطاتش للذكاء الاصطناعي. عاود كتبها بلا هاد المعلومات.`,
    examples: ['كيفاش نخرج عقد الازدياد؟', 'شنو الوراق ديال شهادة السكنى؟'],
  },
  darija_arabizi: {
    unclear:
      'Ma l9it walo l had lmessage. Achmen wra9 wla démarche bghiti? Hana jouj d les exemples.',
    whichDocument: 'Achmen wra9 bghiti b dabt? Hana jouj d les exemples.',
    insufficientSources:
      "Ma l9itch chi masdar rasmi kafi bach njawbek b di99a, w ma bghitch nkhtare3 chi ma3louma. 3afak t2akked mn lbawaba rrasmiya, wla 3awed kteb sou2al b tari9a khra.",
    outOfScope:
      "Kanjaweb ghir 3la les démarches administratives f lmaghrib. Had sou2al khrej 3la had lmawdou3.",
    injection:
      'Had lmessage fih ta3limat mwajjha l système. DarijaConnect kayjaweb ghir 3la les démarches administratives.',
    personalData: (types) =>
      `Lmessage dyalek fih ma3loumat chakhsiya (${types}). Ma tsejjlatch w ma tsiftatch l l'IA. 3awed ktebha bla had lma3loumat.`,
    examples: [
      'Kifach nkhrj 3a9d zdiyad?',
      'Chnou lwra9 dyal chahadat sokna?',
    ],
  },
};
