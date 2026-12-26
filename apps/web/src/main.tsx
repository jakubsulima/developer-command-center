import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./app/App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { AppErrorReporter } from "./lib/appErrorReporter";
import { AuthGate } from "./auth/AuthGate";
import { AuthRoot } from "./auth/AuthRoot";
import { language, t } from "./i18n/language";
import { installPerformanceMetrics } from "./lib/performanceMetrics";
import "./styles.css";
import "./polish.css";
import "./desktop.css";
import "./pages/actions-workspace.css";

document.documentElement.lang = language;
document.querySelector('meta[name="description"]')?.setAttribute("content", t("Spokojne centrum prowadzenia pracy i nauki"));
if (language === "en") {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifest) manifest.href = "/manifest-en.webmanifest";
}
if ("caches" in window) {
  void window.caches.open("command-preferences").then((cache) =>
    cache.put("/__command_language__", new Response(language)),
  ).catch(() => undefined);
}

AppErrorReporter.install();
installPerformanceMetrics();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 1 }
  }
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary><AuthRoot><AuthGate><App /></AuthGate></AuthRoot></AppErrorBoundary>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>
);
