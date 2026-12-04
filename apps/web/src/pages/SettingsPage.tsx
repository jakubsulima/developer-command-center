import { t } from "../i18n/language";
import { AIReviewSettingsForm } from "../components/AIReviewSettingsForm";
import { LanguageSelect } from "../components/LanguageSelect";
import { IPhoneCaptureSetup } from "../components/IPhoneCaptureSetup";
import { ReturnReminderSettings } from "../components/ReturnReminderSettings";
import { ChevronDown, Smartphone, Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { Panel } from "../components/ui";
import { DEFAULT_AI_REVIEW_SETTINGS } from "../domain/aiReviewSettings";

export function SettingsPage() {
  const { hash } = useLocation();
  const { state } = useStore();
  const savedSettings = state.aiReviewSettings ?? DEFAULT_AI_REVIEW_SETTINGS;
  return <AppShell addAction={{ label: t("Dodaj"), ariaLabel: t("Dodaj") }}>
    <PageHeading title={t("Ustawienia")} eyebrow={t("Preferencje przestrzeni pracy")} />
    <div className="settings-sections">
    <Panel className="settings-section settings-language"><LanguageSelect /></Panel>
    <details className="settings-section" open={hash === "#quick-capture"}><summary><Smartphone /><span><strong>{t("Szybki zapis")}</strong><small>{t("Skrót na iPhonie i dostęp do zapisu jednym dotknięciem")}</small></span><ChevronDown /></summary><div className="settings-section-content"><IPhoneCaptureSetup /></div></details>
    <ReturnReminderSettings />
    <details id="ai-review" className="settings-section" open={hash === "#ai-review"}><summary><Sparkles /><span><strong>{t("Przegląd z AI")}</strong><small>{t("Ostatnie {0} dni · wynik zachowany przez {1} dni", savedSettings.windowDays, savedSettings.cacheHours / 24)}</small></span><ChevronDown /></summary><div className="settings-section-content">
    <Panel className="ai-review-settings-panel">
      <div className="section-heading"><div><span className="section-kicker">{t("Przegląd grup działań z AI")}</span><h2>{t("Zakres i ponowne użycie wyniku")}</h2></div></div>
      <AIReviewSettingsForm footer={<Link to="/ai">{t("Wróć do Przeglądu AI")}</Link>} />
    </Panel></div></details>
    </div>
  </AppShell>;
}
