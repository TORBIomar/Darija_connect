import {
  resolveLanguage,
  textDirection,
} from '../src/modules/language-processing/response-language';

describe('Langue de reponse', () => {
  it('prend la langue forcee, sinon la langue detectee', () => {
    expect(resolveLanguage('fr', 'ar')).toBe('ar');
    expect(resolveLanguage('darija_ar', 'auto')).toBe('darija_ar');
    expect(resolveLanguage('darija_ar', undefined)).toBe('darija_ar');
  });

  it('suit la langue quand son ecriture est connue', () => {
    expect(textDirection('ar', 'CNIE')).toBe('rtl');
    expect(textDirection('fr', 'Demandez la شهادة')).toBe('ltr');
  });

  it("suit l'ecriture dominante pour l'arabizi et les textes mixtes", () => {
    expect(textDirection('darija_arabizi', 'خاصك شهادة السكنى')).toBe('rtl');
    expect(textDirection('darija_arabizi', 'khassek chahadat sokna')).toBe('ltr');
    expect(textDirection('mixed', 'سير للمقاطعة مع CNIE')).toBe('rtl');
  });
});
