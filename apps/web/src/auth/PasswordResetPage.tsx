import { t } from "../i18n/language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/ui";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { AuthLayout } from "./AuthLayout";
import { passwordResetPath } from "./auth-context";
import { openPasswordRecovery } from "./passwordRecovery";

type Recovery = Awaited<ReturnType<typeof openPasswordRecovery>>;
type RecoveryState = "opening" | "ready" | "invalid" | "saved";

export default function PasswordResetPage() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const [callback] = useState(() => {
    const params = new URLSearchParams(search);
    return { code: params.get("code"), flowId: params.get("sb_flow_id") ?? undefined, hasParameters: Boolean(search || hash) };
  });
  const [status, setStatus] = useState<RecoveryState>(callback.code ? "opening" : "invalid");
  const incomingRecovery = useRef<Promise<Recovery> | null>(null);
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const passwordInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (callback.hasParameters) void navigate(passwordResetPath, { replace: true });
  }, [callback, navigate]);

  useEffect(() => {
    if (!callback.code) return;
    let active = true;
    incomingRecovery.current ??= openPasswordRecovery(callback.code, callback.flowId);
    void incomingRecovery.current.then((session) => {
      if (!active) return;
      setRecovery(session);
      setStatus("ready");
    }, () => { if (active) setStatus("invalid"); });
    return () => { active = false; };
  }, [callback]);

  useEffect(() => {
    if (status === "ready") passwordInput.current?.focus();
    else heading.current?.focus();
  }, [status]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!recovery || busy) return;
    if (password !== confirmation) {
      setError(t("Wpisane hasła muszą być takie same."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await recovery.updatePassword(password);
      if (result === "password") setError(t("Wybierz nowe, silniejsze hasło."));
      if (result === "retry") setError(t("Nie udało się zapisać hasła. Spróbuj ponownie."));
      if (result === "saved" || result === "expired") {
        setRecovery(null);
        setPassword("");
        setConfirmation("");
        setStatus(result === "saved" ? "saved" : "invalid");
      }
    } catch {
      setError(t("Nie udało się zapisać hasła. Spróbuj ponownie."));
    } finally {
      setBusy(false);
    }
  };

  // Changing the language reloads the page and clears the in-memory recovery session.
  return (
    <AuthLayout showLanguageSelect={status === "invalid" || status === "saved"}>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <div className="auth-heading">
          <h2 ref={heading} tabIndex={-1}>{status === "saved" ? t("Hasło zostało zmienione") : status === "invalid" ? t("Link jest nieważny") : t("Ustaw nowe hasło")}</h2>
          {status === "ready" && <p>{t("Wpisz nowe hasło. Użyj co najmniej 8 znaków.")}</p>}
          {status === "saved" && <p>{t("Zaloguj się do Command przy użyciu nowego hasła.")}</p>}
        </div>
        {status === "opening" && <p role="status">{t("Sprawdzanie linku do zmiany hasła…")}</p>}
        {status === "invalid" && <p className="auth-message error" role="alert">{t("Link wygasł, został użyty lub pochodzi z innej przeglądarki. Poproś o nowy link na ekranie logowania.")}</p>}
        {status === "ready" && <>
          <Label htmlFor="new-password">{t("Nowe hasło")}</Label>
          <Input ref={passwordInput} id="new-password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
          <Label htmlFor="confirm-password">{t("Powtórz nowe hasło")}</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
          {error && <p className="auth-message error" role="alert">{error}</p>}
          <Button type="submit" variant="primary" className="auth-submit" loading={busy}>{t("Zapisz nowe hasło")}</Button>
        </>}
        {status === "invalid" && <Link className="button button-primary" to="/" state={{ recover: true }} replace>{t("Poproś o nowy link")}</Link>}
        {status !== "opening" && <Link className="auth-help" to="/" replace>{t("Wróć do logowania")}</Link>}
      </form>
    </AuthLayout>
  );
}
