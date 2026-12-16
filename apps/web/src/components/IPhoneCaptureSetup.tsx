import { t } from "../i18n/language";
import { useStore } from "../app/useStore";
import { requireSupabaseConfig } from "../lib/runtime";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Panel } from "./ui";
export function IPhoneCaptureSetup() {
  const { mode, state } = useStore();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const configure = async (revoke:boolean) => {
    setBusy(true);
    try {
      const hex = (bytes:Uint8Array) => Array.from(bytes,byte => byte.toString(16).padStart(2,"0")).join("");
      const secret = revoke ? "" : hex(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
      const {getSupabase} = await import("../lib/supabase");
      const {error} = await getSupabase().rpc("configure_shortcut",{target_workspace_id:state.workspaceId,digest_hex:revoke ? null : hex(new Uint8Array(digest))});
      if (error) throw error;
      setToken(secret);
      setMessage(revoke ? t("Klucz unieważniony.") : t("Skopiuj klucz teraz. Po zamknięciu ustawień nie będzie widoczny."));
    } catch {setMessage(t("Nie udało się zmienić klucza."));}
    finally {setBusy(false);}
  };
  const url = `${window.location.origin}/capture`;
  return <Panel id="quick-capture"><h2>{t("Szybki zapis na iPhonie")}</h2><p>{t("Dodaj Command do ekranu początkowego z menu Udostępnij w Safari. Otwieraj jako aplikację.")}</p><details><summary>{t("Osobny skrót prosto do zapisu")}</summary><ol><li>{t("W aplikacji Skróty utwórz skrót z adresem poniżej i akcją Otwórz adresy URL.")}</li><li>{t("Nazwij go „Zapisz w Command”.")}</li><li>{t("W szczegółach skrótu wybierz Dodaj do ekranu początkowego.")}</li></ol><p>{t("Przy pierwszym otwarciu może być potrzebne logowanie w Safari.")}</p></details><p><Link to="/capture">{t("Otwórz szybki zapis")}</Link></p><input aria-label={t("Adres szybkiego zapisu")} readOnly value={url} onFocus={(event) => event.target.select()} /><Button onClick={() => void (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject(new Error("clipboard_unavailable"))).then(() => setMessage(t("Skopiowano adres."))).catch(() => setMessage(t("Zaznacz i skopiuj adres z pola.")))}>{t("Kopiuj adres")}</Button>
    {mode === "supabase" && state.workspaceId && <details>
      <summary>{t("Skróty iOS · Dodaj do Inboxa i Dodaj z komentarzem")}</summary>
      <p>{t("Oba skróty używają jednego klucza tylko do zapisu. Wygenerowanie nowego unieważnia poprzedni.")}</p>
      <input aria-label={t("Adres API")} readOnly value={requireSupabaseConfig().url + "/functions/v1/shortcut-capture"} onFocus={event => event.target.select()}/>
      <div className="button-row">
        <Button disabled={busy} onClick={() => void configure(false)}>{t("Wygeneruj nowy klucz")}</Button>
        <Button disabled={busy} onClick={() => void configure(true)}>{t("Unieważnij klucz")}</Button>
      </div>
      {token && <input readOnly aria-label="X-Capture-Key" value={token} onFocus={event => event.target.select()}/>}
      <p>{t("W Skrótach wybierz „Pobierz zawartość URL”, metodę POST i nagłówek X-Capture-Key. Wyślij JSON z polami id (stała nazwa pliku) i content (tekst lub link).")}</p>
    </details>}
    {message ? <p role="status">{message}</p> : null}</Panel>;
}
