import { isCourtesyWord, words } from './small-talk';

/** Mots qui designent un papier sans dire lequel. */
const GENERIC = new Set(
  words(
    'certificat certificats attestation attestations acte actes document documents papier papiers carte cartes extrait dossier démarche démarches autorisation justificatif justificatifs ' +
      'wra9 lwra9 wraq lwraq wara9a lwara9a warqa lwarqa chahada lchahada watiqa lwatiqa wata2i9 lwata2i9 ' +
      'شهادة الشهادة وثيقة الوثيقة وثائق الوثائق ورقة الورقة وراق الوراق أوراق الأوراق عقد العقد بطاقة البطاقة مسطرة المسطرة',
  ),
);

/** Mots de la demande elle-meme : « je veux », « khassni », « بغيت ». */
const REQUEST = new Set(
  words(
    'je j on nous il me m faut faudrait veux veut voudrais aimerais ai besoin cherche demande demander avoir obtenir faire retirer prendre préparer apporter fournir ' +
      'comment quel quels quelle quelles quoi est ce que c sont pour un une des de du d le la les l mon ma mes nécessaire nécessaires requis demandés administratif administrative administratifs ' +
      'ana bghit bghina bghi baghi baghya khas khass khasni khassni khasna khassna n9ad ndir njib nakhod nakhd nkhrj nkhrej nkhouj ntleb kifach kifash chno chnou chnu achno achnou ach achmen chi wa7d wa7ed wahd dyal dial l lli li homa hiya howa ' +
      'أنا بغيت بغينا باغي باغية خاصني خصني خاصنا محتاج نخرج نجيب ندير ناخد نطلب نوجد كيفاش شنو شنوا شنوما أش أشمن شي واحد وحدة ديال اللي هي هو هما ' +
      'أريد أحتاج أحصل الحصول كيف ما ماهي على إلى المطلوبة اللازمة',
  ),
);

/**
 * « Je veux un certificat » demande un papier sans dire lequel. Un seul mot
 * inconnu (« de travail ») suffit pour que la demande soit traitee telle quelle.
 */
export function isVagueRequest(text: string): boolean {
  const found = words(text);
  return (
    found.some((w) => GENERIC.has(w)) &&
    found.every((w) => GENERIC.has(w) || REQUEST.has(w) || isCourtesyWord(w))
  );
}
