import { StartLoading } from "../components/StartLoading";
import { t } from "../i18n/language";
import { lazy, Suspense, type ReactNode } from "react";
import { isSupabaseConfigured, runtimeConfig } from "../lib/runtime";
import { markStartupPhase } from "../lib/startupMetrics";
import DemoAuthProvider from "./DemoAuthProvider";

const supabaseAuthModule = isSupabaseConfigured
  ? import("./SupabaseAuthProvider").then((module) => {
      markStartupPhase("auth-module-ready");
      return module;
    })
  : null;
const SupabaseAuthProvider = lazy(() => supabaseAuthModule ?? import("./SupabaseAuthProvider"));

export function AuthRoot({ children }: { children: ReactNode }) {
  if (runtimeConfig.configurationError) {
    return (
      <main className="workspace-error" role="alert">
        <span className="loading-mark">!</span>
        <h1>{t("Backend nie jest skonfigurowany")}</h1>
        <p>{runtimeConfig.configurationError}</p>
        <p>{t("Uzupełnij zmienne środowiskowe zgodnie z")}{" "}<code>apps/web/.env.example</code> {t("i uruchom aplikację ponownie.")}</p>
      </main>
    );
  }
  if (!isSupabaseConfigured) {
    markStartupPhase("auth-module-ready");
    return <DemoAuthProvider>{children}</DemoAuthProvider>;
  }
  return (
    <Suspense fallback={<AppLoading label={t("Przygotowanie logowania…")} />}>
      <SupabaseAuthProvider>{children}</SupabaseAuthProvider>
    </Suspense>
  );
}

export function AppLoading({ label = t("Ładowanie Command…") }: { label?: string }) {
  if (window.location.pathname === "/") return <StartLoading label={label} />;
  return <div className="app-loading" role="status"><span className="loading-mark">&gt;_</span><span>{label}</span></div>;
}
