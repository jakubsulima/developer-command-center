import { t } from "../i18n/language";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { runtimeConfig } from "../lib/runtime";
import { getSupabase } from "../lib/supabase";
import { AuthContext, demoUser, type AuthContextValue, type CurrentUser } from "./auth-context";
import { clearPersistentDrafts, clearUnscopedPrivateBrowserState } from "./private-browser-state";
import { markStartupPhase, recordStartupTiming } from "../lib/startupMetrics";
import { clearFirstFlowSnapshot } from "../lib/firstFlow";

const demoSessionKey = "command-center-demo-session";

function mapUser(user: User): CurrentUser {
  const fullName = typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  return {
    id: user.id,
    email: user.email ?? "",
    name: fullName || user.email?.split("@")[0] || t("Użytkownik")
  };
}

export default function SupabaseAuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoOverride, setDemoOverride] = useState(() => {
    try { return runtimeConfig.demoEnabled && sessionStorage.getItem(demoSessionKey) === "active"; }
    catch { return false; }
  });

  useEffect(() => {
    const client = getSupabase();
    let active = true;
    let sessionResolved = false;

    const startedAt = performance.now();
    void client.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      setUser(!error && data.user ? mapUser(data.user) : null);
      setLoading(false);
      sessionResolved = true;
      recordStartupTiming("supabase-auth", performance.now() - startedAt);
      markStartupPhase("session-resolved");
    });

    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        queryClient.removeQueries({ queryKey: ["workspace-state"] });
        clearPersistentDrafts();
        clearUnscopedPrivateBrowserState();
        clearFirstFlowSnapshot();
        setUser(null);
      }
      else if (session?.user) setUser(mapUser(session.user));
      if (sessionResolved) setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(() => ({
    mode: demoOverride ? "demo" : "supabase",
    user: demoOverride ? demoUser : user,
    loading: demoOverride ? false : loading,
    async signIn(email, password) {
      const { error } = await getSupabase().auth.signInWithPassword({ email, password });
      return error ? { error: error.message } : {};
    },
    async signUp({ email, password, name, workspaceName }) {
      const { data, error } = await getSupabase().auth.signUp({
        email,
        password,
        options: { data: { full_name: name, workspace_name: workspaceName } }
      });
      if (error) return { error: error.message };
      return { confirmationRequired: !data.session };
    },
    async signOut() {
      if (demoOverride) {
        clearUnscopedPrivateBrowserState();
        clearPersistentDrafts();
        try { sessionStorage.removeItem(demoSessionKey); } catch { /* Optional tab preference. */ }
        setDemoOverride(false);
        return;
      }
      await (await import("../data/returnReminders")).detachReminderDevice();
      const { error } = await getSupabase().auth.signOut({ scope: "local" });
      if (error) throw error;
      queryClient.removeQueries({ queryKey: ["workspace-state"] });
      clearPersistentDrafts();
      clearUnscopedPrivateBrowserState();
      clearFirstFlowSnapshot();
      setUser(null);
    },
    continueInDemo() {
      // AuthPage decides whether this capability is exposed. Keeping the
      // context action deterministic also makes embedded clients predictable.
      try { sessionStorage.setItem(demoSessionKey, "active"); } catch { /* Demo still works in memory. */ }
      setDemoOverride(true);
    }
  }), [demoOverride, loading, queryClient, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
