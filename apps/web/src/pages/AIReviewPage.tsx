import { t } from "../i18n/language";
import { AIGoalReview } from "../components/AIGoalReview";
import { AppShell, PageHeading } from "../components/AppShell";

export function AIReviewPage() {
  return (
    <AppShell>
      <PageHeading mobileTitle={t("Przegląd AI")} title={t("Przegląd AI")} />
      <AIGoalReview />
    </AppShell>
  );
}
