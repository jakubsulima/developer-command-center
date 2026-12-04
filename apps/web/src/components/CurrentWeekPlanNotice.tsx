import { t } from "../i18n/language";
import type { useCurrentWeekPlan } from "../hooks/useCurrentWeekPlan";
import { Button } from "./ui";

export function CurrentWeekPlanNotice({ read }: { read: ReturnType<typeof useCurrentWeekPlan> }) {
  if (read.error) return <p role="alert">{t("Priorytety Planu tygodnia mogą być nieaktualne.")}{" "}{read.error} <Button variant="ghost" onClick={() => void read.retry()}>{t("Ponów odczyt Planu")}</Button></p>;
  return read.pending ? <p className="muted-copy" role="status">{t("Wczytuję priorytety Planu tygodnia…")}</p> : null;
}
