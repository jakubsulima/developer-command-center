import { t } from "../i18n/language";
import type { ReactNode } from "react";
import { LanguageSelect } from "../components/LanguageSelect";
import { TerminalSquare } from "lucide-react";

export function AuthLayout({ children, showLanguageSelect = true }: { children: ReactNode; showLanguageSelect?: boolean }) {
  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand"><span><TerminalSquare /></span>Command</div>
        <div><h1>{t("Odzyskaj kontekst.")}</h1></div>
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
