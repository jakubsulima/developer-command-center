import { t } from "../i18n/language";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Panel } from "./ui";
export function IPhoneCaptureSetup() {
  const [message, setMessage] = useState("");
  const url = `${window.location.origin}/capture`;
  return <Panel id="quick-capture"><h2>{t("Szybki zapis na iPhonie")}</h2><p>{t("Dodaj Command do ekranu początkowego z menu Udostępnij w Safari. Otwieraj jako aplikację.")}</p><details><summary>{t("Osobny skrót prosto do zapisu")}</summary><ol><li>{t("W aplikacji Skróty utwórz skrót z adresem poniżej i akcją Otwórz adresy URL.")}</li><li>{t("Nazwij go „Zapisz w Command”.")}</li><li>{t("W szczegółach skrótu wybierz Dodaj do ekranu początkowego.")}</li></ol><p>{t("Przy pierwszym otwarciu może być potrzebne logowanie w Safari.")}</p></details><p><Link to="/capture">{t("Otwórz szybki zapis")}</Link></p><input aria-label={t("Adres szybkiego zapisu")} readOnly value={url} onFocus={(event) => event.target.select()} /><Button onClick={() => void (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject(new Error("clipboard_unavailable"))).then(() => setMessage(t("Skopiowano adres."))).catch(() => setMessage(t("Zaznacz i skopiuj adres z pola.")))}>{t("Kopiuj adres")}</Button>{message ? <p role="status">{message}</p> : null}</Panel>;
}
