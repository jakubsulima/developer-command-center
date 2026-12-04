import { locale, t } from "../i18n/language";
import type { CreationReceipt } from "./creationDraft";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarClock, Check, Layers3, ListChecks, Repeat2 } from "lucide-react";
import { useStore } from "../app/useStore";
import { describeRecurringSchedule, nextOccurrenceDates } from "../domain/recurrence";
import type { RecurringActionTemplate } from "../domain/types";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import { CreationBody, CreationDialog, CreationFooter } from "./CreationForm";
import { useCreationReceipt } from "./useCreationReceipt";
import { Button } from "./ui";

const presets = [
  { name: t("Przegląd grup działań"), unit: "week" as const, checklist: t("Zadania nadrzędne bez następnego kroku\nBlokady i terminy\nPilne wpisy w Skrzynce") },
  { name: t("Przegląd budżetu"), unit: "week" as const, checklist: t("Sprawdź saldo\nZapisz jedną decyzję") },
  { name: t("Powtórka materiału"), unit: "week" as const, checklist: t("Otwórz materiały\nZapisz luki") },
  { name: "Backup", unit: "month" as const, checklist: t("Uruchom kopię\nZweryfikuj odtworzenie") },
  { name: t("Uporządkuj Skrzynkę"), unit: "week" as const, checklist: t("Podejmij decyzję o każdym elemencie") }
];

const todayFor = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const shiftDate = (value: string, amount: number) => { const result = new Date(`${value}T12:00:00Z`); result.setUTCDate(result.getUTCDate() + amount); return result.toISOString().slice(0, 10); };
const formatOccurrence = (date: string, timeZone: string) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone }).format(new Date(`${date}T12:00:00Z`));

type FormState = { receipt?: CreationReceipt; title: string; detail: string; unit: "day" | "week" | "month"; interval: string; startsOn: string; endsOn: string; weekdays: number[]; goalId: string; areaId: string; missedPolicy: "skip_missed" | "carry_one"; checklist: string; updateFuture: boolean };

function defaultForm(currentDate: string): FormState {
  return { title: "", detail: "", unit: "week", interval: "1", startsOn: currentDate, endsOn: "", weekdays: [new Date(`${currentDate}T12:00:00Z`).getUTCDay()], goalId: "", areaId: "", missedPolicy: "skip_missed", checklist: "", updateFuture: true };
}

const isFormState = (value: unknown): value is FormState => Boolean(value && typeof value === "object" && typeof (value as FormState).title === "string" && typeof (value as FormState).detail === "string" && (value as FormState).unit in { day: true, week: true, month: true } && typeof (value as FormState).interval === "string" && Array.isArray((value as FormState).weekdays));

export function RecurringActionForm({ open, templateId, onClose }: { open: boolean; templateId: string; onClose: () => void }) {
  const { state, updateRecurringAction, materializeRecurring } = useStore();
  const currentDate = todayFor(state.workspaceTimezone);
  const formDraft = usePersistentDraft<FormState>("routine-edit", defaultForm(currentDate), 450, { targetId: templateId, validate: isFormState });
  const [form, setFormState] = useState<FormState>(() => formDraft.value);
  const updateForm = (next: FormState | ((current: FormState) => FormState)) => setFormState((current) => {
    const resolved = typeof next === "function" ? next(current) : next;
    formDraft.setValue(resolved);
    return resolved;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState(false);
  const completion = useCreationReceipt(formDraft.storageKey, { value: formDraft.value.receipt, save: (receipt) => { formDraft.setValue((current) => ({ ...current, receipt })); return formDraft.flush(); } });
  const savingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const template = templateId ? state.recurringActionTemplates.find((item) => item.id === templateId) : undefined;
    if (formDraft.restored) setFormState(formDraft.value);
    else setFormState(template ? { title: template.title, detail: template.detail, unit: template.rule.unit, interval: String(template.rule.interval), startsOn: template.startsOn, endsOn: template.rule.endsOn ?? "", weekdays: template.rule.weekdays ?? [], goalId: template.goalId ?? "", areaId: template.areaId ?? "", missedPolicy: template.missedPolicy, checklist: template.checklist.map((item) => item.title).join("\n"), updateFuture: true } : defaultForm(currentDate));
    setError("");
    setPartial(false);
  // Initialise one create/edit session only. Refetches while the dialog is open
  // must not overwrite text the user has already entered.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDate, open, templateId]);

  const previewTemplate = useMemo(() => ({
    id: "preview", title: form.title || t("Działanie"), detail: "", timezone: state.workspaceTimezone, startsOn: form.startsOn,
    rule: { unit: form.unit, interval: Math.max(1, Number(form.interval) || 1), weekdays: form.unit === "week" ? form.weekdays : undefined, dayOfMonth: form.unit === "month" ? Number(form.startsOn.slice(8, 10)) : undefined, endsOn: form.endsOn || undefined },
    missedPolicy: form.missedPolicy, status: "active", checklist: [], skippedOccurrenceCount: 0, createdAt: "", updatedAt: ""
  } as RecurringActionTemplate), [form, state.workspaceTimezone]);
  const preview = useMemo(() => nextOccurrenceDates(previewTemplate, currentDate, 3), [currentDate, previewTemplate]);
  const context = state.goals.find((goal) => goal.id === form.goalId)?.title ?? state.areas.find((area) => area.id === form.areaId)?.name ?? t("Samodzielna rutyna");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current) return;
    if (completion.receipt && !completion.receipt.pendingOccurrences) { if (completion.finish(formDraft.clear)) onClose(); return; }
    const interval = Number(form.interval);
    let validationError: string | undefined;
    if (!form.title.trim()) validationError = t("Podaj nazwę Rutyny.");
    else if (!Number.isInteger(interval) || interval < 1 || interval > 99) validationError = t("Interwał musi być liczbą całkowitą od 1 do 99.");
    else if (!form.startsOn) validationError = t("Podaj datę początku Rutyny.");
    else if (form.endsOn && form.endsOn < form.startsOn) validationError = t("Data końca nie może poprzedzać początku.");
    else if (form.unit === "week" && !form.weekdays.length) validationError = t("Wybierz co najmniej jeden dzień tygodnia.");
    if (validationError) { setError(validationError); return; }
    if (!formDraft.flush()) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    const input = { title: form.title, detail: form.detail, startsOn: form.startsOn, goalId: form.goalId || undefined, areaId: form.areaId || undefined, rule: { unit: form.unit, interval, weekdays: form.unit === "week" ? form.weekdays : undefined, dayOfMonth: form.unit === "month" ? Number(form.startsOn.slice(8, 10)) : undefined, endsOn: form.endsOn || undefined }, missedPolicy: form.missedPolicy, checklist: form.checklist.split("\n").map((item) => item.trim()).filter(Boolean) };
    let persisted = Boolean(completion.receipt);
    try {
      if (!completion.receipt) {
        await updateRecurringAction(templateId, input, form.updateFuture);
        persisted = true;
        if (!completion.remember({ id: templateId, url: `/routines?series=${templateId}`, message: t("Rutynę zapisano."), pendingOccurrences: true })) { setError(t("Zapis potwierdzony. Usuń zapisany szkic.")); return; }
      }
      await materializeRecurring(currentDate);
      completion.remember({ id: templateId, url: `/routines?series=${templateId}`, message: t("Rutynę zapisano.") });
      setPartial(false);
      if (!completion.finish(formDraft.clear)) { setError(t("Zapis potwierdzony. Usuń zapisany szkic.")); return; }
      onClose();
    } catch (caught) {
      if (persisted) {
        setPartial(true);
        setError(t("Rutyna została zapisana, ale nie udało się przygotować jej wystąpień. Ponów przygotowanie."));
      } else setError(caught instanceof Error ? caught.message : t("Nie udało się zapisać Rutyny."));
    } finally {
      savingRef.current = false; setSaving(false);
    }
  };

  return <CreationDialog open={open} closeDisabled={saving} title={t("Edytuj Rutynę")} onClose={() => { if (!savingRef.current && formDraft.flush()) onClose(); }}>
    <form className="quick-add" onSubmit={submit}><CreationBody><fieldset className="creation-fields" disabled={saving || Boolean(completion.receipt)}>
      <section className="guided-section"><div className="guided-section-title"><span>1</span><div><strong>{t("Co ma wracać?")}</strong><small>{t("Nazwa opisuje pojedyncze wykonanie.")}</small></div></div><label className="field-label" htmlFor="recurring-title">{t("Nazwa")}</label><input id="recurring-title" placeholder={t("Np. Przegląd planu na tydzień")} value={form.title} onChange={(event) => updateForm((current) => ({ ...current, title: event.target.value }))} required /></section>
      <section className="guided-section"><div className="guided-section-title"><span>2</span><div><strong>{t("Jak często?")}</strong><small>{t("Wybierz rytm, interwał i dni.")}</small></div></div><fieldset className="frequency-picker"><legend className="sr-only">{t("Powtarzaj")}</legend>{([{"value":"day","label":t("Codziennie"),"hint":t("Rytm dzienny")},{"value":"week","label":t("Co tydzień"),"hint":t("Wybrane dni")},{"value":"month","label":t("Co miesiąc"),"hint":t("Ten sam dzień")}] as const).map((option) => <button type="button" key={option.value} aria-pressed={form.unit === option.value} onClick={() => updateForm((current) => ({ ...current, unit: option.value }))}><strong>{option.label}</strong><small>{option.hint}</small></button>)}</fieldset><label className="field-label" htmlFor="recurring-interval">{t("Powtarzaj co ile")}{" "}{form.unit === "day" ? t("dni") : form.unit === "week" ? t("tygodni") : t("miesięcy")}?</label><input className="interval-input" id="recurring-interval" type="number" min="1" max="99" value={form.interval} onChange={(event) => updateForm((current) => ({ ...current, interval: event.target.value }))} />{form.unit === "week" && <fieldset className="weekday-picker"><legend>{t("Dni tygodnia")}</legend>{[[t("Pn"), 1], [t("Wt"), 2], [t("Śr"), 3], [t("Cz"), 4], [t("Pt"), 5], [t("So"), 6], [t("Nd"), 0]].map(([label, value]) => <label key={label}><input type="checkbox" aria-label={t("Wybierz {0}", label)} checked={form.weekdays.includes(value as number)} onChange={(event) => updateForm((current) => ({ ...current, weekdays: event.target.checked ? [...current.weekdays, value as number].sort() : current.weekdays.filter((day) => day !== value) }))} />{label}</label>)}</fieldset>}</section>
      <section className="guided-section"><div className="guided-section-title"><span>3</span><div><strong>{t("Od kiedy i w jakim kontekście?")}</strong><small>{t("Rutyna może wspierać grupę działań lub projekt albo działać samodzielnie.")}</small></div></div><div className="quick-choice-row" role="group" aria-label={t("Szybki początek")}><button type="button" aria-pressed={form.startsOn === currentDate} onClick={() => updateForm((current) => ({ ...current, startsOn: currentDate }))}>{t("Od dzisiaj")}</button><button type="button" aria-pressed={form.startsOn === shiftDate(currentDate, 1)} onClick={() => updateForm((current) => ({ ...current, startsOn: shiftDate(currentDate, 1) }))}>{t("Od jutra")}</button></div><label className="field-label" htmlFor="recurring-start">{t("Początek")}</label><input id="recurring-start" type="date" value={form.startsOn} onChange={(event) => updateForm((current) => ({ ...current, startsOn: event.target.value }))} required /></section>
      <details className="advanced-fields"><summary>{t("Więcej opcji")}</summary><div><label className="field-label" htmlFor="recurring-detail">{t("Opis")}</label><textarea id="recurring-detail" rows={2} value={form.detail} onChange={(event) => updateForm((current) => ({ ...current, detail: event.target.value }))} /><label className="field-label" htmlFor="recurring-goal">{t("Grupa działań lub Projekt")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><select id="recurring-goal" value={form.goalId || (form.areaId ? `area:${form.areaId}` : "")} onChange={(event) => { const value = event.target.value; updateForm((current) => ({ ...current, goalId: value.startsWith("area:") ? "" : value, areaId: value.startsWith("area:") ? value.slice(5) : "" })); }}><option value="">{t("Samodzielne")}</option><optgroup label={t("Grupy działań")}>{state.goals.filter((goal) => goal.visibility === "active" && goal.status === "active").map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</optgroup><optgroup label={t("Projekty")}>{state.areas.filter((area) => area.visibility === "active").map((area) => <option key={area.id} value={`area:${area.id}`}>{area.name}</option>)}</optgroup></select><label className="field-label" htmlFor="recurring-end">{t("Koniec")}{" "}<span className="optional-label">{t("opcjonalnie")}</span></label><input id="recurring-end" type="date" min={form.startsOn} value={form.endsOn} onChange={(event) => updateForm((current) => ({ ...current, endsOn: event.target.value }))} /><label className="field-label" htmlFor="missed-policy">{t("Po dłuższej przerwie")}</label><select id="missed-policy" value={form.missedPolicy} onChange={(event) => updateForm((current) => ({ ...current, missedPolicy: event.target.value as FormState["missedPolicy"] }))}><option value="skip_missed">{t("Pomiń stare terminy (zalecane)")}</option><option value="carry_one">{t("Zachowaj najwyżej jeden zaległy")}</option></select><label className="field-label" htmlFor="recurring-checklist">{t("Checklista")}{" "}<span className="optional-label">{t("jeden punkt w linii")}</span></label><textarea id="recurring-checklist" rows={3} value={form.checklist} onChange={(event) => updateForm((current) => ({ ...current, checklist: event.target.value }))} />{templateId ? <label className="checkbox-row"><input type="checkbox" checked={form.updateFuture} onChange={(event) => updateForm((current) => ({ ...current, updateFuture: event.target.checked }))} />{t("Zastosuj zmiany także do przyszłych wystąpień")}</label> : null}</div></details>
      <div className="creation-summary recurring-summary" aria-live="polite"><span className="creation-summary-icon"><Repeat2 /></span><div><small>{t("Tak zapiszesz Rutynę")}</small><strong>{form.title.trim() || t("Nowe Działanie cykliczne")}</strong><p><CalendarClock />{describeRecurringSchedule(previewTemplate)}</p><p><Layers3 />{context}</p>{form.checklist.trim() ? <p><ListChecks />{form.checklist.split("\n").filter((item) => item.trim()).length} {t("punktów checklisty")}</p> : null}</div></div>
      <p className="occurrence-preview"><CalendarClock /><span>{t("Najbliższe:")}{" "}{preview.length ? preview.map((date, index) => <span key={date}>{index ? ", " : ""}<time dateTime={date}>{formatOccurrence(date, state.workspaceTimezone)}</time></span>) : t("brak w wybranym zakresie")}</span></p>
      <details className="preset-library"><summary>{t("Zmień na szablon")}</summary><div>{presets.map((preset) => <button type="button" aria-pressed={form.title === preset.name} key={preset.name} onClick={() => updateForm((current) => ({ ...current, title: preset.name, unit: preset.unit, checklist: preset.checklist }))}>{preset.name}</button>)}</div></details>
      </fieldset>{error ? <p className={`auth-message ${partial ? "warning" : "error"}`} role="alert">{error}</p> : null}</CreationBody><CreationFooter><Button type="button" disabled={saving} onClick={onClose}>{t("Anuluj")}</Button><Button type="submit" variant="primary" loading={saving} disabled={!form.title.trim()}><Check />{completion.receipt && !completion.receipt.pendingOccurrences ? t("Usuń zapisany szkic") : partial || completion.receipt?.pendingOccurrences ? t("Ponów przygotowanie wystąpień") : t("Zapisz Rutynę")}</Button></CreationFooter>
    </form>
  </CreationDialog>;
}
