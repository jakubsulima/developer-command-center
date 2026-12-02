import { t } from "../i18n/language";
import type { ReactNode } from "react";
import { LanguageSelect } from "../components/LanguageSelect";
import { Check, Sparkles, TerminalSquare } from "lucide-react";

export function AuthLayout({ children, showLanguageSelect = true }: { children: ReactNode; showLanguageSelect?: boolean }) {
  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand"><span><TerminalSquare /></span>Command</div>
        <div>
          <span className="auth-kicker"><Sparkles />Developer Command Center</span>
          <h1>{t("Odzyskaj kontekst.")}<br />{t("Doprowadzaj rzeczy do wyniku.")}</h1>
          <p>{t("Projekty, grupy działań, działania i wiedza w jednej przestrzeni.")}</p>
          <ol>
            <li><Check />{t("Przechwyć bez klasyfikowania")}</li>
            <li><Check />{t("Wybierz jeden konkretny krok")}</li>
            <li><Check />{t("Zapisuj postęp i wiedzę przy swoich grupach działań")}</li>
          </ol>
        </div>
        <small>{t("Dane każdej przestrzeni pracy są odizolowane przez PostgreSQL RLS.")}</small>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-content">
          {children}
          {showLanguageSelect ? <LanguageSelect /> : null}
        </div>
      </section>
    </main>
  );
}
