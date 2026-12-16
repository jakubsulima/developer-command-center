import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.3";
import { errorResponse, jsonResponse, corsHeaders } from "../_shared/http.ts";
import { decodeInboxTriageContext, hashInboxTriageContext } from "../_shared/ai/inbox-triage-context.ts";
import { buildInboxTriageSystemPrompt, INBOX_TRIAGE_PROMPT_VERSION } from "../_shared/ai/inbox-triage-prompt.ts";
import { inboxTriageJsonSchema, parseProviderJson, validateAndFinalizeInboxTriage } from "../_shared/ai/inbox-triage-schema.ts";
import { configureAIProvider } from "../_shared/ai/config.ts";
import { AIBudgetError, AIUsageMeter, budgetNanoUsd, finishAIRun, maxReservationNanoUsd, reserveAIRun } from "../_shared/ai/budget.ts";
import { parseOutputLanguage } from "../_shared/ai/language.ts";
import { AIProviderError } from "../_shared/ai/provider.ts";

import { parsePlan, planRequest } from "../_shared/ai/inbox-plan.ts";

const SCHEMA_VERSION = 1;
const CAPABILITY = "inbox_triage";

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
function parseRequest(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_request");
  const root = value as Record<string, unknown>;
  if (Object.keys(root).some((key) => !["workspaceId", "inboxItemId", "forceRefresh", "language", "batch"].includes(key)) || typeof root.workspaceId !== "string" || typeof root.inboxItemId !== "string" || (root.forceRefresh !== undefined && typeof root.forceRefresh !== "boolean")) throw new Error("invalid_request");
  const batch = root.batch as { ids: string[]; context: { actions: {id:string}[] } } | undefined;
  if (batch !== undefined && (!batch || !Array.isArray(batch.ids) || batch.ids[0] !== root.inboxItemId ||
      batch.ids.length > 40 || !batch.ids.every(id => typeof id === "string") ||
      !Array.isArray(batch.context?.actions))) throw Error("invalid_request");
  return { batch, workspaceId: root.workspaceId, inboxItemId: root.inboxItemId, forceRefresh: root.forceRefresh === true, language: parseOutputLanguage(root.language) };
}
function responsePayload(row: Record<string, unknown>, cached: boolean) {
  return { proposalId: row.id, inboxItemId: row.inbox_item_id, status: "ready", cached, generatedAt: row.created_at, provider: row.provider, model: row.model, proposal: row.proposal_json };
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return errorResponse("PROVIDER_REJECTED", "Dozwolona jest tylko metoda POST.", 405);
  const started = Date.now();
  const supabaseUrl = env("SUPABASE_URL"); const browserKey = keys("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_PUBLISHABLE_KEY") ?? keys("SUPABASE_ANON_KEYS", "SUPABASE_ANON_KEY"); const secretKey = keys("SUPABASE_SECRET_KEYS", "SUPABASE_SECRET_KEY") ?? keys("SUPABASE_SERVICE_ROLE_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !browserKey || !secretKey || env("AI_INBOX_TRIAGE_ENABLED", "true") !== "true") return errorResponse("AI_NOT_CONFIGURED", "Asystent Skrzynki nie jest skonfigurowany.", 503);
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return errorResponse("WORKSPACE_NOT_AVAILABLE", "Workspace nie jest dostępny.", 401);
  const userClient = createClient(supabaseUrl, browserKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(supabaseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let runId: string | undefined;
  let meter: AIUsageMeter | undefined;
  try {
    const body = parseRequest(await request.json());
    const token = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return errorResponse("WORKSPACE_NOT_AVAILABLE", "Workspace nie jest dostępny.", 401);
    const { data: contextData, error: contextError } = await userClient.rpc("get_ai_inbox_triage_context", { target_workspace_id: body.workspaceId, target_inbox_item_id: body.inboxItemId });
    if (contextError || !contextData) return errorResponse("WORKSPACE_NOT_AVAILABLE", "Workspace nie jest dostępny.", 404);
    const context = decodeInboxTriageContext(contextData);
    if (context.inbox.id !== body.inboxItemId || context.inbox.status !== "unprocessed") return errorResponse("INBOX_ITEM_NOT_AVAILABLE", "Element Skrzynki nie jest już dostępny do analizy.", 409);
    const { serialized: single, hash } = await hashInboxTriageContext(context, body.language);
    const batch = body.batch;
    let input: unknown = context;
    if (batch) {
      const result = await userClient.from("inbox_items").select("id,raw_content")
        .eq("workspace_id",body.workspaceId).eq("status","unprocessed").in("id",batch.ids);
      if (result.error || result.data?.length !== batch.ids.length) return errorResponse("INBOX_ITEM_NOT_AVAILABLE","Odśwież Skrzynkę.",409);
      input = { context: batch.context, inbox: result.data };
    }
    const serialized = batch ? JSON.stringify(input) : single;
    if (serialized.length > numberEnv("AI_MAX_INPUT_CHARS", 40_000, 5_000, 200_000)) return errorResponse("CONTEXT_TOO_LARGE", "Zakres danych jest zbyt duży do bezpiecznej analizy.", 413);
    const config = configureAIProvider(CAPABILITY, (name) => env(name)); const provider = config.provider; const promptVersion = numberEnv("AI_INBOX_TRIAGE_PROMPT_VERSION", INBOX_TRIAGE_PROMPT_VERSION, 1, 1000); const now = new Date();
    const retentionDays = numberEnv("AI_INBOX_TRIAGE_RETENTION_DAYS", 90, 7, 730);
    await Promise.all([
      admin.from("ai_inbox_triage_proposals").delete().eq("workspace_id", body.workspaceId).lt("created_at", new Date(now.getTime() - retentionDays * 86_400_000).toISOString()),
      admin.from("ai_runs").delete().eq("workspace_id", body.workspaceId).eq("user_id", authData.user.id).eq("capability", CAPABILITY).lt("created_at", new Date(now.getTime() - numberEnv("AI_RUN_RETENTION_DAYS", 30, 7, 365) * 86_400_000).toISOString())
    ]).catch(() => undefined);
    if (!batch && !body.forceRefresh) {
      const { data: cached } = await admin.from("ai_inbox_triage_proposals").select("*").eq("workspace_id", body.workspaceId).eq("inbox_item_id", body.inboxItemId).eq("context_hash", hash).eq("prompt_version", promptVersion).eq("schema_version", SCHEMA_VERSION).eq("provider", provider.name).eq("model", provider.model).gt("cache_expires_at", now.toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (cached) return jsonResponse(responsePayload(cached, true));
    }
    const providerRequest = batch ? planRequest(input, body.language, batch.ids.length) : { system: buildInboxTriageSystemPrompt(body.language), input: context, jsonSchema: inboxTriageJsonSchema, schemaName: "inbox_triage", maxOutputTokens: numberEnv("AI_INBOX_TRIAGE_MAX_OUTPUT_TOKENS", 700, 300, 3000), timeoutMs: numberEnv("AI_INBOX_TRIAGE_TIMEOUT_MS", 25_000, 3_000, 60_000) };
    const reservedNanoUsd = maxReservationNanoUsd(config, providerRequest, batch ? 1 : 2);
    runId = await reserveAIRun(admin, {
      workspaceId: body.workspaceId, userId: authData.user.id, capability: CAPABILITY, config,
      promptVersion, schemaVersion: SCHEMA_VERSION, inputChars: serialized.length, reservedNanoUsd,
      dailyLimit: numberEnv("AI_INBOX_TRIAGE_DAILY_LIMIT", 30, 1, 200), forceRefresh: body.forceRefresh,
      dailyBudgetNanoUsd: budgetNanoUsd(env("AI_WORKSPACE_DAILY_BUDGET_USD"), 0.5),
      monthlyBudgetNanoUsd: budgetNanoUsd(env("AI_PROJECT_MONTHLY_BUDGET_USD"), 5),
    });
    meter = new AIUsageMeter(config, reservedNanoUsd);
    if (batch) {
      const output = await meter.complete(providerRequest);
      const items = parsePlan(parseProviderJson(output.content), batch.ids, batch.context.actions.map(action => action.id));
      await finishAIRun(admin, {runId, status:"succeeded", meter, latencyMs: Date.now()-started});
      runId = undefined;
      return jsonResponse({items}, 200);
    }
    let providerResult;
    try { providerResult = await meter.complete(providerRequest); } catch (error) {
      if (!(error instanceof AIProviderError) || error.code === "PROVIDER_RATE_LIMITED" || (!error.retryable && error.code !== "PROVIDER_TIMEOUT")) throw error;
      providerResult = await meter.complete(providerRequest);
    }
    let proposal;
    try { proposal = validateAndFinalizeInboxTriage(parseProviderJson(providerResult.content), context); } catch {
      if (meter.attempts >= 2) throw new Error("invalid_model_output");
      const repaired = await meter.complete({ ...providerRequest, system: `${providerRequest.system} ${body.language === "en" ? "The previous response failed validation. Return valid JSON without commentary." : "Poprzedni wynik był niepoprawny. Zwróć poprawny JSON bez komentarza."}` });
      providerResult = repaired; proposal = validateAndFinalizeInboxTriage(parseProviderJson(repaired.content), context);
    }
    const cacheHours = numberEnv("AI_INBOX_TRIAGE_CACHE_HOURS", 24, 1, 168);
    const { data: saved, error: saveError } = await admin.from("ai_inbox_triage_proposals").insert({ workspace_id: body.workspaceId, language: body.language, created_by: authData.user.id, run_id: runId, inbox_item_id: body.inboxItemId, source_snapshot_at: context.sourceSnapshotAt, context_hash: hash, prompt_version: promptVersion, schema_version: SCHEMA_VERSION, provider: provider.name, model: provider.model, proposal_json: proposal, created_at: new Date().toISOString(), cache_expires_at: new Date(Date.now() + cacheHours * 3_600_000).toISOString() }).select("*").single();
    if (saveError || !saved) throw new Error("proposal_write_failed");
    await finishAIRun(admin, { runId, status: "succeeded", meter, latencyMs: Date.now() - started });
    runId = undefined;
    return jsonResponse(responsePayload(saved, false), 201);
  } catch (error) {
    const code = error instanceof AIBudgetError ? error.code : error instanceof AIProviderError ? error.code : error instanceof Error && error.message === "AI_NOT_CONFIGURED" ? "AI_NOT_CONFIGURED" : error instanceof Error && error.message === "invalid_request" ? "INVALID_REQUEST" : "INVALID_MODEL_OUTPUT";
    if (runId && meter) await finishAIRun(admin, { runId, status: "failed", errorCode: code, meter, latencyMs: Date.now() - started }).catch(() => undefined);
    const status = code === "AI_NOT_CONFIGURED" ? 503 : code === "AI_BUDGET_EXCEEDED" || code === "AI_RATE_LIMITED" || code === "PROVIDER_RATE_LIMITED" ? 429 : code === "PROVIDER_TIMEOUT" ? 504 : code === "PROVIDER_REJECTED" ? 502 : code === "INVALID_REQUEST" ? 400 : 422;
    const message = code === "INVALID_MODEL_OUTPUT" ? "Model zwrócił propozycję, której nie można bezpiecznie wyświetlić." : error instanceof Error ? error.message : "Nie udało się przygotować propozycji AI.";
    return errorResponse(code, message, status);
  }
});
