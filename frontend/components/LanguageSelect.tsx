import { LANGUAGES } from "../lib/labels";

export function LanguageSelect({
  id,
  value,
  onChange,
  allowAuto = false,
  className = "",
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  allowAuto?: boolean;
  className?: string;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`champ ${className}`}
    >
      {allowAuto && <option value="auto">Comme ma question</option>}
      {LANGUAGES.map((l) => (
        <option key={l.value} value={l.value}>
          {l.label}
        </option>
      ))}
    </select>
  );
}
