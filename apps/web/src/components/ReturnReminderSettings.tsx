import { t } from "../i18n/language";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SettingsSection } from "./SettingsSection";
import { Bell } from "lucide-react";
import { useStore } from "../app/useStore";
import { useAuth } from "../auth/useAuth";
import { Button, Panel } from "./ui";
import { disableReturnReminder, loadReturnReminder, pushApplicationKey, reminderDeviceId, saveReturnReminder } from "../data/returnReminders";

const permissionDenied = t("Odblokuj powiadomienia w ustawieniach przeglądarki lub urządzenia.");

export function ReturnReminderSettings() {
  const { state, mode } = useStore();
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["return-reminder", user?.id, state.workspaceId];
  const query = useQuery({ queryKey: key, enabled: mode === "supabase" && Boolean(state.workspaceId), queryFn: () => loadReturnReminder(state.workspaceId!) });
  const [time, setTime] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [zone, setZone] = useState(state.workspaceTimezone);
  const [destination, setDestination] = useState<"/" | "/capture">("/capture");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim();
  const supported = typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  const [permission, setPermission] = useState<NotificationPermission>(supported ? Notification.permission : "default");
  useEffect(() => {
    if (!query.data || dirty) return;
    setTime(query.data.local_time.slice(0, 5)); setDays(query.data.weekdays); setZone(query.data.timezone); setDestination(query.data.destination);
  }, [dirty, query.data]);
  useEffect(() => {
    if (!supported) return;
    const update = () => setPermission(Notification.permission);
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, [supported]);
  const enabled = Boolean(query.data?.enabled);
  if (mode === "demo") {
    return (
      <SettingsSection icon={Bell} title={t("Przypomnienia")} description={t("Wyłączone w trybie demo")}>
        <p>{t("Zaloguj się, aby włączyć przypomnienia na tym urządzeniu.")}</p>
      </SettingsSection>
    );
  }
  const unavailable = !publicKey ? t("Powiadomienia nie są dostępne w tym wdrożeniu.")
    : !supported ? t("Użyj przeglądarki obsługującej powiadomienia. Na iPhonie dodaj Command do ekranu początkowego i otwórz go stamtąd.")
    : permission === "denied" ? permissionDenied
    : null;
  const save = async () => {
    if (busy || unavailable || !time || !days.length || !state.workspaceId || !user || !publicKey) return;
    try { new Intl.DateTimeFormat("pl", { timeZone: zone }); } catch { setFailed(true); setMessage(t("Wpisz poprawną strefę czasową, np. Europe/Warsaw.")); return; }
    setBusy(true); setMessage(""); setFailed(false);
    let created: PushSubscription | undefined;
    try {
      // Must run directly from the user's click, before other asynchronous work.
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") throw new Error(result === "denied"
        ? permissionDenied
        : t("Aby włączyć przypomnienia, spróbuj ponownie i zezwól na powiadomienia."));
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw new Error(t("Dodaj Command do ekranu początkowego i otwórz go ponownie."));
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) { subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushApplicationKey(publicKey) }); created = subscription; }
      await saveReturnReminder({ workspace_id: state.workspaceId, user_id: user.id, device_id: reminderDeviceId(), enabled: true, weekdays: days, local_time: time, timezone: zone, destination, subscription: subscription.toJSON() });
      created = undefined;
      setDirty(false); setMessage(t("Przypomnienie zapisano dla tego urządzenia."));
      await client.invalidateQueries({ queryKey: key });
    } catch (error) { await created?.unsubscribe().catch(() => undefined); setFailed(true); setMessage(error instanceof Error ? error.message : t("Nie udało się zapisać przypomnienia.")); }
    finally { setBusy(false); }
  };
  const disable = async () => {
    if (busy || !state.workspaceId) return;
    setBusy(true); setMessage("");
    try { await disableReturnReminder(state.workspaceId); await client.invalidateQueries({ queryKey: key }); setFailed(false); setMessage(t("Przypomnienie wyłączono.")); }
    catch (error) { setFailed(true); setMessage(error instanceof Error ? error.message : t("Nie udało się wyłączyć przypomnienia.")); }
    finally { setBusy(false); }
  };
  const description = unavailable ?? (enabled && query.data
    ? t("Harmonogram włączony · {0}", query.data.local_time.slice(0, 5))
    : t("Wybierz dni i porę powrotu do aplikacji"));

  return (
    <SettingsSection icon={Bell} title={t("Przypomnienia")} description={description}>
      <Panel className="return-reminder-settings">
        <p>{t("Jedna krótka zachęta o wybranej porze. Bez nadrabiania pominiętych dni.")}</p>
        {query.isPending ? <p>{t("Sprawdzanie ustawień…")}</p> : null}
        {query.isSuccess ? <p>{enabled ? t("Harmonogram włączony") : t("Harmonogram wyłączony")}</p> : null}
        {query.isError ? <p role="alert">{query.error.message} <button onClick={() => void query.refetch()}>{t("Spróbuj ponownie")}</button></p> : null}
        <fieldset disabled={busy || Boolean(unavailable) || query.isPending || query.isError}>
          <legend>{t("Twój rytm")}</legend>
          <div className="reminder-days">{[[1,t("Pn")],[2,t("Wt")],[3,t("Śr")],[4,t("Cz")],[5,t("Pt")],[6,t("So")],[0,t("Nd")]].map(([day,label]) => <label key={day}><input type="checkbox" checked={days.includes(Number(day))} onChange={(event) => { setDirty(true); setDays((current) => event.target.checked ? [...current, Number(day)] : current.filter((value) => value !== day)); }} />{label}</label>)}</div>
          <label>{t("Godzina")}<input type="time" value={time} onChange={(event) => { setDirty(true); setTime(event.target.value); }} /></label>
          <label>{t("Strefa czasowa")}<input value={zone} onChange={(event) => { setDirty(true); setZone(event.target.value); }} /></label>
          <label>{t("Po otwarciu")}<select value={destination} onChange={(event) => { setDirty(true); setDestination(event.target.value as "/" | "/capture"); }}><option value="/capture">{t("Szybki zapis")}</option><option value="/">{t("Wybierz działanie na dziś")}</option></select></label>
          {dirty ? <small>{t("Niezapisane zmiany")}</small> : null}
          <Button disabled={!time || !days.length} loading={busy} onClick={() => void save()}>{enabled ? t("Zapisz na tym urządzeniu") : t("Włącz na tym urządzeniu")}</Button>
        </fieldset>
        {enabled ? <Button variant="ghost" loading={busy} onClick={() => void disable()}>{t("Wyłącz przypomnienie")}</Button> : null}
        {message ? <p role={failed ? "alert" : "status"}>{message}</p> : null}
      </Panel>
    </SettingsSection>
  );
}
