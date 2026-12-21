import { t } from "../i18n/language";
import { useLocation } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { StoreProvider } from "../app/store";
import { AppLoading } from "./AuthRoot";
import { AuthPage } from "./AuthPage";
import { useAuth } from "./useAuth";
import { passwordResetPath } from "./auth-context";
import { runtimeConfig } from "../lib/runtime";

const PasswordResetPage = lazy(() => import("./PasswordResetPage"));

export function AuthGate({ children }: { children: ReactNode }) {
  const { loading, mode, user } = useAuth();
  const { pathname, state } = useLocation();
  const canRecover = mode === "supabase" && (runtimeConfig.passwordResetEnabled ?? runtimeConfig.signupEnabled);
  if (pathname === passwordResetPath && canRecover) {
    return <Suspense fallback={<AppLoading label={t("Otwieranie zmiany hasła…")} />}><PasswordResetPage /></Suspense>;
  }
  if (loading) return <AppLoading label={t("Sprawdzanie sesji…")} />;
  if (!user || (pathname === passwordResetPath && mode === "supabase")) return <AuthPage recover={canRecover && state?.recover === true} unavailableReset={pathname === passwordResetPath} />;
  return <StoreProvider captureOnly={pathname === "/capture"}>{children}</StoreProvider>;
}
