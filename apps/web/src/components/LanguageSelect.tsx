import { useId, useState } from "react";
import { changeLanguage, language, t, type Language } from "../i18n/language";
import { Label } from "./ui/label";

export function LanguageSelect() {
  const id = useId();
  const [failed, setFailed] = useState(false);

  return <div className="language-select">
    <Label htmlFor={id}>{t("Język aplikacji")}</Label>
    <select id={id} value={language} onChange={(event) => {
      setFailed(!changeLanguage(event.target.value as Language));
    }}>
      <option value="pl" lang="pl">Polski</option>
      <option value="en" lang="en">English</option>
    </select>
    {failed && <p className="inline-mutation-error" role="alert">{t("Nie udało się zapisać ustawień.")}</p>}
  </div>;
}
