import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.3";
import { errorResponse, jsonResponse, corsHeaders } from "../_shared/http.ts";
import { projectSources } from "../_shared/ai/project-sources.ts";
import { actionSource, assist, type AssistRequest, type Source } from "../_shared/ai/assist.ts";
import { configureAIProvider } from "../_shared/ai/config.ts";
import { AIBudgetError, AIUsageMeter, budgetNanoUsd, finishAIRun, maxReservationNanoUsd, reserveAIRun } from "../_shared/ai/budget.ts";
import { AIProviderError } from "../_shared/ai/provider.ts";

function env(name: string, fallback?: string) { return Deno.env.get(name) ?? fallback; }
function numberEnv(name: string, fallback: number, min: number, max: number) {
  const parsed = Number(env(name));
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.trunc(parsed))) : fallback;
}
function keys(name: string, directName: string) {
  const direct = env(directName);
  if (direct) return direct;
  try { return (JSON.parse(env(name, "{}")!) as Record<string, string>).default; } catch { return undefined; }
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("PROVIDER_REJECTED", "Dozwolona jest tylko metoda POST.", 405);
  const started = Date.now();
  const supabaseUrl = env("SUPABASE_URL"); const browserKey = keys("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_PUBLISHABLE_KEY") ?? keys("SUPABASE_ANON_KEYS", "SUPABASE_ANON_KEY"); const secretKey = keys("SUPABASE_SECRET_KEYS", "SUPABASE_SECRET_KEY") ?? keys("SUPABASE_SERVICE_ROLE_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !browserKey || !secretKey) return errorResponse("AI_NOT_CONFIGURED", "Asystent nie jest skonfigurowany.", 503);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return errorResponse("WORKSPACE_NOT_AVAILABLE", "Workspace nie jest dostępny.", 401);
  const userClient = createClient(supabaseUrl, browserKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let runId: string | undefined;
  let meter: AIUsageMeter | undefined;
  try {
    const raw = await request.text();
    if (raw.length > 16000) throw new Error("invalid_request");
    const body: AssistRequest = JSON.parse(raw);
    const { data: { user }, error } = await userClient.auth.getUser(authorization.slice(7));
    if (error || !user) return errorResponse("WORKSPACE_NOT_AVAILABLE","Brak dostępu.",401);
    const summary = body.operation === "project_summary";
    if (env(summary ? "AI_PROJECT_SUMMARY_ENABLED" : "AI_KNOWLEDGE_ACTION_ENABLED") !== "true") throw new Error("AI_NOT_CONFIGURED");
    const read = async (): Promise<Source[]> => {
      if (summary) {
        const { data,error } = await userClient.rpc("get_ai_context_data", {
          target_workspace_id:body.workspaceId, target_type:"project", target_id:body.id
        });
        if (error || data?.workspaceId !== body.workspaceId) throw new Error("stale");
        return projectSources(data,body.id,body.keys ?? []);
      }
      const { data, error } = await userClient.rpc("get_action_source", {
        target_workspace_id: body.workspaceId, source_id: body.id, project_id: body.projectId ?? null
      });
      if (error || !data || !Number.isInteger(data.version)) throw new Error("stale");
      return [actionSource(data, data.project)];
    };
    const result = await assist(body, read, async request => {
      const cutoff = new Date(Date.now() - numberEnv("AI_RUN_RETENTION_DAYS",30,7,365) * 86400000);
      await admin.from("ai_runs").delete().eq("workspace_id",body.workspaceId).eq("user_id",user.id)
        .eq("capability",body.operation).lt("created_at",cutoff.toISOString());
      const inputChars = JSON.stringify(request.input).length;
      if (inputChars > numberEnv("AI_MAX_INPUT_CHARS", 40000, 1, 40000)) throw new Error("too_large");
      const config = configureAIProvider(summary ? "goal_portfolio_review" : "inbox_triage", env);
      const reservedNanoUsd = maxReservationNanoUsd(config, request, 1);
      runId = await reserveAIRun(admin, {
        workspaceId: body.workspaceId, userId: user.id, capability: body.operation, config,
        promptVersion: 1, schemaVersion: 1, inputChars, reservedNanoUsd,
        dailyLimit: numberEnv("AI_ASSIST_DAILY_LIMIT", 10, 1, 200), forceRefresh: false,
        dailyBudgetNanoUsd: budgetNanoUsd(env("AI_WORKSPACE_DAILY_BUDGET_USD"), 0.5),
        monthlyBudgetNanoUsd: budgetNanoUsd(env("AI_PROJECT_MONTHLY_BUDGET_USD"), 5)
      });
      meter = new AIUsageMeter(config, reservedNanoUsd);
      const manifest = await admin.from("ai_runs").update({source_keys:(request.input as Source[]).map(s => s.key)}).eq("id",runId);
      if (manifest.error) throw new Error("manifest_failed");
      return meter.complete(request);
    });
    if (!meter || !runId) throw new Error("missing_run");
    await finishAIRun(admin, {runId,status:"succeeded",meter,latencyMs:Date.now()-started});
    return jsonResponse(result);
  } catch (error) {
    const code = error instanceof AIBudgetError || error instanceof AIProviderError ? error.code :
      error instanceof Error && error.message === "stale" ? "STALE" :
      error instanceof Error && error.message === "AI_NOT_CONFIGURED" ? "AI_NOT_CONFIGURED" : "INVALID_RESPONSE";
    if (runId && meter) await finishAIRun(admin, {runId,status:"failed",meter,errorCode:code,latencyMs:Date.now()-started}).catch(() => undefined);
    return errorResponse(code,"Nie udało się przygotować odpowiedzi.",error instanceof AIBudgetError ? 429 : code === "STALE" ? 409 : 422);
  }
});
