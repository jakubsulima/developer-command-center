import { t } from "../i18n/language";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { useAuth } from "./useAuth";
import { Button } from "../components/ui";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { runtimeConfig } from "../lib/runtime";
import { AuthLayout } from "./AuthLayout";

function AccountRecoveryHelp() {
  const projectRef = runtimeConfig.supabase
    ? new URL(runtimeConfig.supabase.url).hostname.match(/^([a-z0-9]+)\.supabase\.co$/)?.[1]
    : undefined;
  const dashboard = projectRef ? `https://supabase.com/dashboard/project/${projectRef}/auth/users` : "https://supabase.com/dashboard/projects";

  return (
    <details className="auth-help">
      <summary>{t("Nie pamiętam hasła")}</summary>
      <p>{t("Skontaktuj się z administratorem Command i podaj adres e-mail używany do logowania.")}</p>
      {runtimeConfig.authSupportEmail && <a href={`mailto:${runtimeConfig.authSupportEmail}`}>{t("Napisz do administratora")}</a>}
      <details>
        <summary>{t("Dla administratora")}</summary>
        <p>{t("Odszukaj konto użytkownika według adresu e-mail w sekcji Authentication → Users.")}</p>
        <a href={dashboard}>{t("Otwórz panel Supabase")}</a>
      </details>
    </details>
  );
}

export function AuthPage({ unavailableReset = false, recover = false }: { unavailableReset?: boolean; recover?: boolean }) {
  const { mode: authMode, signIn, signUp, continueInDemo } = useAuth();
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "recover">(recover ? "recover" : "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [editingWorkspace, setEditingWorkspace] = useState(false);
  const [workspaceName, setWorkspaceName] = useState(t("Osobiste"));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);
  const recoveryButton = useRef<HTMLButtonElement>(null);
  const restoreRecoveryFocus = useRef(false);

  useEffect(() => {
    if (mode === "recover") emailInput.current?.focus();
    if (mode === "sign-in" && restoreRecoveryFocus.current) {
      recoveryButton.current?.focus();
      restoreRecoveryFocus.current = false;
    }
  }, [mode]);

  const changeMode = (next: typeof mode) => {
    if (next === mode) return;
    if (mode === "recover") restoreRecoveryFocus.current = true;
    if (next === "recover") {
      setPassword("");
      setShowPassword(false);
    }
    setMode(next);
    setError("");
    setSuccess("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      if (mode === "recover") {
        const { requestPasswordReset } = await import("./passwordRecovery");
        await requestPasswordReset(email.trim());
        setSuccess(t("Jeśli ten adres jest przypisany do konta, otrzymasz link do ustawienia nowego hasła. Otwórz go w tej samej przeglądarce."));
        return;
      }
      const result = mode === "sign-in"
        ? await signIn(email, password)
        : await signUp({ email, password, name, workspaceName });
      if (result.error) setError(result.error);
      else if (result.confirmationRequired) setSuccess(t("Sprawdź skrzynkę e-mail i potwierdź rejestrację."));
    } catch {
      setError(mode === "recover"
        ? t("Nie udało się wysłać linku. Sprawdź połączenie i spróbuj ponownie za chwilę.")
        : t("Nie udało się połączyć. Spróbuj ponownie."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
        <form className="auth-form" onSubmit={submit}>
          {runtimeConfig.signupEnabled && mode !== "recover" && <div className="auth-tabs" role="tablist" aria-label={t("Sposób uwierzytelnienia")}>
            <button type="button" role="tab" disabled={loading} aria-selected={mode === "sign-in"} className={mode === "sign-in" ? "active" : ""} onClick={() => changeMode("sign-in")}>{t("Logowanie")}</button>
            <button type="button" role="tab" disabled={loading} aria-selected={mode === "sign-up"} className={mode === "sign-up" ? "active" : ""} onClick={() => changeMode("sign-up")}>{t("Nowe konto")}</button>
          </div>}
          <div className="auth-heading">
            <h2>{mode === "recover" ? t("Odzyskaj dostęp") : mode === "sign-in" ? t("Witaj ponownie") : t("Utwórz prywatną przestrzeń pracy")}</h2>
            <p>{mode === "recover" ? t("Podaj adres e-mail używany do logowania w Command.") : mode === "sign-in" ? t("Wróć dokładnie tam, gdzie przerwałeś.") : t("Zacznij od jednego odizolowanego miejsca na własną pracę.")}</p>
          </div>

          {mode === "sign-up" && <>
            <Label htmlFor="auth-name">{t("Imię i nazwisko")}</Label>
            <Input id="auth-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
            {editingWorkspace || !workspaceName.trim() ? <>
              <Label htmlFor="workspace-name">{t("Nazwa przestrzeni pracy")}</Label>
              <Input id="workspace-name" autoFocus pattern=".*[^ ].*" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} required />
            </> : <button type="button" className="auth-workspace-name" onClick={() => setEditingWorkspace(true)}>
              {t("Nazwa przestrzeni pracy")} · {workspaceName} <span>{t("Zmień nazwę")}</span>
            </button>}
          </>}
          <Label htmlFor="auth-email">{t("Adres e-mail")}</Label>
          <div className="input-with-icon"><Mail /><Input ref={emailInput} id="auth-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
          {mode !== "recover" && <>
            <Label htmlFor="auth-password">{t("Hasło")}</Label>
            <div className="input-with-icon"><LockKeyhole /><Input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? t("Ukryj hasło") : t("Pokaż hasło")}>{showPassword ? <EyeOff /> : <Eye />}</button></div>
          </>}

          {unavailableReset && <p className="auth-message error" role="alert">{t("Odzyskiwanie hasła przez link jest wyłączone dla tej przestrzeni. Skorzystaj z pomocy „Nie pamiętam hasła”.")}</p>}
          {error && <p className="auth-message error" role="alert">{error}</p>}
          {success && <p className="auth-message success" role="status">{success}</p>}
          <Button type="submit" variant="primary" className="auth-submit" loading={loading}>{mode === "recover" ? t("Wyślij link do zmiany hasła") : mode === "sign-in" ? t("Zaloguj się") : t("Utwórz konto")}<ArrowRight /></Button>
          {mode === "sign-in" && authMode === "supabase" && ((runtimeConfig.passwordResetEnabled ?? runtimeConfig.signupEnabled)
            ? <button ref={recoveryButton} type="button" className="auth-help" disabled={loading} onClick={() => changeMode("recover")}>{t("Nie pamiętam hasła")}</button>
            : <AccountRecoveryHelp />)}
          {mode === "recover" && <Button type="button" variant="ghost" className="auth-help" disabled={loading} onClick={() => changeMode("sign-in")}>{t("Wróć do logowania")}</Button>}
          {mode !== "recover" && runtimeConfig.demoEnabled && <>
            <div className="auth-divider"><span>{t("lub")}</span></div>
            <Button type="button" onClick={continueInDemo}>{t("Otwórz wersję demonstracyjną")}</Button>
            <p className="auth-footnote">{t("Wersja demo zapisuje dane wyłącznie w tej przeglądarce.")}</p>
          </>}
        </form>
    </AuthLayout>
  );
}
