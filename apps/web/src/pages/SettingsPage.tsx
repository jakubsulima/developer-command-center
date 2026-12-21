import { t } from "../i18n/language";
import { AIReviewSettingsForm } from "../components/AIReviewSettingsForm";
import { LanguageSelect } from "../components/LanguageSelect";
import { IPhoneCaptureSetup } from "../components/IPhoneCaptureSetup";
import { ReturnReminderSettings } from "../components/ReturnReminderSettings";
import { Languages, Smartphone, Sparkles } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useStore } from "../app/useStore";
import { AppShell, PageHeading } from "../components/AppShell";
import { SettingsSection } from "../components/SettingsSection";
import { Panel } from "../components/ui";
import { DEFAULT_AI_REVIEW_SETTINGS } from "../domain/aiReviewSettings";

export function SettingsPage() {
  const { hash } = useLocation();
  const { state } = useStore();
  const savedSettings = state.aiReviewSettings ?? DEFAULT_AI_REVIEW_SETTINGS;
  const validity = savedSettings.cacheHours === 24 ? t("1 dzień") : t("{0} dni", savedSettings.cacheHours / 24);

  return (
    <AppShell>
      <PageHeading mobileTitle={t("Ustawienia")} title={t("Ustawienia")} eyebrow={t("Preferencje przestrzeni pracy")} />
      <div className="settings-sections">
        <Panel className="settings-language">
          <Languages className="settings-icon" aria-hidden="true" />
          <LanguageSelect />
        </Panel>
        <Panel className="settings-options">
          <SettingsSection
            icon={Smartphone}
            title={t("Szybki zapis")}
            description={t("Dodaj skrót na iPhonie")}
            open={hash === "#quick-capture"}
          >
            <IPhoneCaptureSetup />
          </SettingsSection>
          <ReturnReminderSettings />
          <SettingsSection
            id="ai-review"
            icon={Sparkles}
            title={t("Przegląd AI")}
            description={t("Ostatnie {0} dni · ważność wyniku {1}", savedSettings.windowDays, validity)}
            open={hash === "#ai-review"}
          >
            <AIReviewSettingsForm footer={<Link to="/ai">{t("Wróć do Przeglądu AI")}</Link>} />
          </SettingsSection>
        </Panel>
      </div>
    </AppShell>
  );
}
