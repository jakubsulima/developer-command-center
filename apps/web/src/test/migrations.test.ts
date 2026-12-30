// @vitest-environment node
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { emptyDraft, forkCreationDraft } from "../components/creationDraft";
import { normalizeCapture } from "../domain/capture";

const bootstrapUrl = new URL("../../../../supabase/tests/bootstrap.sql", import.meta.url);
const migrationUrls = [
  new URL("../../../../supabase/migrations/20260801071252_initial_command_center.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260801074308_add_ai_approval_command.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260801074644_add_project_creation_command.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260801075900_harden_focus_commands.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260801080732_add_audited_commands.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260804090000_add_reversible_state_commands.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260804124522_goal_centric_model.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260805193000_ui_ux_remediation_commands.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260807120000_projects_as_persistent_contexts.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260809130312_harden_public_release_boundaries.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260820182555_link_knowledge_as_decision_evidence.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260820182703_index_knowledge_evidence_fk.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260823070000_explicit_knowledge_relations.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260824054519_workspace_core_and_pages.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260825071833_add_ai_goal_reviews.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260827164703_ai_inbox_triage.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260830120000_workspace_architecture_invariants.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260830121000_current_project_read_boundary.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260908090100_workspace_weekly_summary_timezone.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260908090000_persistent_draft_version_checks.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260908154542_actions_list_pagination.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260908170000_action_status_version_checks.sql", import.meta.url),
  new URL("../../../../supabase/migrations/20260915131912_project_hierarchy.sql", import.meta.url)
];

const database = new PGlite();

async function scalar<T>(sql: string, params: unknown[] = []) {
  const result = await database.query<Record<string, T>>(sql, params);
  return Object.values(result.rows[0] ?? {})[0] as T;
}

describe("migracje Supabase", () => {
  beforeAll(async () => {
    await database.exec(await readFile(bootstrapUrl, "utf8"));
    for (const url of migrationUrls) {
      const sql = (await readFile(url, "utf8")).replace("create extension if not exists pgcrypto with schema extensions;", "");
      await database.exec(sql);
    }
    await database.exec("insert into auth.users(id) values ('ca990000-0000-0000-0000-000000000001')");
    await database.exec("insert into public.areas(id, workspace_id, name) select 'ca990000-0000-0000-0000-000000000010', workspace_id, 'Duży projekt' from public.workspace_members where user_id = 'ca990000-0000-0000-0000-000000000001'");
    await database.exec("insert into public.areas(id, workspace_id, name, parent_project_id) select 'ca990000-0000-0000-0000-000000000011', workspace_id, 'Mniejszy projekt', 'ca990000-0000-0000-0000-000000000010' from public.workspace_members where user_id = 'ca990000-0000-0000-0000-000000000001'");
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260915172247_project_categories.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260918060424_add_action_testing_status.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260918114425_fix_action_status_activity_audit.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260922135433_expand_action_status_filters.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260923131024_weekly_plan_and_blocker_review.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260924175159_ai_openai_budget.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260925100000_ai_goal_review_settings_and_claims.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260926150321_project_presets_and_reading_library.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260927054544_lock_knowledge_page_search_path.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260927093322_knowledge_filtered_page.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260927195000_weekly_review_snapshots.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20260927200000_weekly_activity_detail_pages.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261001090000_undo_action_completion_checked.sql", import.meta.url), "utf8"));
    for (const name of ["20261004105434_knowledge_discovery", "20261004105437_saved_action_views", "20261004105439_knowledge_reading_progress", "20261004110925_ai_context_export", "20261024175333_easy_capture_and_reminders", "20261026050255_correct_context_function_volatility"]) {
      await database.exec(await readFile(new URL(`../../../../supabase/migrations/${name}.sql`, import.meta.url), "utf8"));
    }
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261103200435_creation_triage_goal_options.sql", import.meta.url), "utf8"));
    // Exercise the upgrade with linked records that already exist in the old schema.
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id='ca990000-0000-0000-0000-000000000001'");
    const goal = crypto.randomUUID(), action = crypto.randomUUID(), routine = crypto.randomUUID(), knowledge = crypto.randomUUID();
    await database.query("insert into public.goals(id,workspace_id,area_id,title,outcome,target_date) values ($1,$2,'ca990000-0000-0000-0000-000000000010','Zachowane zadanie','Oryginalny rezultat','2027-01-01')", [goal, workspace]);
    await database.query("insert into public.recurring_action_templates(id,workspace_id,goal_id,title,starts_on,recurrence_rule) values ($1,$2,$3,'Zachowana rutyna','2026-11-14','{\"unit\":\"week\",\"interval\":1,\"weekdays\":[6]}')", [routine, workspace, goal]);
    await database.query("insert into public.actions(id,workspace_id,goal_id,title,detail,recurring_template_id,occurrence_date) values ($1,$2,$3,'Zachowane Działanie','Oryginalny opis',$4,'2026-11-14')", [action, workspace, goal, routine]);
    await database.query("insert into public.goal_criteria(workspace_id,goal_id,title,completed) values ($1,$2,'Oryginalne kryterium',true)", [workspace, goal]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'artifact','Zachowana Wiedza')", [knowledge, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$2,'Oryginalna treść')", [knowledge, workspace]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,goal_id,meaning) values ($1,$2,$3,'result')", [workspace, knowledge, goal]);
    await database.query("insert into public.progress_entries(workspace_id,goal_id,action_id,knowledge_entity_id,kind,content) values ($1,$2,$3,$4,'result','Oryginalny postęp')", [workspace, goal, action, knowledge]);
    const preservedTables = ["goals", "actions", "goal_criteria", "recurring_action_templates", "knowledge_links", "progress_entries", "knowledge_items"];
    const snapshots = await Promise.all(preservedTables.map((table) => scalar(`select jsonb_agg(to_jsonb(item)-'group_type' order by to_jsonb(item)::text) from public.${table} item`)));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261114114912_action_groups.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261120133947_study_project_preset.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261128085428_knowledge_project_search.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261128131639_knowledge_library_facets.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261201200531_add_ai_result_language.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261204092447_knowledge_edit_and_preview.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261206062841_knowledge_grouped_library.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261206072336_deduplicate_knowledge_search_sources.sql", import.meta.url), "utf8"));
    for (const [index, table] of preservedTables.entries()) {
      expect(await scalar(`select jsonb_agg(to_jsonb(item)-'group_type' order by (to_jsonb(item)-'group_type')::text) from public.${table} item`)).toEqual(snapshots[index]);
    }
    expect(await scalar("select group_type from public.goals where id=$1", [goal])).toBe("task");
    const oldAction = await scalar("select to_jsonb(item) from public.actions item where id=$1", [action]);
    const priorityCommand = crypto.randomUUID();
    await expect(database.query(
      "select public.update_action_with_priority_checked($1,1,'{\"priority\":\"high\"}'::jsonb,$2)", [action, priorityCommand]
    )).rejects.toMatchObject({ code: "42883" });
    expect(await scalar("select to_jsonb(item) from public.actions item where id=$1", [action])).toEqual(oldAction);
    expect(await scalar("select count(*)::int from public.activity_events where correlation_id=$1", [priorityCommand])).toBe(0);
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261206125048_action_priority.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261207051222_preserve_linked_search_result_rank.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261207072406_action_archive.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261213090000_link_open_action.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261213091000_material_sources.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261214091805_high_priority_actions.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261214092507_weekly_next_action.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261214170000_related_knowledge.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261214171000_context_assist.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261216090000_inbox_workflow.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261216091000_shortcut_capture.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261216100251_shortcut_capture_activity.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261229160000_project_types.sql", import.meta.url), "utf8"));
    await database.exec(await readFile(new URL("../../../../supabase/migrations/20261229170000_project_layout.sql", import.meta.url), "utf8"));
    expect(await scalar("select priority from public.actions where id=$1", [action])).toBe("normal");
    expect(await scalar("select has_function_privilege('anon', 'public.update_action_with_priority_checked(uuid, integer, jsonb, uuid)', 'EXECUTE')")).toBe(false);
    expect(await scalar("select to_jsonb(item)-'priority' from public.actions item where id=$1", [action])).toEqual(oldAction);
    await database.query("delete from public.progress_entries where goal_id=$1", [goal]);
    await database.query("delete from public.knowledge_links where goal_id=$1", [goal]);
    await database.query("delete from public.actions where id=$1", [action]);
    await database.query("delete from public.recurring_action_templates where id=$1", [routine]);
    await database.query("delete from public.goals where id=$1", [goal]);
    await database.query("delete from public.entities where id=$1", [knowledge]);
  }, 30_000);

  afterEach(async () => {
    await database.exec("reset role");
    await database.query("select set_config('request.jwt.claim.sub', '', false)");
  });

  it("zachowuje własny rodzaj po archiwizacji i izoluje rodzaje według Workspace", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID(), type = crypto.randomUUID(), area = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1), ($2)", [user, other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const second = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [other]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await database.query(`insert into public.project_types(id,workspace_id,name,preset,section_order,default_view,primary_action)
      values ($1,$2,'Badania','knowledge',array['goals','actions','overview','knowledge'],'knowledge','note')`, [type, workspace]);
    const add = "insert into public.areas(id,workspace_id,name,preset,project_type_id) values ($1,$2,'Projekt','knowledge',$3)";
    await database.query(add, [area, workspace, type]);
    const change = "update public.areas set project_layout=$1 where id=$2";
    await database.query(change, [JSON.stringify({ hidden: ["actions", "goals", "overview"], primary: "note" }), area]);
    await expect(database.query(change, ['{"hidden":["actions","actions"]}', area])).rejects.toThrow("project_layout");
    await expect(database.query(change, ['{"hidden":["actions","goals","overview","knowledge"]}', area])).rejects.toThrow("project_layout");
    await database.query(`update public.project_types set project_layout='{"books":true}', primary_action='book' where id=$1`, [type]);
    await database.query("update public.project_types set archived=true where id=$1", [type]);
    await database.query("update public.areas set name='Inna nazwa', project_type_id=$1 where id=$2", [type, area]);
    expect(await scalar("select project_type_id from public.areas where id=$1", [area])).toBe(type);
    await expect(database.query(add, [crypto.randomUUID(), workspace, type])).rejects.toThrow("project_type_unavailable");
    await database.query("update public.project_types set archived=false where id=$1", [type]);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [other]);
    expect(await scalar("select count(*)::int from public.project_types where id=$1", [type])).toBe(0);
    await expect(database.query(add, [crypto.randomUUID(), second, type])).rejects.toThrow("project_type_unavailable");
  });

  it("zapisuje wybór tygodnia raz i nie zastępuje równoległej decyzji", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1), ($2)", [user, other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    expect(await scalar("select has_function_privilege('anon','public.choose_weekly_action(uuid,uuid,text,text,date,boolean)','EXECUTE')")).toBe(false);
    expect(await scalar("select has_function_privilege('anon','public.get_high_priority_actions_page(uuid,text,text,uuid,uuid,date,integer,text,uuid)','EXECUTE')")).toBe(false);
    const weeklyGoal = crypto.randomUUID(), weeklyStep = crypto.randomUUID();
    await database.query("insert into public.goals(id,workspace_id,title,outcome) values ($1,$2,'Tydzień','')", [weeklyGoal, workspace]);
    for (let i = 0; i < 2; i++) expect(await scalar("select public.choose_weekly_action($1,$2,'Nowy')", [weeklyGoal, weeklyStep])).toBe(weeklyStep);
    expect(await scalar("select version from public.actions where id=$1 and is_next", [weeklyStep])).toBe(2);
    await expect(scalar("select public.choose_weekly_action($1,$2,'Inny')", [weeklyGoal, crypto.randomUUID()])).rejects.toThrow("next_action_changed");
    expect(await scalar("select count(*)::int from public.actions where goal_id=$1", [weeklyGoal])).toBe(1);
    const group = crypto.randomUUID(), step = crypto.randomUUID();
    await database.query("insert into public.goals(id,workspace_id,title,outcome) values ($1,$2,'Druga','')", [group, workspace]);
    await database.query("select public.create_action_item($1,$2,$3,null,'Krok','',null,false,$2)", [workspace, step, group]);
    expect(await scalar("select public.choose_weekly_action($1,$2)", [group, step])).toBe(step);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [other]);
    await expect(scalar("select public.choose_weekly_action($1,$2)", [group, step])).rejects.toThrow("goal_not_found");
  });

  it("atomowo archiwizuje Działania i zachowuje zapisane wykonanie tygodnia", async () => {
    const [user, otherUser, project, group, routine, nextStep, reviewId, material] = Array.from({ length: 8 }, () => crypto.randomUUID());
    // PGlite can archive several rows in one millisecond. The page breaks ties by id DESC.
    const [action, waiting, done, undated] = Array.from({ length: 4 }, () => crypto.randomUUID()).sort();
    await database.query("insert into auth.users(id) values ($1), ($2)", [user, otherUser]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const otherWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [otherUser]);
    const timezone = "Pacific/Kiritimati";
    await database.query("update public.workspaces set timezone=$2 where id=$1", [workspace, timezone]);
    const dates = await scalar<{ past: string; today: string; future: string; start: string; end: string }>(
      "select jsonb_build_object('past', local_day - 1, 'today', local_day, 'future', local_day + 1, 'start', date_trunc('week',local_day::timestamp)::date, 'end', date_trunc('week',local_day::timestamp)::date + 7) from (select (now() at time zone $1)::date as local_day) d",
      [timezone]
    );
    await database.query("insert into public.areas(id,workspace_id,name) values ($1,$2,'Projekt archiwizacji')", [project, workspace]);
    await database.query("insert into public.goals(id,workspace_id,area_id,title,outcome) values ($1,$2,$3,'Grupa archiwizacji','Rezultat')", [group, workspace, project]);
    await database.query("insert into public.recurring_action_templates(id,workspace_id,goal_id,title,starts_on,recurrence_rule) values ($1,$2,$3,'Rutyna archiwizacji',$4,'{\"unit\":\"day\",\"interval\":1}')", [routine, workspace, group, dates.past]);
    const checklist = [{ id: "check", title: "Treść listy", completed: true }];
    await database.query(
      "insert into public.actions(id,workspace_id,goal_id,recurring_template_id,occurrence_date,title,detail,priority,scheduled_for,pinned_to_today,is_next,checklist) values ($1,$2,$3,$4,$5,'Archiwiczny wyróżnik','Opis','high',$5,true,true,$6), ($7,$2,$3,$4,$8,'Następne wystąpienie','','normal',$8,false,false,'[]')",
      [action, workspace, group, routine, dates.past, JSON.stringify(checklist), nextStep, dates.future]
    );
    await database.query(
      "insert into public.actions(id,workspace_id,title,status,blocker,review_on,scheduled_for) values ($1,$2,'Oczekujące archiwalne','blocked','Oczekiwanie',$3,$3)",
      [waiting, workspace, dates.today]
    );
    await database.query(
      "insert into public.actions(id,workspace_id,title,status,completed_at,scheduled_for) values ($1,$2,'Wynik zapisany w planie','completed',now(),$3), ($4,$2,'Samodzielny bez terminu','ready',null,null)",
      [done, workspace, dates.today, undated]
    );
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'resource','Powiązany materiał')", [material, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$2,'Opis materiału')", [material, workspace]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,action_id,meaning) values ($1,$2,$3,'material')", [workspace, material, action]);
    const archivedLegacy = await scalar<string[]>(
      "with inserted as (insert into public.actions(workspace_id,title,archived_at) values ($1,'Starszy A','2000-01-01'),($1,'Starszy B','2000-01-01') returning id) select array_agg(id order by id desc) from inserted",
      [workspace]
    );

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const write = (id: string, version: number, visibility: "active" | "archived", key = crypto.randomUUID()) =>
      scalar<Record<string, unknown>>("select public.set_action_visibility_checked($1,$2,$3,$4,$5)", [workspace, id, version, visibility, key]);
    const detail = (id: string) => scalar<Record<string, unknown> | null>("select public.get_action_item($1)", [id]);
    type Page = { items: Array<{ id: string }>; nextCursor: { sortValue: string; id: string } | null };
    const archivePage = (size = 30, cursor?: NonNullable<Page["nextCursor"]>) => scalar<Page>(
      "select public.get_archived_actions_page($1,$2,$3,$4)", [workspace, size, cursor?.sortValue ?? null, cursor?.id ?? null]
    );
    const summary = () => scalar<{ completedActions: number }>("select public.get_workspace_weekly_summary($1)", [workspace]);
    const history = () => scalar<Page>("select public.get_weekly_activity_page($1,'actions',$2,$3,$4)", [workspace, dates.start, dates.end, timezone]);
    const snapshot = {
      version: 1,
      period: { startDate: dates.start, endDateExclusive: dates.end, timeZone: timezone },
      metrics: { completedActions: 1, knowledgeAdded: 0, progressUpdates: 0 },
      plan: { actions: [{ id: done, title: "Wynik zapisany w planie", scheduledFor: dates.today, status: "ready", version: 1 }] }
    };
    await database.query("select public.complete_weekly_review_v3($1,$2,'Wykonanie','{}','{}',$3,$4,$5,$6,$2)",
      [workspace, reviewId, dates.start, dates.end, timezone, JSON.stringify(snapshot)]);
    expect((await summary()).completedActions).toBe(1);
    expect((await history()).items.map((item) => item.id)).toEqual([done]);

    await database.query("select public.update_action_with_priority_checked($1,1,'{\"priority\":\"high\",\"detail\":\"Poprawiony opis\"}',$2)", [action, crypto.randomUUID()]);
    const archiveKey = crypto.randomUUID();
    await expect(write(action, 1, "archived", archiveKey)).rejects.toThrow("action_version_conflict");
    const archived = await write(action, 2, "archived", archiveKey);
    expect(archived).toMatchObject({
      id: action, goalId: group, recurringTemplateId: routine, occurrenceDate: dates.past,
      version: 3, priority: "high", status: "ready", detail: "Poprawiony opis", checklist,
      scheduledFor: dates.past, pinnedToToday: false, isNext: false, archivedAt: expect.any(String)
    });
    expect(await write(action, 2, "archived", archiveKey)).toEqual(archived);
    expect(await detail(action)).toEqual(archived);
    expect(await scalar("select knowledge_entity_id from public.knowledge_links where action_id=$1", [action])).toBe(material);
    await expect(write(waiting, 1, "archived", archiveKey)).rejects.toThrow("action_visibility_command_conflict");
    await expect(database.query("update public.actions set detail='Zmieniony po archiwizacji' where id=$1", [action])).rejects.toThrow("action_is_archived");
    await write(waiting, 1, "archived");
    await write(done, 1, "archived");
    await write(undated, 1, "archived");

    const recent = (await archivePage()).items.map((item) => item.id);
    expect(recent).toEqual([undated, done, waiting, action, ...archivedLegacy]);
    const paged: string[] = [];
    let cursor: NonNullable<Page["nextCursor"]> | undefined;
    do {
      const page = await archivePage(1, cursor);
      paged.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor && paged.length <= recent.length);
    expect(paged).toEqual(recent);
    expect((await scalar<Page>("select public.get_actions_page($1)", [workspace])).items.map((item) => item.id)).toEqual([nextStep]);
    expect((await scalar<Page>("select public.get_actions_page($1,'completed')", [workspace])).items).toEqual([]);
    expect((await scalar<Page>("select public.get_actions_filtered_page($1,'open','today',$2,$3,$4)", [workspace, project, group, dates.today])).items).toEqual([]);
    expect((await scalar<Page>("select public.get_waiting_actions_page($1)", [workspace])).items).toEqual([]);
    expect(await scalar("select public.search_workspace('Archiwiczny wyróżnik')")).toEqual([]);
    const core = await scalar<{ actions: Array<{ id: string }>; counts: object }>("select public.get_workspace_core($1)", [user]);
    expect(core.actions.map((item) => item.id)).toEqual([nextStep]);
    expect(core.counts).toMatchObject({ openActions: 1, start: 0 });

    expect((await summary()).completedActions).toBe(1);
    expect((await history()).items.map((item) => item.id)).toEqual([done]);
    expect((await scalar<Page>("select public.get_completed_actions_page($1)", [workspace])).items).toMatchObject([{ id: done, archivedAt: expect.any(String) }]);
    expect((await scalar<Page>("select public.get_reviews_page($1)", [workspace])).items).toMatchObject([{ id: reviewId, snapshot }]);

    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [otherUser]);
    expect(await detail(action)).toBeNull();
    expect((await archivePage()).items).toEqual([]);
    expect(await scalar("select count(*)::int from public.activity_events where correlation_id=$1", [archiveKey])).toBe(0);
    await expect(write(action, 3, "active")).rejects.toThrow("workspace_access_denied");
    await expect(database.query("select public.set_action_visibility_checked($1,$2,3,'active',$3)", [otherWorkspace, action, crypto.randomUUID()])).rejects.toThrow("action_not_found");

    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await database.query("select public.set_next_action_checked($1,$2,$3)", [group, nextStep, crypto.randomUUID()]);
    await database.query("select public.update_recurring_action_template($1,'{\"title\":\"Zmieniona Rutyna\"}',true,$2,$3)", [routine, dates.past, crypto.randomUUID()]);
    expect(await detail(action)).toEqual(archived);
    expect(await detail(nextStep)).toMatchObject({ title: "Zmieniona Rutyna", isNext: true, scheduledFor: dates.future });

    await database.query("update public.areas set archived_at=now() where id=$1", [project]);
    const archivedProjectCore = await scalar<typeof core>("select public.get_workspace_core($1)", [user]);
    expect(archivedProjectCore.actions.map((item) => item.id)).toEqual([nextStep]);
    expect(archivedProjectCore.counts).toMatchObject({ openActions: 0, start: 0 });
    expect(await detail(action)).toMatchObject({ archivedContext: true });
    const restoreKey = crypto.randomUUID();
    const restored = await write(action, 3, "active", restoreKey);
    expect(restored).toMatchObject({ archivedContext: true, archivedAt: null, version: 4, scheduledFor: null,
      previousScheduledFor: dates.past, isNext: false, pinnedToToday: false, priority: "high", status: "ready", checklist });
    expect(await scalar("select knowledge_entity_id from public.knowledge_links where action_id=$1", [action])).toBe(material);
    expect((await scalar<Page>("select public.get_actions_page($1)", [workspace])).items).toEqual([]);
    expect(await write(action, 2, "archived", archiveKey)).toEqual(restored);
    expect(await write(action, 3, "active", restoreKey)).toEqual(restored);
    expect(await scalar("select summary_diff from public.activity_events where correlation_id=$1", [restoreKey])).toMatchObject({
      scheduledFor: dates.past, clearedSchedule: true, changedAt: expect.any(String), visibility: "active"
    });
    expect(await scalar("select count(*)::int from public.activity_events where entity_ids=array[$1::uuid] and command_name='set_action_visibility_checked'", [action])).toBe(2);

    await database.query("update public.areas set archived_at=null where id=$1", [project]);
    const future = await detail(nextStep);
    await write(nextStep, Number(future?.version), "archived");
    expect(await write(nextStep, Number(future?.version) + 1, "active")).toMatchObject({ scheduledFor: dates.future });
    expect(await write(waiting, 2, "active")).toMatchObject({ scheduledFor: dates.today, status: "blocked", blocker: "Oczekiwanie", reviewOn: dates.today });
    expect(await write(undated, 2, "active")).toMatchObject({ scheduledFor: null });
    await write(action, 4, "archived");
    await database.query("update public.areas set trashed_at=now() where id=$1", [project]);
    expect(await detail(action)).toBeNull();
    const trashedProjectCore = await scalar<typeof core>("select public.get_workspace_core($1)", [user]);
    expect(trashedProjectCore.actions.map((item) => item.id)).not.toContain(nextStep);
    expect((await archivePage()).items.map((item) => item.id)).not.toContain(action);
    await expect(write(action, 5, "active")).rejects.toThrow("action_not_found");
  });

  it("zapisuje wersjonowany priorytet w Workspace i ustala kolejność przed kursorem wszystkich aktywnych list", async () => {
    const user = crypto.randomUUID(), otherUser = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1),($2)", [user, otherUser]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const id = (index: number) => `12340000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const group = id(100);
    await database.query("insert into public.goals(id,workspace_id,title,outcome,priority) values ($1,$2,'Grupa','','low')", [group, workspace]);
    const create = (index: number, date: string | null, pinned = false) => database.query(
      "select public.create_action_item($1,$2,$3,null,'Krok','',$4,$5,$2)", [workspace, id(index), group, date, pinned]
    );
    const today = "2026-12-06";
    for (let index = 1; index <= 5; index++) await create(index, today);
    await create(6, "2026-12-05");
    await create(7, "2026-12-07");
    await create(8, null);
    await create(9, null, true);
    await create(10, null);
    await create(11, null, true);

    type Item = { id: string; priority: string };
    type Page = { items: Item[]; nextCursor: { sortValue: string; id: string } | null };
    const first = (size = 2) => scalar<Page>("select public.get_actions_page($1,'open',null,null,$2,$3)", [workspace, today, size]);
    const update = (index: number, version: number, changes: object, key = crypto.randomUUID()) => {
      const command = "priority" in changes ? "update_action_with_priority_checked" : "update_action_checked";
      return scalar<Item>(`select row_to_json(public.${command}($1,$2,$3::jsonb,$4))`, [id(index), version, JSON.stringify(changes), key]);
    };
    expect((await first()).items).toEqual(expect.arrayContaining([expect.objectContaining({ id: id(1), priority: "normal" })]));
    expect((await first()).items.map((item) => item.id)).not.toContain(id(5));

    const key = crypto.randomUUID();
    for (const index of [5, 7, 10, 11]) await update(index, 1, { priority: "high" }, index === 5 ? key : undefined);
    expect(await update(5, 1, { priority: "high" }, key)).toMatchObject({ version: 2, priority: "high", scheduled_for: today, pinned_to_today: false, goal_id: group });
    await expect(update(5, 1, { title: "Starszy edytor" })).rejects.toThrow("action_version_conflict");
    await expect(update(5, 2, { priority: "low" })).rejects.toThrow("invalid_action_priority");
    await expect(update(5, 2, { priority: null })).rejects.toThrow("invalid_action_priority");
    expect(await update(5, 2, { detail: "Zachowaj priorytet" })).toMatchObject({ version: 3, priority: "high" });
    expect(await scalar("select priority from public.goals where id=$1", [group])).toBe("low");

    let page = await first();
    const ids = page.items.map((item) => item.id);
    while (page.nextCursor) {
      page = await scalar<Page>("select public.get_actions_page($1,'open',null,null,$2,2,$3,$4)", [workspace, today, page.nextCursor.sortValue, page.nextCursor.id]);
      ids.push(...page.items.map((item) => item.id));
      expect(ids.length).toBeLessThanOrEqual(11);
    }
    expect(ids).toEqual([6, 5, 1, 2, 3, 4, 11, 9, 7, 10, 8].map(id));
    expect(await scalar("select public.get_high_priority_actions_page($1,'open','unscheduled',null,$2,$3,1)", [workspace, group, today])).toMatchObject({ items: [{ id: id(10) }], nextCursor: null });
    const filtered = await scalar<Page>("select public.get_actions_filtered_page($1,'open','today',null,null,$2,1)", [workspace, today]);
    expect(filtered.items[0]).toMatchObject({ id: id(5), priority: "high" });
    expect((await scalar<Page>("select public.get_actions_filtered_page($1,'open','today',null,null,$2,1,$3,$4)", [workspace, today, filtered.nextCursor!.sortValue, filtered.nextCursor!.id])).items[0]?.id).toBe(id(1));
    expect((await scalar<Page>("select public.get_actions_filtered_page($1,'open','unscheduled',null,null,$2,5)", [workspace, today])).items.map((item) => item.id)).toEqual([id(10), id(8)]);
    expect(await scalar("select public.get_action_item($1)", [id(5)])).toMatchObject({ priority: "high", version: 3 });
    expect((await scalar<{ actions: Item[] }>("select public.get_workspace_core($1)", [user])).actions).toContainEqual(expect.objectContaining({ id: id(5), priority: "high" }));

    await database.query("update public.actions set status='blocked',blocker='Czekam',review_on=$1 where id in ($2,$3)", [today, id(1), id(5)]);
    const waiting = await scalar<Page>("select public.get_waiting_actions_page($1,'waiting',null,null,$2,1)", [workspace, today]);
    expect(waiting.items[0]).toMatchObject({ id: id(5), priority: "high", blocker: "Czekam" });
    expect((await scalar<Page>("select public.get_waiting_actions_page($1,'waiting',null,null,$2,1,$3,$4)", [workspace, today, waiting.nextCursor!.sortValue, waiting.nextCursor!.id])).items[0]?.id).toBe(id(1));
    const version = await scalar<number>("select version from public.actions where id=$1", [id(5)]);
    expect(await update(5, version, { priority: "normal", detail: "Zaktualizowany opis" })).toMatchObject({
      priority: "normal", detail: "Zaktualizowany opis", status: "blocked", blocker: "Czekam", pinned_to_today: false
    });
    expect((await scalar<Page>("select public.get_waiting_actions_page($1,'waiting',null,null,$2,1)", [workspace, today])).items[0]?.id).toBe(id(1));

    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [otherUser]);
    expect(await scalar("select public.get_high_priority_actions_page($1)", [workspace])).toMatchObject({ items: [] });
    await expect(update(5, version + 1, { priority: "high" })).rejects.toThrow("action_not_found");
    expect(await scalar("select public.get_action_item($1)", [id(5)])).toBeNull();
    expect((await first()).items).toEqual([]);
    expect(await scalar("select public.get_workspace_core($1)", [user])).toBeNull();
  });

  it("kończy stronicowanie otwartych, dzisiejszych i oczekujących Działań z kursorem sprzed migracji", async () => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const [first, second, high, pinned, future] = Array.from({ length: 5 }, () => crypto.randomUUID()).sort();
    const today = "2026-12-06";
    for (const [id, date] of [[first, today], [second, today], [high, today], [pinned, null], [future, "2026-12-07"]]) {
      await database.query("select public.create_action_item($1,$2,null,null,'Krok','',$3,$4,$2)", [workspace, id, date, id === pinned]);
    }
    await database.query("update public.actions set status='blocked',blocker='Czekam',review_on=$1 where id in ($2,$3,$4)", [today, first, second, high]);
    await database.query("update public.actions set priority='high' where id=$1", [high]);

    type Cursor = { sortValue: string; id: string };
    const reads = [
      { sql: "select public.get_actions_page($1,'open',null,null,$2,1,$3,$4)", remaining: [second, high, future, pinned] },
      { sql: "select public.get_actions_filtered_page($1,'open','today',null,null,$2,1,$3,$4)", remaining: [second, high, pinned] },
      { sql: "select public.get_waiting_actions_page($1,'waiting',null,null,$2,1,$3,$4)", remaining: [second, high] }
    ];
    for (const { sql, remaining } of reads) {
      let cursor: Cursor | null = { sortValue: today, id: first };
      for (const id of remaining) {
        expect(cursor).not.toBeNull();
        const page: { items: { id: string }[]; nextCursor: Cursor | null } = await scalar(sql, [workspace, today, cursor?.sortValue, cursor?.id]);
        expect(page.items.map((item) => item.id)).toEqual([id]);
        cursor = page.nextCursor;
      }
      expect(cursor).toBeNull();
    }
  });

  it("kategoria zachowuje ID i przyjmuje kolejne Działania bez rezultatu ani cyklu ukończenia", async () => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const group = crypto.randomUUID();
    const save = () => database.query("select public.create_action_group($1,$2,null,'UI/UX','','custom',null,null,null,'[]'::jsonb,$2,'[]'::jsonb,'category')", [workspace, group]);
    await save(); await save();
    expect(await scalar("select group_type from public.goals where id=$1", [group])).toBe("category");
    expect(await scalar("select outcome from public.goals where id=$1", [group])).toBe("");
    expect(await scalar("select count(*)::int from public.goals where id=$1", [group])).toBe(1);
    for (let index = 0; index < 2; index++) {
      const action = crypto.randomUUID();
      await database.query("select public.create_action_item($1,$2,$3,null,'Poprawka','',null,false,$2)", [workspace, action, group]);
      await database.query("update public.actions set status='completed',completed_at=now() where id=$1", [action]);
    }
    expect(await scalar("select status from public.goals where id=$1", [group])).toBe("active");
    await database.query("select public.create_action_item($1,$2,$3,null,'Kolejna poprawka','',null,false,$2)", [workspace, crypto.randomUUID(), group]);
    expect(await scalar("select count(*)::int from public.actions where goal_id=$1", [group])).toBe(3);
    await expect(database.query("update public.goals set status='achieved' where id=$1", [group])).rejects.toThrow();
    await expect(database.query("insert into public.goal_criteria(workspace_id,goal_id,title) values ($1,$2,'Nie dotyczy kategorii')", [workspace, group])).rejects.toThrow("category_has_no_success_criteria");
    const core = await scalar<{ goals: { id: string; groupType: string }[] }>("select public.get_workspace_core($1)", [user]);
    expect(core.goals.find((item) => item.id === group)?.groupType).toBe("category");
    const context = await scalar<{ goals: { id: string; groupType: string; signals: { kind: string }[] }[] }>("select public.get_ai_goal_review_context($1,28)", [workspace]);
    const category = context.goals.find((item) => item.id === group)!;
    expect(category.groupType).toBe("category");
    expect(category.signals.map((item) => item.kind)).not.toEqual(expect.arrayContaining(["missing_next_action", "missing_criteria"]));
    await expect(database.query("select public.create_action_group($1,$2,null,'Different','','custom',null,null,null,'[]'::jsonb,$2,'[]'::jsonb,'task')", [workspace, group])).rejects.toThrow("group_idempotency_conflict");
  });

  it("domyślny typ starego rekordu to zadanie, a konwersja nie usuwa kryteriów ani historii", async () => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const group = crypto.randomUUID(), criterion = crypto.randomUUID();
    await database.query("insert into public.goals(id,workspace_id,title,outcome) values ($1,$2,'Istniejący rezultat','Zachowany opis')", [group, workspace]);
    await database.query("insert into public.goal_criteria(id,workspace_id,goal_id,title) values ($1,$2,$3,'Zachowane kryterium')", [criterion, workspace, group]);
    expect(await scalar("select group_type from public.goals where id=$1", [group])).toBe("task");
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await expect(database.query("select public.update_goal_details_checked($1,1,'{\"groupType\":\"category\",\"criteria\":[]}'::jsonb,$2)", [group, crypto.randomUUID()])).rejects.toThrow("group_conversion_has_outcome_history");
    expect(await scalar("select count(*)::int from public.goal_criteria where id=$1", [criterion])).toBe(1);
    expect(await scalar("select outcome from public.goals where id=$1", [group])).toBe("Zachowany opis");
    expect(await scalar("select group_type from public.goals where id=$1", [group])).toBe("task");
    const convertible = crypto.randomUUID(), action = crypto.randomUUID();
    await database.query("select public.create_action_group($1,$2,$3,'Wydajność','Opis','custom',null,'Pomiar','', '[]'::jsonb,$2,'[]'::jsonb,'task')", [workspace, convertible, action]);
    await database.query("select public.update_goal_details_checked($1,1,'{\"groupType\":\"category\"}'::jsonb,$2)", [convertible, crypto.randomUUID()]);
    expect(await scalar("select goal_id::text from public.actions where id=$1", [action])).toBe(convertible);
    expect(await scalar("select group_type from public.goals where id=$1", [convertible])).toBe("category");
  });

  it("grupy i ich Działania pozostają odizolowane między Workspace'ami", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1),($2)", [user, other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const foreign = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [other]);
    const group = crypto.randomUUID();
    await database.query("insert into public.goals(id,workspace_id,title,group_type) values ($1,$2,'UI/UX','category')", [group, foreign]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await expect(database.query("select public.create_action_item($1,$2,$3,null,'Cross workspace','',null,false,$2)", [workspace, crypto.randomUUID(), group])).rejects.toThrow();
    await expect(database.query("select public.create_action_group($1,$2,null,'Foreign','','custom',null,null,null,'[]'::jsonb,$2,'[]'::jsonb,'category')", [foreign, crypto.randomUUID()])).rejects.toThrow("workspace_access_denied");
    expect(await scalar("select count(*)::int from public.goals where id=$1", [group])).toBe(0);
  });

  it("Działanie → Notatka → Działanie zachowuje odrębne audyty i bezpieczne retry", async () => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const action = { ...emptyDraft, title: "Wspólna treść", knowledgeIdempotencyKey: crypto.randomUUID() };
    const note = forkCreationDraft({ ...action, mode: "library", title: "", detail: action.title });
    const noteKey = note.knowledgeIdempotencyKey, actionKey = action.knowledgeIdempotencyKey;
    await database.query("select public.create_knowledge_with_relations($1,$2,'note','Notatka',$3,null,null,null,'[]'::jsonb,$2)", [workspace, noteKey, note.detail]);
    const saveAction = () => scalar<string>("select (public.create_action_item($1,$2,null,null,$3,'',null,false,$2)).id::text", [workspace, actionKey, action.title]);
    expect(await saveAction()).toBe(actionKey);
    expect(await saveAction()).toBe(actionKey);
    expect(await scalar<number>("select count(*)::int from public.actions where id=$1", [actionKey])).toBe(1);
    const audit = await database.query("select command_name,correlation_id::text,entity_ids[1]::text as entity_id from public.activity_events where workspace_id=$1 and correlation_id in ($2,$3) order by command_name", [workspace, actionKey, noteKey]);
    expect(audit.rows).toEqual([
      { command_name: "create_action_item", correlation_id: actionKey, entity_id: actionKey },
      { command_name: "create_knowledge_with_relations", correlation_id: noteKey, entity_id: noteKey }
    ]);
  });

  it("triage saves Goal kind, template, criteria and first action atomically within the workspace", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1),($2)", [user, other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const foreignWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [other]);
    const template = crypto.randomUUID(), foreignTemplate = crypto.randomUUID();
    await database.query("insert into public.goal_templates(id,workspace_id,name,kind,outcome_prompt) values ($1,$2,'Template','learning','Outcome'),($3,$4,'Foreign','custom','Outcome')", [template, workspace, foreignTemplate, foreignWorkspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const inbox = await scalar<string>("select (public.capture_item($1,'Original capture','text',$2)).id", [workspace, crypto.randomUUID()]);
    const goal = crypto.randomUUID(), action = crypto.randomUUID(), criterion = crypto.randomUUID(), key = crypto.randomUUID();
    const input = { kind: "goal", goalId: goal, actionId: action, title: "Outcome", outcome: "Verified", goalKind: "learning", templateId: template, firstActionTitle: "First step", criteria: [{ id: criterion, title: "Demonstrate", completed: false }] };
    await database.query("select public.triage_inbox_intent($1,$2,$3::jsonb,$4)", [workspace, inbox, JSON.stringify(input), key]);
    expect(await scalar("select kind from public.goals where id=$1", [goal])).toBe("learning");
    expect(await scalar("select template_id::text from public.goals where id=$1", [goal])).toBe(template);
    expect(await scalar("select title from public.goal_criteria where id=$1", [criterion])).toBe("Demonstrate");
    expect(await scalar("select title from public.actions where id=$1", [action])).toBe("First step");
    await database.query("select public.triage_inbox_intent($1,$2,$3::jsonb,$4)", [workspace, inbox, JSON.stringify(input), key]);
    expect(await scalar("select count(*)::int from public.goal_criteria where goal_id=$1", [goal])).toBe(1);
    const secondInbox = await scalar<string>("select (public.capture_item($1,'Second capture','text',$2)).id", [workspace, crypto.randomUUID()]);
    const invalidGoal = crypto.randomUUID();
    await expect(database.query("select public.triage_inbox_intent($1,$2,$3::jsonb,$4)", [workspace, secondInbox, JSON.stringify({ ...input, goalId: invalidGoal, actionId: crypto.randomUUID(), templateId: foreignTemplate, criteria: [] }), crypto.randomUUID()])).rejects.toThrow();
    expect(await scalar("select status from public.inbox_items where id=$1", [secondInbox])).toBe("unprocessed");
    expect(await scalar("select count(*)::int from public.goals where id=$1", [invalidGoal])).toBe(0);
  });

  it.each([true, false])("triage keeps note references separate from the source (book %s)", async (isBook) => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const project = crypto.randomUUID(), goal = crypto.randomUUID(), book = crypto.randomUUID();
    await database.query("insert into public.areas(id,workspace_id,name) values ($1,$2,'Project')", [project, workspace]);
    await database.query("insert into public.goals(id,workspace_id,title,outcome,area_id) values ($1,$2,'Goal','Outcome',$3)", [goal, workspace, project]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'resource','Book')", [book, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail,resource_format,reading_status) values ($1,$2,'',$3,$4)", [book, workspace, isBook ? 'book' : null, isBook ? 'to_read' : null]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const inbox = await scalar<string>("select (public.capture_item($1,'Body only','text',$2)).id", [workspace, crypto.randomUUID()]);
    const note = crypto.randomUUID();
    await database.query("select public.triage_inbox_intent($1,$2,$3::jsonb,$4)", [workspace, inbox, JSON.stringify({ kind: "knowledge", knowledgeId: note, knowledgeKind: "note", title: "Body only", detail: "Body only", goalId: goal, projectId: project, sourceBookId: book, linkId: crypto.randomUUID(), projectLinkId: crypto.randomUUID(), sourceLinkId: crypto.randomUUID() }), crypto.randomUUID()]);
    const links = await database.query("select meaning, goal_id::text, area_id::text, target_knowledge_entity_id::text from public.knowledge_links where knowledge_entity_id=$1", [note]);
    expect(links.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ meaning: "reference", goal_id: goal }),
      expect.objectContaining({ meaning: "reference", area_id: project }),
      expect.objectContaining({ meaning: "source", target_knowledge_entity_id: book })
    ]));
    expect(links.rows).toHaveLength(3);
  });

  it("filters Inbox before pagination, retrieves an older capture and only undoes unchanged captures", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1),($2)", [user,other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    const foreignWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [other]);
    const old = crypto.randomUUID();
    await database.query("insert into public.inbox_items(id,workspace_id,kind,raw_content,status,created_at,idempotency_key,created_by) values ($1,$2,'text','Older','snoozed',now()-interval '2 days',gen_random_uuid(),$3)", [old,workspace,user]);
    await database.query("insert into public.inbox_items(workspace_id,kind,raw_content,idempotency_key,created_by) select $1,'text','New '||i,gen_random_uuid(),$2 from generate_series(1,55) i", [workspace,user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    const page = await scalar<{items:{id:string}[];totalCount:number}>("select public.get_inbox_filtered_page($1,'snoozed',5)",[workspace]);
    expect(page.items.map(item=>item.id)).toEqual([old]); expect(page.totalCount).toBe(1);
    expect((await scalar<{items:unknown[]}>("select public.get_inbox_filtered_page($1)",[foreignWorkspace])).items).toEqual([]);
    const command = crypto.randomUUID();
    const capture = await scalar<string>("select (public.capture_item($1,'One thought','text',$2)).id",[workspace,command]);
    expect(await scalar("select (public.capture_item($1,'One thought','text',$2)).id",[workspace,command])).toBe(capture);
    await expect(database.query("select public.capture_item($1,'Changed in another tab','text',$2)",[workspace,command])).rejects.toThrow("capture_payload_conflict");
    const whitespaceKey = crypto.randomUUID();
    expect(await scalar("select (public.capture_item($1,$2,'text',$3)).raw_content",[workspace,"  Full text\nwith whitespace  ",whitespaceKey])).toBe("  Full text\nwith whitespace  ");
    await database.query("select public.undo_capture($1)",[capture]);
    expect(await scalar("select status from public.inbox_items where id=$1",[capture])).toBe("discarded");
    await expect(database.query("select public.undo_capture($1)",[old])).rejects.toThrow("capture_changed_or_unavailable");
  });

  it("isolates shortcut captures, rejects conflicting retries and revokes access",async () => {
    const user = crypto.randomUUID(), key = "a".repeat(64), request = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const capture = (text:string) => scalar("select public.shortcut_capture($1,$2,$3)", [key,text,request]);
    await database.query("select public.configure_shortcut($1,$2)",[workspace,key]);
    await expect(capture("Hello")).rejects.toThrow(/permission denied/);
    await database.exec("set role service_role");
    await database.exec("reset request.jwt.claim.sub");
    expect(await scalar("select nullif(current_setting('request.jwt.claim.sub'), '')")).toBeNull();
    expect(await capture("Hello")).toBe(true);
    expect(await capture("Hello")).toBe(true);
    expect(await capture("Other")).toBe(false);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    expect(await scalar(`select count(*)::int from public.activity_events e join public.inbox_items i
      on e.workspace_id=i.workspace_id and e.summary_diff->>'inboxItemId'=i.id::text
      where e.workspace_id=$1 and e.actor_user_id=$2 and e.correlation_id=$3 and e.command_name='capture_item'`,
      [workspace,user,request])).toBe(1);
    expect(await scalar("select count(*)::int from public.inbox_items where workspace_id=$1 and capture_source='iOS'",[workspace])).toBe(1);
    await database.query("select public.configure_shortcut($1,null)",[workspace]);
    await database.exec("set role service_role");
    expect(await capture("Hello")).toBe(false);
  });

  it("keeps the original action after restoring, detaching and reusing a capture", async () => {
    const user = crypto.randomUUID(), action = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const source = await scalar<string>("select (public.capture_item($1,'Milk','text',gen_random_uuid())).id",[workspace]);
    const status = (value:string) => database.query("select public.set_inbox_item_status($1,$2,null,gen_random_uuid())",[source,value]);
    await status("someday");
    await status("unprocessed");
    const complete = (id:string) => scalar("select public.triage_inbox_intent($1,$2,$3,$4)",[workspace,source,{kind:"action",title:"Milk",complete:true,actionId:id},id]);
    expect(await complete(action)).toBe(action);
    expect(await complete(action)).toBe(action);
    await status("unprocessed");
    await database.query("select public.change_inbox_action($1,$2,true)",[source,action]);
    const next = crypto.randomUUID();
    expect(await complete(next)).toBe(next);
    expect(await scalar("select resolved_to_ids from public.inbox_items where id=$1",[source])).toEqual([next]);
    expect(await scalar("select status from public.actions where id=$1",[action])).toBe("completed");
    await status("unprocessed");
    const merge = (version:number) => database.query("select public.merge_inbox_action($1,$2,$3,'Nowy opis')",[source,action,version]);
    await expect(merge(0)).rejects.toThrow("action_version_conflict");
    expect(await scalar("select status from public.inbox_items where id=$1",[source])).toBe("unprocessed");
    await merge(await scalar<number>("select version from public.actions where id=$1",[action]));
    expect(await scalar("select detail from public.actions where id=$1",[action])).toBe("Nowy opis");
    expect(await scalar("select resolved_to_ids from public.inbox_items where id=$1",[source])).toEqual([next,action]);
  });

  it("saves a URL with a description from a restored quick capture without losing text or duplicating retries", async () => {
    const user = crypto.randomUUID(), command = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    const content = "https://runrepeat.com/\nStrona z ocenami butów";
    // The old client sent this as a link. That rejection must leave the key reusable.
    await expect(database.query("select public.capture_item($1,$2,'link',$3)", [workspace, content, command])).rejects.toThrow("invalid_capture_url");
    const normalized = normalizeCapture(content);
    const save = () => scalar<{ id: string; kind: string; raw_content: string }>("select to_jsonb(public.capture_item($1,$2,$3::public.capture_kind,$4))", [workspace, normalized.content, normalized.kind, command]);
    const saved = await save();
    expect(saved).toMatchObject({ kind: "text", raw_content: content });
    expect((await save()).id).toBe(saved.id);
    expect(await scalar("select count(*)::int from public.inbox_items where workspace_id=$1 and idempotency_key=$2", [workspace, command])).toBe(1);
  });

  it("isolates reminder settings, rejects invalid timezones and claims once per local day", async () => {
    const user = crypto.randomUUID(), other = crypto.randomUUID(), device = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1),($2)",[user,other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    const subscription = JSON.stringify({ endpoint:"https://web.push.apple.com/test",keys:{auth:"auth",p256dh:"key"} });
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    await database.query("insert into public.return_reminders(workspace_id,device_id,enabled,weekdays,local_time,timezone,destination,subscription) values ($1,$2,true,array[0,1,2,3,4,5,6],date_trunc('minute',now() at time zone 'UTC')::time,'UTC','/capture',$3::jsonb)",[workspace,device,subscription]);
    await expect(database.query("update public.return_reminders set timezone='Invalid/Zone' where workspace_id=$1",[workspace])).rejects.toThrow("invalid_reminder_timezone");
    await expect(database.query("select public.claim_return_reminders()")).rejects.toThrow();
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    expect(await scalar("select count(*)::int from public.return_reminders where workspace_id=$1",[workspace])).toBe(0);
    await database.exec("reset role; set role service_role");
    expect((await database.query("select public.claim_return_reminders()")).rows).toHaveLength(1);
    expect((await database.query("select public.claim_return_reminders()")).rows).toHaveLength(0);
    await database.query("update public.return_reminder_deliveries set lease_until=now()-interval '1 minute',status='sent' where workspace_id=$1",[workspace]);
    expect((await database.query("select public.claim_return_reminders()")).rows).toHaveLength(0);
    await database.exec("reset role; set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    await database.query("select public.detach_reminder_device($1)",[device]);
    expect(await scalar("select enabled from public.return_reminders where workspace_id=$1",[workspace])).toBe(false);
  });

  it("moves beyond an already claimed batch of 100 reminders", async () => {
    const users = Array.from({length:101},()=>crypto.randomUUID());
    await database.query("insert into auth.users(id) select unnest($1::uuid[])",[users]);
    await database.query("insert into public.return_reminders(workspace_id,user_id,device_id,enabled,weekdays,local_time,timezone,destination,subscription) select workspace_id,user_id,gen_random_uuid(),true,array[0,1,2,3,4,5,6],date_trunc('minute',now() at time zone 'UTC')::time,'UTC','/capture',$2::jsonb from public.workspace_members where user_id=any($1::uuid[])",[users,JSON.stringify({endpoint:"https://web.push.apple.com/test",keys:{auth:"auth",p256dh:"key"}})]);
    await database.exec("set role service_role");
    expect((await database.query("select public.claim_return_reminders()")).rows).toHaveLength(100);
    expect((await database.query("select public.claim_return_reminders()")).rows).toHaveLength(1);
    await database.query("update public.return_reminders set enabled=false where user_id=any($1::uuid[])",[users]);
  }, 30_000);

  it("combines action status and date while respecting an explicit independent pin", async () => {
    const user = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)",[user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    await database.query("insert into public.actions(workspace_id,title,status,scheduled_for,pinned_to_today,blocker) values ($1,'Future pinned','ready','2099-01-01',true,null),($1,'Waiting overdue','blocked','2000-01-01',false,'Waiting'),($1,'Ready overdue','ready','2000-01-01',false,null)",[workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    const page = await scalar<{items:{title:string}[]}>("select public.get_actions_filtered_page($1,'blocked','overdue')",[workspace]);
    expect(page.items.map(item=>item.title)).toEqual(['Waiting overdue']);
    const today = await scalar<{items:{title:string}[]}>("select public.get_actions_page($1,'today')",[workspace]);
    expect(today.items.map(item=>item.title)).toEqual(['Future pinned']);
  });

  it("finds URL duplicates beyond loaded pages and atomically resolves existing Knowledge without leaking another workspace", async () => {
    const user = "ac040000-0000-0000-0000-000000000001", other = "ac040000-0000-0000-0000-000000000002";
    await database.query("insert into auth.users(id) values ($1),($2)", [user,other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    const foreignWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[other]);
    const book = "ac040000-0000-0000-0000-000000000010", project = "ac040000-0000-0000-0000-000000000011", inbox = "ac040000-0000-0000-0000-000000000012";
    await database.query("insert into public.areas(id,workspace_id,name) values ($1,$2,'Project')",[project,workspace]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'resource','Existing')",[book,workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,source_url) values ($1,$2,'HTTPS://EXAMPLE.COM:443?x=1#A')",[book,workspace]);
    await database.query("insert into public.inbox_items(id,workspace_id,kind,raw_content,idempotency_key,created_by) values ($1,$2,'link','https://example.com/?x=1#A',$1,$3)",[inbox,workspace,user]);
    await database.query("insert into public.entities(workspace_id,type,title) values ($1,'resource','Foreign')",[foreignWorkspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    const suggestions = await scalar<{id:string}[]>("select public.get_knowledge_suggestions($1,'https://example.com/?x=1#A',null)",[workspace]);
    expect(suggestions.map((item)=>item.id)).toEqual([book]);
    expect(await scalar("select public.get_knowledge_suggestions($1,'https://example.com/?x=2#A',null)",[workspace])).toEqual([]);
    const source = "ac040000-0000-0000-0000-000000000020";
    const longUrl = `https://example.com/${Array.from({ length: 200 }, () => crypto.randomUUID()).join("")}`;
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'resource','Long source')",[source,workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,source_url) values ($1,$2,$3)",[source,workspace,longUrl]);
    expect((await scalar<{id:string}[]>("select public.get_knowledge_suggestions($1,$2,null)",[workspace,longUrl])).map(item=>item.id)).toEqual([source]);
    const note = "ac040000-0000-0000-0000-000000000021";
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'note','Related note')",[note,workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$2,'')",[note,workspace]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,area_id,meaning) values ($1,$2,$3,'reference')",[workspace,note,project]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,target_knowledge_entity_id,meaning) values ($1,$2,$3,'source')",[workspace,note,source]);
    for (let retry=0;retry<2;retry++) await database.query("select public.triage_existing_knowledge($1,$2,null,$3)",[inbox,book,project]);
    await database.query("update public.entities set title='Related source' where id=$1",[book]);
    const related = () => scalar<{id:string}[]>("select public.get_related_knowledge($1,$2)",[workspace,note]);
    expect((await related()).map(row=>row.id)).toEqual([book]);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    expect(await related()).toEqual([]);
    const actionSource = () => scalar("select public.get_action_source($1,$2,$3)", [workspace,note,project]);
    expect(await actionSource()).toBeNull();
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    expect(await actionSource()).toMatchObject({ id: note, project: "Project" });
    expect(await scalar("select count(*)::int from public.knowledge_links where knowledge_entity_id=$1",[book])).toBe(1);
    expect((await database.query("select raw_content,status,resolved_to_ids from public.inbox_items where id=$1",[inbox])).rows[0]).toMatchObject({raw_content:"https://example.com/?x=1#A",status:"resolved",resolved_to_ids:[book]});
    expect((await scalar<{id:string}[]>("select public.get_knowledge_suggestions($1,null,$2,$3::uuid[])",[workspace,project,[book]])).map(item=>item.id)).toEqual([source]);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    expect(await scalar("select public.get_knowledge_suggestions($1,'https://example.com/?x=1#A',null)",[workspace])).toEqual([]);
    await expect(database.query("select public.triage_existing_knowledge($1,$2,null,$3)",[inbox,book,project])).rejects.toThrow(/not_available/);
  });

  it("enforces saved view limits, versions and ownership even for two members of the same workspace",async()=>{
    const user="ac041000-0000-0000-0000-000000000001",other="ac041000-0000-0000-0000-000000000002";
    await database.query("insert into auth.users(id) values ($1),($2)",[user,other]);
    const workspace=await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    await database.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner')",[workspace,other]);
    await database.exec("set role authenticated");await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    const ids = Array.from({length:6},(_,i)=>`ac041000-0000-0000-0000-${String(i+10).padStart(12,'0')}`);
    for(let i=0;i<5;i++)await database.query("select public.save_action_view($1,$2,'Today','{\"view\":\"today\"}'::jsonb,$3,0)",[workspace,ids[i],i]);
    await expect(database.query("select public.save_action_view($1,$2,'Sixth','{\"view\":\"open\"}'::jsonb,0,0)",[workspace,ids[5]])).rejects.toThrow(/limit/);
    await database.query("select public.save_action_view($1,$2,'Renamed','{\"priority\":\"high\",\"view\":\"today\"}'::jsonb,0,1)",[workspace,ids[0]]);
    await expect(database.query("select public.delete_action_view($1,1)",[ids[0]])).rejects.toThrow(/conflict/);
    expect(await scalar("select count(*)::int from public.saved_action_views where workspace_id=$1",[workspace])).toBe(5);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    expect(await scalar("select count(*)::int from public.saved_action_views where workspace_id=$1",[workspace])).toBe(0);
    await expect(database.query("select public.delete_action_view($1,2)",[ids[0]])).rejects.toThrow(/conflict/);
    await database.query("select public.save_action_view($1,$2,'Own','{\"view\":\"today\"}'::jsonb,0,0)",[workspace,ids[5]]);
    expect(await scalar("select count(*)::int from public.saved_action_views where workspace_id=$1",[workspace])).toBe(1);
  });

  it("persists shared reading position with checked versions, validates pages and filters revisit dates before pagination",async()=>{
    const user="ac042000-0000-0000-0000-000000000001";await database.query("insert into auth.users(id) values ($1)",[user]);
    const workspace=await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    const book="ac042000-0000-0000-0000-000000000010";
    await database.exec("set role authenticated");await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    await database.query("select public.create_knowledge_with_relations($1,$2,'resource','Book','',null,null,null,'[]'::jsonb,$2,'book',null,'reading')",[workspace,book]);
    await database.query("select public.update_knowledge_item_checked($1,1,$2::jsonb,null,gen_random_uuid())",[book,JSON.stringify({currentPage:0,totalPages:100,revisitOn:"2026-10-04",readingLocation:"Chapter 1"})]);
    expect(await scalar("select public.get_knowledge_item($1)",[book])).toMatchObject({currentPage:0,totalPages:100,readingStatus:"reading",revisitOn:"2026-10-04",version:2});
    await expect(database.query("select public.update_knowledge_item_checked($1,1,'{}'::jsonb,null,gen_random_uuid())",[book])).rejects.toThrow(/conflict/);
    await expect(database.query("select public.update_knowledge_item_checked($1,2,'{\"currentPage\":101}'::jsonb,null,gen_random_uuid())",[book])).rejects.toThrow();
    await expect(database.query("select public.update_knowledge_item_checked($1,2,'{\"currentPage\":1.5}'::jsonb,null,gen_random_uuid())",[book])).rejects.toThrow();
    const page=await scalar<{items:{id:string;currentPage:number}[];totalCount:number}>("select public.get_knowledge_page($1,1,null,null,null,null,null,null,null,null,'active','2026-10-04'::date)",[workspace]);
    expect(page.items).toHaveLength(1);expect(page.items[0]).toMatchObject({id:book,currentPage:0});expect(page.totalCount).toBe(1);
    await database.query("select public.update_knowledge_item_checked($1,2,'{\"revisitOn\":\"2026-10-05\"}'::jsonb,null,gen_random_uuid())",[book]);
    expect((await scalar<{totalCount:number}>("select public.get_knowledge_page($1,1,null,null,null,null,null,null,null,null,'active','2026-10-04'::date)",[workspace])).totalCount).toBe(0);
    await database.query("select public.update_knowledge_item_checked($1,3,'{\"revisitOn\":null,\"currentPage\":null}'::jsonb,null,gen_random_uuid())",[book]);
    expect(await scalar("select public.get_knowledge_item($1)",[book])).toMatchObject({currentPage:null,revisitOn:null,version:4});
  });

  it("atomically removes blocking Knowledge links and updates the item", async () => {
    const user = crypto.randomUUID();
    const note = crypto.randomUUID();
    const source = crypto.randomUUID();
    const sourceLink = crypto.randomUUID();
    const otherLink = crypto.randomUUID();
    const command = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$3,'note','Notatka'),($2,$3,'resource','Źródło')", [note, source, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$3,'Treść'),($2,$3,'Treść')", [note, source, workspace]);
    await database.query(`insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,target_knowledge_entity_id,meaning)
      values ($1,$5,$3,$4,'source'),($2,$5,$4,$3,'reference')`, [sourceLink, otherLink, note, source, workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);

    const update = "select public.update_knowledge_item_with_link_removals_checked($1,1,$2::jsonb,null,$3::uuid[],$4)";
    const links = () => scalar<string[]>("select array(select id from public.knowledge_links where id=any($1::uuid[]) order by id)", [[sourceLink, otherLink]]);
    await expect(database.query(update, [note, { kind: "resource", title: "" }, [sourceLink], command])).rejects.toThrow("knowledge_title_required");
    expect(await links()).toEqual([sourceLink, otherLink].sort());
    await expect(database.query(update, [note, { kind: "resource" }, [sourceLink, otherLink], command])).rejects.toThrow("knowledge_link_removal_conflict");
    expect(await links()).toEqual([sourceLink, otherLink].sort());
    expect(await scalar("select public.get_knowledge_item($1)", [note])).toMatchObject({ type: "note", version: 1 });

    await database.query(update, [note, { kind: "resource" }, [sourceLink], command]);
    await database.query(update, [note, { kind: "resource" }, [sourceLink], command]);
    expect(await links()).toEqual([otherLink]);
    expect(await scalar("select public.get_knowledge_item($1)", [note])).toMatchObject({ type: "resource", version: 2 });
  });

  it("checks a Knowledge preview against server filters beyond the first page", async () => {
    const user = crypto.randomUUID();
    const project = crypto.randomUUID();
    const action = crypto.randomUUID();
    const note = crypto.randomUUID();
    const source = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.query("insert into public.areas(id,workspace_id,name) values ($1,$2,'Projekt Powiązany')", [project, workspace]);
    await database.query("insert into public.actions(id,workspace_id,area_id,title,status,completed_at) values ($1,$2,$3,'Działanie','completed',now())", [action, workspace, project]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$3,'note','Notatka'),($2,$3,'resource','Źródło')", [note, source, workspace]);
    await database.query(`insert into public.knowledge_items(entity_id,workspace_id,detail,updated_at)
      values ($1,$3,'Treść','2026-03-01'),($2,$3,'Treść','2026-01-01')`, [note, source, workspace]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,action_id,meaning) values ($1,$2,$3,'reference')", [workspace, note, action]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,target_knowledge_entity_id,meaning) values ($1,$2,$3,'source')", [workspace, note, source]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);

    const first = await scalar<{ items: { id: string }[]; totalCount: number }>(
      "select public.get_knowledge_page(target_workspace_id => $1, page_size => 1, target_project_id => $2)", [workspace, project]
    );
    expect(first).toMatchObject({ items: [{ id: note }], totalCount: 2 });
    const match = (kind: string) => scalar<{ items: { id: string }[]; totalCount: number }>(
      `select public.get_knowledge_page(target_item_id => $1, target_workspace_id => $2,
        target_project_id => $3, target_search_text => 'projekt powiazany', target_knowledge_kind => $4)`,
      [source, workspace, project, kind]
    );
    expect(await match("resource")).toMatchObject({ items: [{ id: source }], totalCount: 1 });
    expect(await match("note")).toMatchObject({ items: [], totalCount: 0 });
  });

  it("loads fresh authorized AI context without visiting lists, bounds large notes and rejects foreign objects",async()=>{
    const user="ac043000-0000-0000-0000-000000000001",other="ac043000-0000-0000-0000-000000000002";
    await database.query("insert into auth.users(id) values ($1),($2)",[user,other]);
    const workspace=await scalar<string>("select workspace_id from public.workspace_members where user_id=$1",[user]);
    const project="ac043000-0000-0000-0000-000000000010",note="ac043000-0000-0000-0000-000000000011";
    await database.query("insert into public.areas(id,workspace_id,name,description) values ($1,$2,'Fresh project','Context')",[project,workspace]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'note','Large note')",[note,workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$2,repeat('ą',50000))",[note,workspace]);
    await database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,area_id,meaning) values ($1,$2,$3,'reference')",[workspace,note,project]);
    await database.exec("set role authenticated");await database.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    const data=await scalar<{areas:{name:string}[];knowledge:{detail:string}[];readLimited:boolean}>("select public.get_ai_context_data($1,'project',$2)",[workspace,project]);
    expect(data.areas[0].name).toBe("Fresh project");expect(data.knowledge[0].detail.length).toBeLessThanOrEqual(40000);expect(data.readLimited).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(data)).byteLength).toBeLessThan(256*1024);
    const excluded=await scalar<{knowledge:unknown[]}>("select public.get_ai_context_data($1,'project',$2,true,true,true,true,'{}'::uuid[],$3::text[])",[workspace,project,[`knowledge:${note}`]]);expect(excluded.knowledge).toEqual([]);
    await database.query("select set_config('request.jwt.claim.sub',$1,false)",[other]);
    await expect(database.query("select public.get_ai_context_data($1,'project',$2)",[workspace,project])).rejects.toThrow(/context_not_available/);
  });

  it("migrates hierarchy without deleting projects and supports multiple isolated categories", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    const child = "ca990000-0000-0000-0000-000000000011";
    expect(await scalar("select count(*)::int from public.areas where workspace_id = $1", [workspace])).toBe(2);
    expect(await scalar("select parent_project_id from public.areas where id = $1", [child])).toBeNull();
    expect(await scalar("select cardinality(category_ids) from public.areas where id = $1", [child])).toBe(1);
    expect(await scalar("select count(*)::int from public.project_categories where workspace_id = $1", [workspace])).toBe(5);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    const work = await scalar<string>("select id from public.project_categories where workspace_id = $1 and name = 'Praca'", [workspace]);
    const ai = await scalar<string>("select id from public.project_categories where workspace_id = $1 and name = 'AI'", [workspace]);
    await database.query("update public.areas set category_ids = $1::uuid[] where id = $2", [[work, ai], child]);
    await expect(database.query("update public.areas set category_ids = ARRAY['ca990000-0000-0000-0000-000000000099']::uuid[] where id = $1", [child])).rejects.toThrow(/niedostępna/);
    await database.exec("reset role");
    await database.exec("insert into auth.users(id) values ('ca990000-0000-0000-0000-000000000002')");
    const foreignWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = 'ca990000-0000-0000-0000-000000000002'");
    const foreignCategory = await scalar<string>("insert into public.project_categories(workspace_id,name,color) values ($1,'Obca','#60a5fa') returning id", [foreignWorkspace]);
    await database.exec("set role authenticated");
    await expect(database.query("update public.areas set category_ids = $1::uuid[] where id = $2", [[foreignCategory], child])).rejects.toThrow(/niedostępna/);
    expect(await scalar("select count(*)::int from public.project_categories where id = $1", [foreignCategory])).toBe(0);
    await expect(database.query("update public.project_categories set workspace_id = $1 where id = $2", [foreignWorkspace, work])).rejects.toThrow();
    const core = await scalar<{ projectCategories: unknown[]; areas: { id: string; categoryIds: string[] }[] }>("select public.get_workspace_core($1)", [user]);
    expect(core.projectCategories).toHaveLength(5);
    expect(core.areas.find((area) => area.id === child)?.categoryIds).toEqual([work, ai]);
    await database.query("delete from public.project_categories where id = $1", [ai]);
    expect(await scalar("select category_ids from public.areas where id = $1", [child])).toEqual([work]);
    expect(await scalar("select count(*)::int from public.areas where workspace_id = $1", [workspace])).toBe(2);
  });

  it("persists project hierarchy, prevents cycles and isolates workspaces", async () => {
    const user = "b2990000-0000-0000-0000-000000000001";
    const other = "b2990000-0000-0000-0000-000000000002";
    await database.query("insert into auth.users (id) values ($1), ($2)", [user, other]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    const otherWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [other]);
    const root = "b2990000-0000-0000-0000-000000000010";
    const child = "b2990000-0000-0000-0000-000000000011";
    const leaf = "b2990000-0000-0000-0000-000000000012";
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("insert into public.areas (id, workspace_id, name) values ($1, $2, 'Root')", [root, workspace]);
    await database.query("insert into public.areas (id, workspace_id, name, parent_project_id) values ($1, $2, 'Child', $3)", [child, workspace, root]);
    await database.query("insert into public.areas (id, workspace_id, name, parent_project_id) values ($1, $2, 'Leaf', $3)", [leaf, workspace, child]);
    await expect(database.query("update public.areas set parent_project_id = $1 where id = $2", [leaf, root])).rejects.toThrow(/podprojektu/);
    await expect(database.query("update public.areas set parent_project_id = id where id = $1", [root])).rejects.toThrow(/podprojektu/);
    const core = await scalar<{ areas: { id: string; parentProjectId: string }[] }>("select public.get_workspace_core($1)", [user]);
    expect(core.areas.find((area) => area.id === child)?.parentProjectId).toBe(root);
    await database.exec("reset role");
    await expect(database.query("insert into public.areas (workspace_id, name, parent_project_id) values ($1, 'Foreign', $2)", [otherWorkspace, root])).rejects.toThrow(/areas_parent_same_workspace/);
    await database.query("delete from public.areas where id = $1", [root]);
    expect(await scalar("select parent_project_id from public.areas where id = $1", [child])).toBeNull();
  });

  it("tworzy komplet tabel publicznych z włączonym RLS", async () => {
    const tableCount = await scalar<number>("select count(*)::int from pg_tables where schemaname = 'public'");
    const rlsCount = await scalar<number>("select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity");
    expect(tableCount).toBe(38);
    expect(rlsCount).toBe(38);
  });

  it("zachowuje dane książki i pozwala odłączyć nowe relacje według ID klienta", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.exec("set role authenticated");
    const book = "ca990000-0000-0000-0000-000000000080";
    await database.query("select public.create_knowledge_with_relations($1,$2,'resource','Book','',null,null,null,'[]'::jsonb,$2,'book','Autor','read')", [workspace, book]);
    await database.query(`select public.update_knowledge_item($1,'{"resourceFormat":null}'::jsonb,null,gen_random_uuid())`, [book]);
    await database.query(`select public.update_knowledge_item($1,'{"resourceFormat":"book"}'::jsonb,null,gen_random_uuid())`, [book]);
    expect((await database.query("select resource_author, reading_status from public.knowledge_items where entity_id=$1", [book])).rows[0]).toEqual({ resource_author: "Autor", reading_status: "read" });
    const action = "ca990000-0000-0000-0000-000000000081";
    const goal = "ca990000-0000-0000-0000-000000000082";
    const actionLink = "ca990000-0000-0000-0000-000000000083";
    const goalLink = "ca990000-0000-0000-0000-000000000084";
    const actionLinks = JSON.stringify([{ id: actionLink, knowledgeItemId: book }]);
    const goalLinks = JSON.stringify([{ id: goalLink, knowledgeItemId: book }]);
    for (let retry = 0; retry < 2; retry++) {
      await database.query("select public.create_action_item($1,$2,null,null,'Read','',null,false,$2,$3::jsonb)", [workspace, action, actionLinks]);
      await database.query("select public.create_goal_with_action_v2($1,$2,null,'Learn','Apply','custom',null,null,null,'[]'::jsonb,$2,$3::jsonb)", [workspace, goal, goalLinks]);
    }
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where id=any($1::uuid[])", [[actionLink, goalLink]])).toBe(2);
    await database.query("delete from public.knowledge_links where id=any($1::uuid[])", [[actionLink, goalLink]]);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where knowledge_entity_id=$1", [book])).toBe(0);
    const linkSql = "select public.link_open_action($1,$2,$3,gen_random_uuid(),'material')";
    const linked = await scalar<string>(linkSql, [workspace, book, action]);
    expect(await scalar<string>(linkSql, [workspace, book, action])).toBe(linked);
    await expect(database.query(linkSql, [crypto.randomUUID(), book, action])).rejects.toThrow("action_not_found");
    await database.exec("reset role");
    await database.query("update public.actions set archived_at=now() where id=$1", [action]);
    await database.exec("set role authenticated");
    await expect(database.query(linkSql, [workspace, book, action])).rejects.toThrow("action_not_found");
  });

  it("filtruje stronę Wiedzy po Projekcie, Celu i widoczności przed paginacją", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    const projectId = "ca990000-0000-0000-0000-000000000010";
    const goalId = "da990000-0000-0000-0000-000000000020";
    const actionId = "da990000-0000-0000-0000-000000000021";
    const projectNote = "da990000-0000-0000-0000-000000000040";
    const sourceBook = "da990000-0000-0000-0000-000000000041";
    const goalNote = "da990000-0000-0000-0000-000000000042";
    const actionNote = "da990000-0000-0000-0000-000000000043";
    const archivedNote = "da990000-0000-0000-0000-000000000044";
    await database.query("insert into public.goals(id,workspace_id,title,outcome,area_id) values ($1,$2,'Cel','Wynik',$3)", [goalId, workspace, projectId]);
    await database.query("insert into public.actions(id,workspace_id,goal_id,title) values ($1,$2,$3,'Działanie celu')", [actionId, workspace, goalId]);
    await database.query("insert into public.entities(id,workspace_id,type,title,archived_at) values ($1,$2,'note','Projektowa notatka',null),($3,$2,'resource','Książka',null),($4,$2,'note','Notatka celu',null),($5,$2,'note','Notatka działania',null),($6,$2,'note','Archiwum',now())", [projectNote, workspace, sourceBook, goalNote, actionNote, archivedNote]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail,resource_format,reading_status) values ($1,$2,'Treść',null,null),($3,$2,'', 'book','reading'),($4,$2,'Cel',null,null),($5,$2,'Działanie',null,null),($6,$2,'Archiwum',null,null)", [projectNote, workspace, sourceBook, goalNote, actionNote, archivedNote]);
    await database.query("insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,area_id,meaning) values ('da990000-0000-0000-0000-000000000030',$1,$2,$3,'reference')", [workspace, projectNote, projectId]);
    await database.query("insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,target_knowledge_entity_id,meaning) values ('da990000-0000-0000-0000-000000000031',$1,$2,$3,'source')", [workspace, projectNote, sourceBook]);
    await database.query("insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,goal_id,meaning) values ('da990000-0000-0000-0000-000000000032',$1,$2,$3,'reference')", [workspace, goalNote, goalId]);
    await database.query("insert into public.knowledge_links(id,workspace_id,knowledge_entity_id,action_id,meaning) values ('da990000-0000-0000-0000-000000000033',$1,$2,$3,'reference')", [workspace, actionNote, actionId]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const first = await scalar<{ items: { id: string }[]; nextCursor: { sortValue: string; id: string } | null; totalCount: number }>(
      "select public.get_knowledge_page($1,2,null,null,null,null,null,null,$2,null,'active')",
      [workspace, projectId]
    );
    const second = await scalar<{ items: { id: string }[]; nextCursor: unknown; totalCount: number }>(
      "select public.get_knowledge_page($1,2,$2,$3,null,null,null,null,$4,null,'active')",
      [workspace, first.nextCursor!.sortValue, first.nextCursor!.id, projectId]
    );
    const goalPage = await scalar<{ items: { id: string }[]; totalCount: number }>(
      "select public.get_knowledge_page($1,50,null,null,null,null,null,null,null,$2,'active')", [workspace, goalId]
    );
    const archivePage = await scalar<{ items: { id: string }[]; totalCount: number }>(
      "select public.get_knowledge_page($1,50,null,null,null,null,null,null,null,null,'archived')", [workspace]
    );
    const projectSearch = await scalar<{ items: { id: string }[]; totalCount: number }>(
      "select public.get_knowledge_page($1, target_search_text => 'DUŻY PROJEKT')", [workspace]
    );

    expect(first.totalCount).toBe(4);
    expect(first.nextCursor).not.toBeNull();
    expect([...first.items, ...second.items].map((item) => item.id).sort()).toEqual([projectNote, sourceBook, goalNote, actionNote].sort());
    expect(goalPage.items.map((item) => item.id).sort()).toEqual([goalNote, actionNote].sort());
    expect(goalPage.totalCount).toBe(2);
    expect(archivePage.items.map((item) => item.id)).toEqual([archivedNote]);
    expect(archivePage.totalCount).toBe(1);
    expect(projectSearch.items.map((item) => item.id).sort()).toEqual([projectNote, sourceBook, goalNote, actionNote].sort());
  });

  it("w wyszukiwaniu pokazuje Wiedzę bez powtarzania jej dopasowanego źródła ze Skrzynki", async () => {
    const user = crypto.randomUUID();
    const outsider = crypto.randomUUID();
    const [book, sameTitle, renamed, source, linked, onlySource, unprocessed] = Array.from({ length: 7 }, () => crypto.randomUUID());
    const title = "Władza i postęp";
    await database.query("insert into auth.users(id) values ($1), ($2)", [user, outsider]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    await database.query(`
      insert into public.inbox_items(id, workspace_id, raw_content, status, idempotency_key, created_by, resolved_to_ids)
      values ($1, $5, $6, 'resolved', $1, $7, '{}'), ($2, $5, $6, 'resolved', $2, $7, array[$8::uuid]),
        ($3, $5, $6, 'resolved', $3, $7, '{}'), ($4, $5, $6, 'unprocessed', $4, $7, '{}')`,
    [source, linked, onlySource, unprocessed, workspace, title, user, book]);
    await database.query("insert into public.entities(id, workspace_id, type, title) values ($1, $4, 'resource', $5), ($2, $4, 'note', $5), ($3, $4, 'resource', 'Nowa nazwa')", [book, sameTitle, renamed, workspace, title]);
    await database.query("insert into public.knowledge_items(entity_id, workspace_id, source_inbox_item_id) values ($1, $4, $5), ($2, $4, null), ($3, $4, $6)", [book, sameTitle, renamed, workspace, source, onlySource]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const search = () => scalar<{ id: string; type: string }[]>("select public.search_workspace('wła', 4)");
    const results = await search();
    expect(results.map(({ id }) => id).sort()).toEqual([book, sameTitle, onlySource, unprocessed].sort());
    expect(results.find(({ id }) => id === book)).toMatchObject({ type: "knowledge", route: `/knowledge/${book}` });
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
    expect(await search()).toEqual([]);
  });

  it("zachowuje przed limitem wyszukiwania wynik Wiedzy, który zastąpił wpis ze Skrzynki", async () => {
    const user = crypto.randomUUID();
    const [source, note, otherNote] = Array.from({ length: 3 }, () => crypto.randomUUID());
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id=$1", [user]);
    await database.query(`
      insert into public.inbox_items(id, workspace_id, raw_content, status, idempotency_key, created_by, resolved_to_ids)
      values ($1,$2,'AAA OAuth','resolved',$1,$3,array[$4::uuid,$5::uuid])`, [source, workspace, user, note, otherNote]);
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$3,'note','ZZZ'),($2,$3,'note','ZZZZ')", [note, otherNote, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$3,'OAuth'),($2,$3,'OAuth')", [note, otherNote, workspace]);
    await database.query(`
      with notes as (
        insert into public.entities(workspace_id,type,title)
        select $1,'note','BBB OAuth ' || index from generate_series(1,20) as index returning id, workspace_id
      )
      insert into public.knowledge_items(entity_id,workspace_id) select id, workspace_id from notes`, [workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);

    const results = await scalar<{ id: string; title: string; route: string }[]>("select public.search_workspace('OAuth',20)");
    expect(results).toHaveLength(20);
    expect(results[0]).toMatchObject({ id: note, title: "ZZZ", route: `/knowledge/${note}` });
    expect(results.slice(1).every((item) => item.title.startsWith("BBB OAuth"))).toBe(true);
  });

  it("grupuje pełny odczyt Wiedzy według daty dodania, z filtrem i izolacją Workspace", async () => {
    const user = crypto.randomUUID();
    const outsider = crypto.randomUUID();
    const project = crypto.randomUUID();
    const goal = crypto.randomUUID();
    const action = crypto.randomUUID();
    const id = (index: number) => `1a990000-0000-0000-0000-${String(index).padStart(12, "0")}`;
    await database.query("insert into auth.users(id) values ($1), ($2)", [user, outsider]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.areas(id, workspace_id, name) values ($1, $2, 'Projekt testowy')", [project, workspace]);
    await database.query("insert into public.goals(id, workspace_id, area_id, title, outcome) values ($1, $2, $3, 'Grupa', '')", [goal, workspace, project]);
    await database.query("insert into public.actions(id, workspace_id, goal_id, title) values ($1, $2, $3, 'Działanie w grupie')", [action, workspace, goal]);
    await database.query("update public.actions set status = 'completed', completed_at = now() where id = $1", [action]);
    await database.query(`
      insert into public.entities(id, workspace_id, type, title, archived_at)
      select ('1a990000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, $1,
        (case when n between 61 and 64 then 'investigation' when n = 66 then 'resource' else 'note' end)::public.entity_type,
        case when n = 65 then 'Notatka tylko w Archiwum' else 'Wiedza ' || n end,
        case when n = 65 then now() end
      from generate_series(1, 66) as n`, [workspace]);
    await database.query(`
      insert into public.knowledge_items(entity_id, workspace_id, detail, created_at, updated_at)
      select id, workspace_id, '', case when type = 'investigation' then '2026-08-01'::timestamptz
        else '2026-09-01'::timestamptz + n * interval '1 minute' end,
        case when type = 'investigation' then '2026-08-01'::timestamptz else '2026-11-01'::timestamptz end
      from public.entities join generate_series(1, 66) as n on id = ('1a990000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid`, []);
    await database.query("insert into public.knowledge_links(workspace_id, knowledge_entity_id, action_id, meaning) select workspace_id, id, $2, 'reference' from public.entities where workspace_id = $1 and id <> $3", [workspace, action, id(66)]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    type Read = { items: { id: string; type: string }[]; kindCounts: Record<string, number>; totalCount: number; nextCursor: unknown };
    const read = () => scalar<Read>("select public.get_knowledge_sections($1, $2, $3)", [workspace, project, goal]);
    const flat = await scalar<Read>("select public.get_knowledge_page($1, target_project_id => $2, target_goal_id => $3)", [workspace, project, goal]);
    expect(flat.items).toHaveLength(50);
    expect(flat.items.every((item) => item.type === "note")).toBe(true);
    const sections = await read();
    const sectionIds = (type: string) => sections.items.filter((item) => item.type === type).map((item) => item.id);
    expect(sectionIds("note")).toEqual([id(60), id(59), id(58)]);
    expect(sectionIds("investigation")).toEqual([id(64), id(63), id(62)]);
    expect(sections).toMatchObject({ kindCounts: { note: 60, investigation: 4 }, totalCount: 64, nextCursor: null });

    await database.query(`select public.update_knowledge_item($1, '{"detail":"Zmieniona treść"}'::jsonb, null, gen_random_uuid())`, [id(1)]);
    expect(await read()).toEqual(sections);
    await database.query("select public.set_entity_visibility($1, 'active', gen_random_uuid())", [id(65)]);
    expect(await read()).toMatchObject({ kindCounts: { note: 61, investigation: 4 }, totalCount: 65 });
    await database.query("select public.set_entity_visibility($1, 'archived', gen_random_uuid())", [id(65)]);
    expect(await read()).toEqual(sections);

    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [outsider]);
    expect(await read()).toMatchObject({ items: [], kindCounts: {}, totalCount: 0 });
    expect(await scalar("select has_function_privilege('anon', 'public.get_knowledge_sections(uuid, uuid, uuid)', 'EXECUTE')")).toBe(false);
  });

  it("znajduje Kurs JS po projekcie i rozpoznaje rezultaty o tym samym tytule na różnych stronach", async () => {
    const user = crypto.randomUUID();
    const project = crypto.randomUUID();
    const course = crypto.randomUUID();
    const firstResult = crypto.randomUUID();
    const secondResult = crypto.randomUUID();
    await database.query("insert into auth.users(id) values ($1)", [user]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.areas(id, workspace_id, name) values ($1, $2, 'Nauka JavaScript - teoria')", [project, workspace]);
    await database.query("insert into public.entities(id, workspace_id, type, title) values ($1, $2, 'resource', 'Kurs JS'), ($3, $2, 'artifact', 'Wynik badań'), ($4, $2, 'artifact', 'Wynik badań')", [course, workspace, firstResult, secondResult]);
    await database.query("insert into public.knowledge_items(entity_id, workspace_id, detail) values ($1, $2, ''), ($3, $2, 'Pierwsza wersja'), ($4, $2, 'Druga wersja')", [course, workspace, firstResult, secondResult]);
    await database.query("update public.knowledge_items set source_url = 'https://runrepeat.com/test', detail = 'Wynik badań' where entity_id = $1", [course]);
    await database.query("insert into public.knowledge_links(workspace_id, knowledge_entity_id, area_id, meaning) values ($1, $2, $3, 'reference')", [workspace, course, project]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const result = await scalar<{ items: { id: string }[] }>(
      "select public.get_knowledge_page($1, target_search_text => '  JavaScript  ')", [workspace]
    );
    expect(result.items.map((item) => item.id)).toEqual([course]);

    type ResultPage = { items: { id: string }[]; duplicateResultIds: string[]; kindCounts: Record<string, number>; nextCursor: { sortValue: string; id: string } };
    const first = await scalar<ResultPage>(
      "select public.get_knowledge_page($1, 1, target_knowledge_kind => 'artifact')", [workspace]
    );
    expect(first.kindCounts).toEqual({ artifact: 2, resource: 1 });
    const folded = await scalar<ResultPage>("select public.get_knowledge_page($1, target_search_text => 'badan')", [workspace]);
    expect(folded.kindCounts).toEqual({ artifact: 2, resource: 1 });
    expect(folded.items.at(-1)?.id).toBe(course);
    const domain = await scalar<ResultPage>("select public.get_knowledge_page($1, target_search_text => 'runrepeat')", [workspace]);
    expect(domain.items.map((item) => item.id)).toEqual([course]);
    const second = await scalar<ResultPage>(
      "select public.get_knowledge_page($1, 1, $2, $3, target_knowledge_kind => 'artifact')", [workspace, first.nextCursor.sortValue, first.nextCursor.id]
    );
    expect(first.duplicateResultIds).toEqual([first.items[0]?.id]);
    expect(second.duplicateResultIds).toEqual([second.items[0]?.id]);
    expect([...first.duplicateResultIds, ...second.duplicateResultIds].sort()).toEqual([firstResult, secondResult].sort());
  });

  it("ustawia domyślny preset, zapisuje metadane książki i blokuje nowe relacje do Kosza", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    const book = "ca990000-0000-0000-0000-000000000040";
    const note = "ca990000-0000-0000-0000-000000000041";
    const otherNote = "ca990000-0000-0000-0000-000000000042";
    await database.query("insert into public.entities(id, workspace_id, type, title) values ($1,$2,'resource','Książka'),($3,$2,'note','Notatka'),($4,$2,'note','Inna notatka')", [book, workspace, note, otherNote]);
    await database.query("insert into public.knowledge_items(entity_id, workspace_id, detail, resource_format, resource_author, reading_status) values ($1,$2,'Opis','book','Autor','reading'),($3,$2,'Notatka',null,null,null),($4,$2,'Notatka 2',null,null,null)", [book, workspace, note, otherNote]);
    const project = "ca990000-0000-0000-0000-000000000043";
    await database.query("insert into public.areas(id, workspace_id, name) values ($1,$2,'Czytelnia')", [project, workspace]);
    expect(await scalar<string>("select preset from public.areas where id = $1", [project])).toBe("standard");
    expect(await scalar<string>("select reading_status from public.knowledge_items where entity_id = $1", [book])).toBe("reading");
    await database.query("insert into public.knowledge_links(id, workspace_id, knowledge_entity_id, target_knowledge_entity_id, meaning) values ('ca990000-0000-0000-0000-000000000044',$1,$2,$3,'source')", [workspace, note, book]);
    const article = crypto.randomUUID();
    await database.query("insert into public.entities(id,workspace_id,type,title) values ($1,$2,'resource','Artykuł')", [article, workspace]);
    await database.query("insert into public.knowledge_items(entity_id,workspace_id,detail) values ($1,$2,'Opis')", [article, workspace]);
    await expect(database.query("insert into public.knowledge_links(workspace_id,knowledge_entity_id,target_knowledge_entity_id,meaning) values ($1,$2,$3,'source')", [workspace, note, article])).rejects.toThrow("knowledge_source_already_linked");
    await database.query("update public.entities set trashed_at = now() where id = $1", [book]);
    await expect(database.query("insert into public.knowledge_links(id, workspace_id, knowledge_entity_id, target_knowledge_entity_id, meaning) values ('ca990000-0000-0000-0000-000000000045',$1,$2,$3,'source')", [workspace, otherNote, book])).rejects.toThrow(/knowledge_target_trashed/);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where target_knowledge_entity_id = $1", [book])).toBe(1);
  });

  it("pozwala przełączyć istniejący Projekt na Naukę i zachowuje jego powiązania", async () => {
    const project = "ca990000-0000-0000-0000-000000000010";
    const snapshot = () => scalar(`select jsonb_agg(jsonb_build_array(g.id, a.id, k.knowledge_entity_id) order by g.id, a.id, k.id)
      from public.goals g left join public.actions a on a.goal_id = g.id
      left join public.knowledge_links k on k.goal_id = g.id where g.area_id = $1`, [project]);
    const original = await snapshot();
    expect(original).not.toBeNull();

    await database.query("update public.areas set preset = 'study' where id = $1", [project]);
    expect(await scalar<string>("select preset from public.areas where id = $1", [project])).toBe("study");
    expect(await snapshot()).toEqual(original);

    await database.query("update public.areas set preset = 'standard' where id = $1", [project]);
    expect(await snapshot()).toEqual(original);
  });

  it("rezerwuje koszt AI atomowo i rozlicza próby bez ujawnienia RPC użytkownikowi", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    const reserve = `select public.reserve_ai_run($1::uuid, $2::uuid, 'goal_portfolio_review', 'openai',
      'gpt-6-luna', 4, 1, 1000, $3::bigint, 100, 500, 2, false, $4::bigint, $5::bigint)`;
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await expect(database.query(reserve, [workspace, user, 2_000_000, 3_000_000, 10_000_000])).rejects.toThrow(/permission denied/);
    await database.exec("reset role");
    await database.exec("set role service_role");
    const first = await scalar<string>(reserve, [workspace, user, 2_000_000, 3_000_000, 10_000_000]);
    await expect(database.query(reserve, [workspace, user, 2_000_000, 3_000_000, 10_000_000])).rejects.toThrow(/ai_budget_exceeded/);
    await database.query("select public.finish_ai_run($1::uuid, 'succeeded', null, 1000, 100, 150000, false, 1, 'resp_1', 1200)", [first]);
    const second = await scalar<string>(reserve, [workspace, user, 2_000_000, 3_000_000, 10_000_000]);
    await expect(database.query(reserve, [workspace, user, 2_000_000, 3_000_000, 10_000_000])).rejects.toThrow(/ai_daily_limit/);
    await expect(database.query("select public.finish_ai_run($1::uuid, 'succeeded', null, 0, 0, 0, false, 1, null, 1)", [first])).rejects.toThrow(/ai_run_not_running/);
    expect(await scalar<number>("select accounted_nano_usd::int from public.ai_runs where id = $1", [first])).toBe(150000);
    expect(await scalar<number>("select count(*)::int from public.ai_runs where id = $1 and status = 'running'", [second])).toBe(1);
    for (const capability of ["knowledge_action", "project_summary"]) {
      const scoped = reserve.replace("goal_portfolio_review",capability);
      await expect(database.query(scoped,[workspace,user,2_000_000,3_000_000,10_000_000])).rejects.toThrow(/ai_budget_exceeded/);
      const run = await scalar<string>(scoped,[workspace,user,1000,3_000_000,10_000_000]);
      await database.query("update public.ai_runs set source_keys = array['knowledge:example'] where id=$1",[run]);
      await database.query("select public.finish_ai_run($1::uuid, 'failed', 'PROVIDER_TIMEOUT', 0, 0, 1000, true, 1, null, 20000)", [run]);
      expect(await scalar("select source_keys from public.ai_runs where id=$1",[run])).toEqual(["knowledge:example"]);
    }
    await database.exec("reset role");
  });

  it("dodaje ograniczone preferencje Workspace i claimy przeglądu bez ujawnienia ich użytkownikom", async () => {
    const user = "ca990000-0000-0000-0000-000000000001";
    const otherUser = "ca990000-0000-0000-0000-000000000099";
    await database.query("insert into auth.users(id) values ($1)", [otherUser]);
    const workspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [user]);
    const foreignWorkspace = await scalar<string>("select workspace_id from public.workspace_members where user_id = $1", [otherUser]);
    expect(await scalar("select ai_review_window_days from public.workspaces where id = $1", [workspace])).toBe(28);
    expect(await scalar("select ai_review_cache_hours from public.workspaces where id = $1", [workspace])).toBe(72);
    expect(await scalar("select window_days from public.ai_goal_reviews where false")).toBeUndefined();
    await expect(database.query("update public.workspaces set ai_review_window_days = 8 where id = $1", [workspace])).rejects.toThrow();
    await expect(database.query("update public.workspaces set ai_review_cache_hours = 48 where id = $1", [workspace])).rejects.toThrow();

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("update public.workspaces set ai_review_window_days = 14, ai_review_cache_hours = 168 where id = $1", [workspace]);
    await database.query("update public.workspaces set ai_review_window_days = 7 where id = $1", [foreignWorkspace]);
    await database.exec("reset role");
    expect(await scalar("select ai_review_window_days from public.workspaces where id = $1", [workspace])).toBe(14);
    expect(await scalar("select ai_review_cache_hours from public.workspaces where id = $1", [workspace])).toBe(168);
    expect(await scalar("select ai_review_window_days from public.workspaces where id = $1", [foreignWorkspace])).toBe(28);

    const key = [workspace, 14, "a".repeat(64), "openai", "gpt-6-luna", 5, 1] as const;
    await database.exec("set role authenticated");
    await expect(database.query("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...key, "ca990000-0000-0000-0000-000000000098"])).rejects.toThrow(/permission denied/);
    await database.exec("reset role");
    await database.exec("set role service_role");
    const owner = "ca990000-0000-0000-0000-000000000097";
    const nextOwner = "ca990000-0000-0000-0000-000000000096";
    expect(await scalar("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...key, owner])).toBe(true);
    expect(await scalar("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...key, nextOwner])).toBe(false);
    expect(await scalar("select public.release_ai_goal_review_claim($1,$2,$3,$4,$5,$6,$7,$8)", [...key, nextOwner])).toBe(false);
    expect(await scalar("select public.release_ai_goal_review_claim($1,$2,$3,$4,$5,$6,$7,$8)", [...key, owner])).toBe(true);
    expect(await scalar("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...key, nextOwner])).toBe(true);

    const concurrentKey = [workspace, 14, "b".repeat(64), "openai", "gpt-6-luna", 5, 1] as const;
    const concurrentClaims = await Promise.all([
      scalar<boolean>("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...concurrentKey, "ca990000-0000-0000-0000-000000000095"]),
      scalar<boolean>("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...concurrentKey, "ca990000-0000-0000-0000-000000000094"])
    ]);
    expect(concurrentClaims.filter(Boolean)).toHaveLength(1);

    await database.query("update private.ai_goal_review_claims set lease_expires_at = now() - interval '1 second' where context_hash = $1", ["b".repeat(64)]);
    expect(await scalar("select public.try_claim_ai_goal_review($1,$2,$3,$4,$5,$6,$7,$8)", [...concurrentKey, "ca990000-0000-0000-0000-000000000093"])).toBe(true);
    expect(await scalar("select public.release_ai_goal_review_claim($1,$2,$3,$4,$5,$6,$7,$8)", [...concurrentKey, "ca990000-0000-0000-0000-000000000094"])).toBe(false);
    expect(await scalar("select public.release_ai_goal_review_claim($1,$2,$3,$4,$5,$6,$7,$8)", [...concurrentKey, "ca990000-0000-0000-0000-000000000093"])).toBe(true);
    await database.exec("reset role");
  });

  it("wymusza najwyżej jeden rezultat Wiedzy na Działanie", async () => {
    const result = await database.query<{ indexname: string }>(
      "select indexname from pg_indexes where schemaname = 'public' and indexname = 'knowledge_links_one_result_per_action_idx'"
    );
    expect(result.rows).toHaveLength(1);
  });

  it("paginates the filtered Actions collection and keeps the Workspace boundary", async () => {
    const userA = "e1000000-0000-0000-0000-000000000001";
    const userB = "f1000000-0000-0000-0000-000000000002";
    const goalId = "e1000000-0000-0000-0000-000000000010";
    const archivedGoalId = "e1000000-0000-0000-0000-000000000011";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [userA, userB, '{"workspace_name":"Actions A"}', '{"workspace_name":"Actions B"}']);
    const workspaceA = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [userA]);
    const workspaceB = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [userB]);
    await database.query("insert into public.areas (id, workspace_id, name) values ($1, $2, 'Projekt A')", ["e1000000-0000-0000-0000-000000000020", workspaceA]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome, area_id) values ($1, $2, 'Cel A', 'Rezultat', $3), ($4, $2, 'Cel archiwalny', 'Historia', $3)", [goalId, workspaceA, "e1000000-0000-0000-0000-000000000020", archivedGoalId]);
    await database.query("update public.goals set archived_at = now() where id = $1", [archivedGoalId]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title, scheduled_for, position) values ('e1000000-0000-0000-0000-000000000030', $1, $2, 'Krok 1', '2026-09-08', 1), ('e1000000-0000-0000-0000-000000000031', $1, $2, 'Krok 2', '2026-09-08', 2), ('e1000000-0000-0000-0000-000000000032', $1, $3, 'Ukryty krok', '2026-09-08', 3), ('f1000000-0000-0000-0000-000000000033', $4, null, 'Obcy krok', '2026-09-08', 4)", [workspaceA, goalId, archivedGoalId, workspaceB]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userA]);
    const first = await scalar<{ items: unknown[]; nextCursor: { sortValue: string; id: string } | null }>("select public.get_actions_page($1, 'today', null, $2, '2026-09-08', 1, null, null)", [workspaceA, goalId]);
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).toMatchObject({ id: "e1000000-0000-0000-0000-000000000030" });
    const second = await scalar<{ items: unknown[]; nextCursor: unknown }>("select public.get_actions_page($1, 'today', null, $2, '2026-09-08', 1, $3, $4)", [workspaceA, goalId, first.nextCursor!.sortValue, first.nextCursor!.id]);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(await scalar<number>("select jsonb_array_length((public.get_actions_page($1, 'today', null, null, '2026-09-08'))->'items')", [workspaceA])).toBe(2);
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userB]);
    expect(await scalar<number>("select jsonb_array_length((public.get_actions_page($1, 'open'))->'items')", [workspaceB])).toBe(1);
    expect(await scalar<number>("select jsonb_array_length((public.get_actions_page($1, 'today'))->'items')", [workspaceA])).toBe(0);
    await database.exec("reset role");
  });

  it("filters the Actions collection by every supported status", async () => {
    const user = "e2000000-0000-0000-0000-000000000001";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"All action statuses"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query(`insert into public.actions (workspace_id, title, status, blocker, position) values
      ($1, 'Do zrobienia', 'ready', null, 1),
      ($1, 'W toku', 'in_progress', null, 2),
      ($1, 'Testowanie', 'testing', null, 3),
      ($1, 'Zablokowane', 'blocked', 'Czeka na decyzję', 4),
      ($1, 'Ukończone', 'completed', null, 5),
      ($1, 'Anulowane', 'cancelled', null, 6),
      ($1, 'Pominięte', 'skipped', null, 7)`, [workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    for (const status of ["ready", "in_progress", "testing", "blocked", "completed", "cancelled", "skipped"]) {
      const result = await scalar<{ items: { status: string }[] }>("select public.get_actions_page($1, $2)", [workspace, status]);
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.status).toBe(status);
    }
    expect(await scalar<number>("select jsonb_array_length((public.get_actions_page($1, 'open'))->'items')", [workspace])).toBe(4);
    await database.exec("reset role");
  });

  it("odrzuca wersję starszą przy cofnięciu statusu Działania", async () => {
    const user = "d9000000-0000-0000-0000-000000000001";
    const action = "d9000000-0000-0000-0000-000000000010";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Undo A"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.actions (id, workspace_id, title) values ($1, $2, 'Cofnij')", [action, workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("select public.set_action_status_checked($1, 1, 'completed', null, $2)", [action, "d9000000-0000-0000-0000-000000000011"]);
    await expect(database.query("select public.set_action_status_checked($1, 1, 'ready', null, $2)", [action, "d9000000-0000-0000-0000-000000000012"])).rejects.toThrow("action_version_conflict");
    await database.exec("reset role");
  });

  it("cofa ukończenie atomowo, odtwarza następny krok i ponawia bez ponownej zmiany", async () => {
    const user = "d9200000-0000-0000-0000-000000000001";
    const goal = "d9200000-0000-0000-0000-000000000010";
    const action = "d9200000-0000-0000-0000-000000000011";
    const completeCommand = "d9200000-0000-0000-0000-000000000012";
    const undoCommand = "d9200000-0000-0000-0000-000000000013";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Undo completion"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Cel', 'Rezultat')", [goal, workspace]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title, is_next) values ($1, $2, $3, 'Następny krok', true)", [action, workspace, goal]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    await database.query("select public.set_action_status_checked($1, 1, 'completed', null, $2)", [action, completeCommand]);
    await database.query("select public.undo_action_completion_checked($1, $2, 2, 'ready', null, null, true, $3)", [action, goal, undoCommand]);
    await database.query("select public.undo_action_completion_checked($1, $2, 2, 'ready', null, null, true, $3)", [action, goal, undoCommand]);

    await database.exec("reset role");
    expect(await database.query("select status, version, is_next from public.actions where id = $1", [action])).toMatchObject({ rows: [{ status: "ready", version: 3, is_next: true }] });
    expect(await scalar<number>("select count(*)::int from public.activity_events where correlation_id = $1", [undoCommand])).toBe(1);
    await database.exec("reset role");
  });

  it("zachowuje nowo wybrany krok i odrzuca cofnięcie po późniejszej edycji", async () => {
    const user = "d9300000-0000-0000-0000-000000000001";
    const goal = "d9300000-0000-0000-0000-000000000010";
    const actionA = "d9300000-0000-0000-0000-000000000011";
    const actionB = "d9300000-0000-0000-0000-000000000012";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Keep next action"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Cel', 'Rezultat')", [goal, workspace]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title, is_next) values ($1, $3, $2, 'Krok A', true), ($4, $3, $2, 'Krok B', false)", [actionA, goal, workspace, actionB]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    await database.query("select public.set_action_status_checked($1, 1, 'completed', null, $2)", [actionA, "d9300000-0000-0000-0000-000000000013"]);
    await database.query("select public.set_next_action_checked($1, $2, $3)", [goal, actionB, "d9300000-0000-0000-0000-000000000014"]);
    await database.query("select public.undo_action_completion_checked($1, $2, 2, 'ready', null, null, true, $3)", [actionA, goal, "d9300000-0000-0000-0000-000000000015"]);
    expect(await scalar<string>("select id::text from public.actions where goal_id = $1 and is_next", [goal])).toBe(actionB);

    await database.query("select public.set_action_status_checked($1, 3, 'completed', null, $2)", [actionA, "d9300000-0000-0000-0000-000000000016"]);
    await database.query("select public.update_action_checked($1, 4, '{\"title\":\"Edytowane później\"}'::jsonb, $2)", [actionA, "d9300000-0000-0000-0000-000000000017"]);
    await expect(database.query("select public.undo_action_completion_checked($1, $2, 4, 'ready', null, null, true, $3)", [actionA, goal, "d9300000-0000-0000-0000-000000000018"])).rejects.toThrow("action_version_conflict");
    expect(await database.query("select title, status, is_next from public.actions where id = $1", [actionA])).toMatchObject({ rows: [{ title: "Edytowane później", status: "completed", is_next: false }] });
    expect(await scalar<string>("select id::text from public.actions where goal_id = $1 and is_next", [goal])).toBe(actionB);
    await database.exec("reset role");
  });

  it("zapisuje status testowania przez zabezpieczoną granicę audytu", async () => {
    const user = "d9100000-0000-0000-0000-000000000001";
    const action = "d9100000-0000-0000-0000-000000000010";
    const command = "d9100000-0000-0000-0000-000000000011";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Testing status"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.actions (id, workspace_id, title) values ($1, $2, 'Przetestuj zmianę')", [action, workspace]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    expect(await scalar<string>("select (public.set_action_status_checked($1, 'testing', null, $2)).status", [action, command])).toBe("testing");
    expect(await scalar<number>("select count(*)::int from public.activity_events where workspace_id = $1 and correlation_id = $2", [workspace, command])).toBe(1);
    await database.exec("reset role");
  });

  it("nie wystawia tabel bez polityk ani uprzywilejowanych funkcji publicznych", async () => {
    expect(await scalar<number>("select count(*)::int from pg_tables table_row where schemaname = 'public' and not exists (select 1 from pg_policies policy where policy.schemaname = 'public' and policy.tablename = table_row.tablename)")).toBe(0);
    expect(await scalar<number>("select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'")).toBe(0);
    expect(await scalar<number>("select count(*)::int from pg_proc function_row join pg_namespace namespace on namespace.oid = function_row.pronamespace where namespace.nspname = 'public' and function_row.prosecdef")).toBe(0);
    expect(await scalar<number>("select count(*)::int from information_schema.routine_privileges where routine_schema = 'public' and grantee in ('PUBLIC', 'anon') and privilege_type = 'EXECUTE'")).toBe(0);
    expect((await database.query("select routine_name, grantee from information_schema.routine_privileges where routine_schema = 'private' and grantee in ('PUBLIC', 'anon') and privilege_type = 'EXECUTE' order by routine_name, grantee")).rows).toEqual([]);
    expect(await scalar<number>("select count(*)::int from pg_proc function_row join pg_namespace namespace on namespace.oid = function_row.pronamespace where namespace.nspname = 'public' and function_row.prosrc ilike '%insert into public.activity_events%'")).toBe(0);
  });

  it("izoluje dwa Workspace dla SELECT, INSERT, UPDATE i DELETE", async () => {
    const userA = "10000000-0000-0000-0000-000000000001";
    const userB = "20000000-0000-0000-0000-000000000002";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [userA, userB, '{"workspace_name":"Workspace A"}', '{"workspace_name":"Workspace B"}']);
    const workspaceA = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [userA]);

    await database.query("insert into public.entities (id, workspace_id, type, title) values ($1, $2, 'project', 'Sekretny projekt A')", ["a0000000-0000-0000-0000-000000000001", workspaceA]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userB]);

    expect(await scalar<number>("select count(*)::int from public.entities")).toBe(0);
    await expect(database.query("insert into public.entities (workspace_id, type, title) values ($1, 'note', 'Nieautoryzowany insert')", [workspaceA])).rejects.toThrow();
    expect((await database.query("update public.entities set title = 'Przejęty' where id = 'a0000000-0000-0000-0000-000000000001' returning id")).rows).toHaveLength(0);
    expect((await database.query("delete from public.entities where id = 'a0000000-0000-0000-0000-000000000001' returning id")).rows).toHaveLength(0);

    await database.exec("reset role");
    expect(await scalar<string>("select title from public.entities where id = 'a0000000-0000-0000-0000-000000000001'")).toBe("Sekretny projekt A");

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userA]);
    expect(await scalar<number>("select count(*)::int from public.entities")).toBe(1);
    expect((await database.query("update public.entities set title = 'Projekt A po aktualizacji' where id = 'a0000000-0000-0000-0000-000000000001' returning id")).rows).toHaveLength(1);
    expect((await database.query("delete from public.entities where id = 'a0000000-0000-0000-0000-000000000001' returning id")).rows).toHaveLength(1);
    await database.exec("reset role");
  });

  it("tworzy projekt, pierwszy Work Item i Primary Commitment atomowo", async () => {
    const user = "30000000-0000-0000-0000-000000000003";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace C"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const projectId = await scalar<string>("select public.create_shaped_project($1, 'Command', 'Działająca aplikacja', 'React, Supabase', 'Zbuduj dashboard', 'Odtwórz makietę', 240, $2)::text", [workspace, "30000000-0000-0000-0000-000000000099"]);
    const retriedProjectId = await scalar<string>("select public.create_shaped_project($1, 'Command', 'Działająca aplikacja', 'React, Supabase', 'Zbuduj dashboard', 'Odtwórz makietę', 240, $2)::text", [workspace, "30000000-0000-0000-0000-000000000099"]);
    expect(projectId).toMatch(/^[0-9a-f-]{36}$/);
    expect(retriedProjectId).toBe(projectId);
    expect(await scalar<number>("select count(*)::int from public.work_items where primary_context_entity_id = $1", [projectId])).toBe(1);
    expect(await scalar<boolean>("select is_primary from public.commitments where target_entity_id = $1", [projectId])).toBe(true);
    expect(await scalar<number>("select count(*)::int from public.activity_events where correlation_id = $1", ["30000000-0000-0000-0000-000000000099"])).toBe(1);
    await database.exec("reset role");
  });

  it("bezpiecznie ponawia Capture oraz start i koniec Focus Session", async () => {
    const user = "40000000-0000-0000-0000-000000000004";
    const commandId = "40000000-0000-0000-0000-000000000099";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace D"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    await database.query("select public.capture_item($1, 'Pomysł', 'text', $2)", [workspace, commandId]);
    await database.query("select public.capture_item($1, 'Pomysł', 'text', $2)", [workspace, commandId]);
    await expect(database.query("select public.capture_item($1, 'Inna treść nie nadpisuje pierwszej', 'text', $2)", [workspace, commandId])).rejects.toThrow("capture_payload_conflict");
    expect(await scalar<number>("select count(*)::int from public.inbox_items where idempotency_key = $1", [commandId])).toBe(1);
    expect(await scalar<string>("select raw_content from public.inbox_items where idempotency_key = $1", [commandId])).toBe("Pomysł");

    const projectId = await scalar<string>("select public.create_shaped_project($1, 'Focus', 'Sprawdzony przepływ', 'React', 'Pierwszy krok', '', null, $2)::text", [workspace, "40000000-0000-0000-0000-000000000098"]);
    const workItemId = await scalar<string>("select entity_id::text from public.work_items where primary_context_entity_id = $1", [projectId]);
    const sessionId = await scalar<string>("select (public.start_focus_session($1, $2, $3)).id::text", [workspace, workItemId, "40000000-0000-0000-0000-000000000097"]);
    const retriedSessionId = await scalar<string>("select (public.start_focus_session($1, $2, $3)).id::text", [workspace, workItemId, "40000000-0000-0000-0000-000000000097"]);
    expect(retriedSessionId).toBe(sessionId);

    await database.query("select public.end_focus_session($1, 'paused', 'Stan zapisany', 'Następna akcja')", [sessionId]);
    await database.query("select public.end_focus_session($1, 'paused', 'Stan zapisany', 'Następna akcja')", [sessionId]);
    expect(await scalar<number>("select count(*)::int from public.context_checkpoints where focus_session_id = $1", [sessionId])).toBe(1);
    expect(await scalar<number>("select count(*)::int from public.activity_events where workspace_id = $1", [workspace])).toBe(4);
    await database.exec("reset role");
  });

  it("oddziela approval AI od wykonania i idempotentnie zapisuje Review", async () => {
    const user = "50000000-0000-0000-0000-000000000005";
    const proposalId = "50000000-0000-0000-0000-000000000050";
    const approvalId = "50000000-0000-0000-0000-000000000051";
    const reviewId = "50000000-0000-0000-0000-000000000052";
    const goalId = "50000000-0000-0000-0000-000000000053";
    const evidenceCommandId = "50000000-0000-0000-0000-000000000054";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace E"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("insert into public.ai_proposals (id, workspace_id, command_name, command_args, preview_diff, risk, expires_at) values ($1, $2, 'create_work_item', '{}', '{}', 'low', now() + interval '1 hour')", [proposalId, workspace]);

    const executionId = await scalar<string>("select (public.approve_ai_proposal($1, $2)).id::text", [proposalId, approvalId]);
    const retriedExecutionId = await scalar<string>("select (public.approve_ai_proposal($1, $2)).id::text", [proposalId, approvalId]);
    expect(retriedExecutionId).toBe(executionId);
    expect(await scalar<string>("select status::text from public.ai_executions where id = $1", [executionId])).toBe("queued");
    expect(await scalar<string>("select status::text from public.ai_proposals where id = $1", [proposalId])).toBe("approved");

    await database.query("select public.complete_weekly_review($1, 'Ograniczam WIP', $2)", [workspace, reviewId]);
    await database.query("select public.complete_weekly_review($1, 'Ograniczam WIP', $2)", [workspace, reviewId]);
    expect(await scalar<number>("select count(*)::int from public.reviews where workspace_id = $1", [workspace])).toBe(1);
    await database.query("insert into public.entities (id, workspace_id, type, title) values ($1, $2, 'learning_goal', 'Modelowanie')", [goalId, workspace]);
    await database.query("insert into public.learning_goals (entity_id, workspace_id, demonstration_criterion, status) values ($1, $2, 'Obroń model', 'shaped')", [goalId, workspace]);
    const evidenceId = await scalar<string>("select public.record_learning_evidence($1, $2, null, 'Próba modelu', 'supports', 'Poprawnie', $3)::text", [workspace, goalId, evidenceCommandId]);
    const retriedEvidenceId = await scalar<string>("select public.record_learning_evidence($1, $2, null, 'Próba modelu', 'supports', 'Poprawnie', $3)::text", [workspace, goalId, evidenceCommandId]);
    expect(retriedEvidenceId).toBe(evidenceId);
    expect(await scalar<number>("select count(*)::int from public.learning_evidence where learning_goal_id = $1", [goalId])).toBe(1);
    expect(await scalar<number>("select count(*)::int from public.activity_events where workspace_id = $1", [workspace])).toBe(3);
    await database.exec("reset role");
  });

  it("zapisuje wersjonowane snapshoty tygodnia i zachowuje idempotencję oraz historię", async () => {
    const user = "d1100000-0000-0000-0000-000000000001";
    const goalId = "d1000000-0000-0000-0000-000000000010";
    const firstReviewId = "d1000000-0000-0000-0000-000000000011";
    const secondReviewId = "d1000000-0000-0000-0000-000000000012";
    const actionId = "d1000000-0000-0000-0000-000000000020";
    const periodStart = "2026-09-28";
    const periodEnd = "2026-10-05";
    const nextWeekStart = "2026-10-05";
    const nextWeekEnd = "2026-10-12";
    const timezone = "Europe/Warsaw";
    const selectedGoals = [goalId];
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Review snapshots"}']);
    const workspaceId = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("update public.workspaces set timezone = $1 where id = $2", [timezone, workspaceId]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Cel historyczny', 'Rezultat')", [goalId, workspaceId]);

    const snapshot = (title: string, summary: string) => ({
      version: 1,
      period: { startDate: periodStart, endDateExclusive: periodEnd, timeZone: timezone },
      metrics: { completedActions: 4, knowledgeAdded: 2, progressUpdates: 1 },
      summary,
      note: "Najpierw odblokowuję budżet.",
      plan: {
        startDate: nextWeekStart,
        endDateExclusive: nextWeekEnd,
        selectedGoals: [{ id: goalId, title }],
        includeStandalone: false,
        actions: [{ id: actionId, title: "Utrwalony krok", goalId, scheduledFor: "2026-10-06", status: "ready", version: 4 }]
      }
    });
    const save = (reviewId: string, summary: string, data: ReturnType<typeof snapshot>) => database.query(
      "select public.complete_weekly_review_v3($1,$2,$3,$4::jsonb,$5::uuid[],$6::date,$7::date,$8,$9::jsonb,$2)",
      [workspaceId, reviewId, summary, JSON.stringify({ selectedGoalIds: selectedGoals }), selectedGoals, periodStart, periodEnd, timezone, JSON.stringify(data)]
    );

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await save(firstReviewId, "Pierwsza decyzja", snapshot("Cel historyczny", "Pierwsze podsumowanie"));
    await save(firstReviewId, "Tekst z ponowienia", snapshot("Nowsza nazwa", "Nie może nadpisać snapshotu"));
    type SavedReview = { id: string; revision: number; summary: string; snapshot: { plan: { selectedGoals: { title: string }[] } } };
    let first = await scalar<SavedReview>(
      "select jsonb_build_object('id', id, 'revision', revision, 'summary', summary, 'snapshot', snapshot) from public.reviews where workspace_id = $1 and idempotency_key = $2",
      [workspaceId, firstReviewId]
    );
    expect(first).toMatchObject({ id: firstReviewId, revision: 1, summary: "Pierwsza decyzja", snapshot: { plan: { selectedGoals: [{ title: "Cel historyczny" }] } } });

    await database.exec("reset role");
    await database.query("update public.goals set title = 'Cel po zmianie' where id = $1", [goalId]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await save(secondReviewId, "Druga decyzja", snapshot("Cel po zmianie", "Drugie podsumowanie"));
    expect(await scalar<number>("select revision from public.reviews where id = $1", [secondReviewId])).toBe(2);
    await database.exec("reset role");
    await database.query("delete from public.goals where id = $1", [goalId]);
    first = await scalar<SavedReview>("select jsonb_build_object('id', id, 'revision', revision, 'summary', summary, 'snapshot', snapshot) from public.reviews where id = $1", [firstReviewId]);
    expect(first.snapshot.plan.selectedGoals[0]?.title).toBe("Cel historyczny");

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await save(firstReviewId, "Powtórzenie po usunięciu celu", snapshot("Cel niedostępny", "Nie może nadpisać historii"));
    const page = await scalar<{ items: Array<{ id: string; periodStart: string; periodEndExclusive: string; workspaceTimezone: string; revision: number; snapshot: unknown }> }>(
      "select public.get_reviews_page($1, 20, null, null)", [workspaceId]
    );
    expect(page.items).toHaveLength(2);
    expect(page.items.find((item) => item.id === firstReviewId)).toMatchObject({
      periodStart, periodEndExclusive: periodEnd, workspaceTimezone: timezone, revision: 1,
      snapshot: { plan: { selectedGoals: [{ id: goalId, title: "Cel historyczny" }] } }
    });
    expect(await scalar<number>("select count(*)::int from public.reviews where workspace_id = $1 and period_start = $2", [workspaceId, periodStart])).toBe(2);
    await database.exec("reset role");
  });

  it("stronicuje szczegóły metryk tygodnia według okresu, strefy i filtrów Cel/Projekt", async () => {
    const user = "d1200000-0000-0000-0000-000000000001";
    const goalId = "d1200000-0000-0000-0000-000000000010";
    const outsideGoal = "d1200000-0000-0000-0000-000000000011";
    const actionOne = "d1200000-0000-0000-0000-000000000020";
    const actionTwo = "d1200000-0000-0000-0000-000000000021";
    const actionOutside = "d1200000-0000-0000-0000-000000000022";
    const knowledgeOne = "d1200000-0000-0000-0000-000000000030";
    const knowledgeTwo = "d1200000-0000-0000-0000-000000000031";
    const progressOne = "d1200000-0000-0000-0000-000000000040";
    const progressTwo = "d1200000-0000-0000-0000-000000000041";
    const periodStart = "2026-09-28";
    const periodEnd = "2026-10-05";
    const timezone = "Europe/Warsaw";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Weekly detail"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1,$3,'Cel A','Rezultat A'),($2,$3,'Cel B','Rezultat B')", [goalId, outsideGoal, workspace]);
    await database.query(`insert into public.actions (id, workspace_id, goal_id, title, status, completed_at) values
      ($1,$4,$5,'Zadanie pierwsze','completed','2026-09-27T22:30:00Z'),
      ($2,$4,$5,'Zadanie drugie','completed','2026-10-04T21:59:00Z'),
      ($3,$4,$6,'Poza okresem','completed','2026-10-04T22:30:00Z')`, [actionOne, actionTwo, actionOutside, workspace, goalId, outsideGoal]);
    await database.query("insert into public.entities (id,workspace_id,type,title) values ($1,$3,'note','Notatka A'),($2,$3,'note','Notatka B')", [knowledgeOne, knowledgeTwo, workspace]);
    await database.query(`insert into public.knowledge_items (entity_id,workspace_id,detail,created_at) values
      ($1,$3,'Treść A','2026-09-27T22:30:00Z'),($2,$3,'Treść B','2026-10-04T22:30:00Z')`, [knowledgeOne, knowledgeTwo, workspace]);
    await database.query(`insert into public.progress_entries (id,workspace_id,goal_id,kind,content,created_at) values
      ($1,$3,$4,'note','Postęp A','2026-09-27T22:30:00Z'),($2,$3,$4,'result','Postęp B','2026-10-04T21:59:00Z')`, [progressOne, progressTwo, workspace, goalId]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const readPage = (kind: "actions" | "knowledge" | "progress", cursor?: { sortValue: string; id: string }, projectId: string | null = null, targetGoalId: string | null = null) => scalar<{
      items: Array<{ id: string; title: string; occurredAt: string }>;
      totalCount: number;
      nextCursor: { sortValue: string; id: string } | null;
    }>("select public.get_weekly_activity_page($1,$2,$3,$4,$5,1,$6,$7,$8,$9)", [workspace, kind, periodStart, periodEnd, timezone, cursor?.sortValue ?? null, cursor?.id ?? null, projectId, targetGoalId]);

    const firstActions = await readPage("actions");
    expect(firstActions.totalCount).toBe(2);
    expect(firstActions.items).toHaveLength(1);
    expect(firstActions.nextCursor).not.toBeNull();
    const secondActions = await readPage("actions", firstActions.nextCursor!);
    expect(secondActions.items[0]?.id).toBe(actionTwo);
    expect(secondActions.totalCount).toBe(2);
    expect((await readPage("actions", undefined, null, outsideGoal)).totalCount).toBe(0);
    expect((await readPage("knowledge")).totalCount).toBe(1);
    expect((await readPage("progress", undefined, null, goalId)).totalCount).toBe(2);
    await database.exec("reset role");
  });

  it("egzekwuje limit WIP, jedną sesję Focus i wymagany checkpoint", async () => {
    const user = "60000000-0000-0000-0000-000000000006";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace F"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    const projectIds: string[] = [];
    for (let index = 0; index < 3; index++) projectIds.push(await scalar<string>("select public.create_shaped_project($1, $2, 'Outcome', 'React', $3, '', null, $4)::text", [workspace, `Project ${index}`, `Work ${index}`, `60000000-0000-0000-0000-00000000000${index}`]));
    await expect(database.query("select public.create_shaped_project($1, 'Project 4', 'Outcome', 'React', 'Work 4', '', null, $2)", [workspace, "60000000-0000-0000-0000-000000000009"])).rejects.toThrow("wip_limit_reached");

    const firstWork = await scalar<string>("select entity_id::text from public.work_items where primary_context_entity_id = $1", [projectIds[0]]);
    const secondWork = await scalar<string>("select entity_id::text from public.work_items where primary_context_entity_id = $1", [projectIds[1]]);
    const session = await scalar<string>("select (public.start_focus_session($1, $2, $3)).id::text", [workspace, firstWork, "60000000-0000-0000-0000-000000000020"]);
    await expect(database.query("select public.start_focus_session($1, $2, $3)", [workspace, secondWork, "60000000-0000-0000-0000-000000000021"])).rejects.toThrow();
    await expect(database.query("select public.end_focus_session($1, 'paused')", [session])).rejects.toThrow("checkpoint_required");
    await database.query("select public.end_focus_session($1, 'paused', 'Stan', 'Następna akcja')", [session]);
    expect(await scalar<number>("select count(*)::int from public.context_checkpoints where focus_session_id = $1", [session])).toBe(1);
    await database.exec("reset role");
  });

  it("wykonuje odwracalne zmiany jako audytowane komendy kompensujące", async () => {
    const user = "70000000-0000-0000-0000-000000000007";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace G"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    const projectId = await scalar<string>("select public.create_shaped_project($1, 'Reversible', 'Bezpieczne zmiany', 'React', 'Pierwszy krok', '', null, $2)::text", [workspace, "70000000-0000-0000-0000-000000000001"]);
    const inboxId = await scalar<string>("select (public.capture_item($1, 'Odrzuć mnie', 'text', $2)).id::text", [workspace, "70000000-0000-0000-0000-000000000020"]);
    const goalId = await scalar<string>("select public.create_learning_goal($1, 'Cel do porzucenia', 'Demonstracja', 'Bezpieczeństwo', $2)::text", [workspace, "70000000-0000-0000-0000-000000000030"]);

    await database.query("select public.set_entity_visibility($1, 'trashed', $2)", [projectId, "70000000-0000-0000-0000-000000000002"]);
    await database.query("select public.set_entity_visibility($1, 'archived', $2)", [projectId, "70000000-0000-0000-0000-000000000002"]);
    await database.query("select public.set_entity_visibility($1, 'active', $2)", [projectId, "70000000-0000-0000-0000-000000000003"]);
    await database.query("select public.set_inbox_item_status($1, 'discarded', null, $2)", [inboxId, "70000000-0000-0000-0000-000000000004"]);
    await database.query("select public.set_inbox_item_status($1, 'unprocessed', null, $2)", [inboxId, "70000000-0000-0000-0000-000000000004"]);
    expect(await scalar<string>("select status::text from public.inbox_items where id = $1", [inboxId])).toBe("discarded");
    await database.query("select public.set_inbox_item_status($1, 'unprocessed', null, $2)", [inboxId, "70000000-0000-0000-0000-000000000005"]);
    await database.query("select public.set_commitment_status($1, 'released', $2)", [projectId, "70000000-0000-0000-0000-000000000006"]);
    await database.query("select public.set_learning_goal_status($1, 'abandoned', 'Zmiana kierunku', $2)", [goalId, "70000000-0000-0000-0000-000000000007"]);

    expect(await scalar<string | null>("select trashed_at::text from public.entities where id = $1", [projectId])).toBeNull();
    expect(await scalar<string>("select status::text from public.inbox_items where id = $1", [inboxId])).toBe("unprocessed");
    expect(await scalar<string>("select status::text from public.commitments where target_entity_id = $1", [projectId])).toBe("released");
    expect(await scalar<string>("select status from public.learning_goals where entity_id = $1", [goalId])).toBe("abandoned");
    expect(await scalar<number>("select count(*)::int from public.activity_events where workspace_id = $1 and command_name like 'set_%'", [workspace])).toBe(6);
    await database.exec("reset role");
  });

  it("tworzy Cel z Działaniem idempotentnie i nie duplikuje wystąpienia serii", async () => {
    const user = "80000000-0000-0000-0000-000000000008";
    const goalId = "80000000-0000-0000-0000-000000000010";
    const actionId = "80000000-0000-0000-0000-000000000011";
    const seriesId = "80000000-0000-0000-0000-000000000012";
    const occurrenceId = "80000000-0000-0000-0000-000000000013";
    const commandId = "80000000-0000-0000-0000-000000000099";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace H"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    await database.query("select public.create_goal_with_action($1, $2, $3, 'Budżet', 'Aktualny plan wydatków', 'personal', null, 'Spisz koszty', '', $4)", [workspace, goalId, actionId, commandId]);
    await database.query("select public.create_goal_with_action($1, $2, $3, 'Budżet', 'Aktualny plan wydatków', 'personal', null, 'Spisz koszty', '', $4)", [workspace, goalId, actionId, commandId]);
    expect(await scalar<number>("select count(*)::int from public.goals where id = $1", [goalId])).toBe(1);
    expect(await scalar<number>("select count(*)::int from public.actions where goal_id = $1", [goalId])).toBe(1);

    await database.query("insert into public.recurring_action_templates (id, workspace_id, title, starts_on, recurrence_rule) values ($1, $2, 'Przegląd', '2026-08-04', '{\"unit\":\"week\",\"interval\":1}'::jsonb)", [seriesId, workspace]);
    await database.query("select public.materialize_recurring_occurrence($1, $2, $3, '2026-08-04', $4)", [workspace, seriesId, occurrenceId, "80000000-0000-0000-0000-000000000097"]);
    await database.query("select public.materialize_recurring_occurrence($1, $2, $3, '2026-08-04', $4)", [workspace, seriesId, "80000000-0000-0000-0000-000000000014", "80000000-0000-0000-0000-000000000096"]);
    expect(await scalar<number>("select count(*)::int from public.actions where recurring_template_id = $1 and occurrence_date = '2026-08-04'", [seriesId])).toBe(1);
    expect(await scalar("select priority from public.actions where id = $1", [occurrenceId])).toBe("normal");
    await database.exec("reset role");
  });

  it("liczy bieżące podsumowanie w strefie Workspace i pomija archiwalnego rodzica", async () => {
    const user = "82000000-0000-0000-0000-000000000008";
    const activeGoalId = "82000000-0000-0000-0000-000000000010";
    const archivedGoalId = "82000000-0000-0000-0000-000000000011";
    const activeActionId = "82000000-0000-0000-0000-000000000012";
    const archivedActionId = "82000000-0000-0000-0000-000000000013";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $2::jsonb)", [user, '{"workspace_name":"Workspace Weekly"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $3, 'Aktywny Cel', 'Rezultat'), ($2, $3, 'Archiwalny Cel', 'Stary rezultat')", [activeGoalId, archivedGoalId, workspace]);
    await database.query("update public.goals set archived_at = now() where id = $1", [archivedGoalId]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title, status, completed_at) values ($1, $3, $4, 'Bieżące Działanie', 'completed', now()), ($2, $3, $5, 'Archiwalne Działanie', 'completed', now())", [activeActionId, archivedActionId, workspace, activeGoalId, archivedGoalId]);
    const summary = await scalar<{ completedActions: number; periodStart: string; periodEnd: string }>("select public.get_workspace_weekly_summary($1)::jsonb", [workspace]);
    expect(summary.completedActions).toBe(1);
    expect(summary.periodStart).toMatch(/^20\d\d-\d\d-\d\d$/);
    expect(summary.periodEnd).toMatch(/^20\d\d-\d\d-\d\d$/);
    await database.exec("reset role");
  });

  it("egzekwuje atomowe komendy UI/UX, wersje, RLS i prawdziwe typy capture", async () => {
    const user = "90000000-0000-0000-0000-000000000009";
    const otherUser = "91000000-0000-0000-0000-000000000009";
    const goalId = "90000000-0000-0000-0000-000000000010";
    const actionId = "90000000-0000-0000-0000-000000000011";
    const knowledgeId = "90000000-0000-0000-0000-000000000012";
    const decisionId = "90000000-0000-0000-0000-000000000016";
    const seriesId = "90000000-0000-0000-0000-000000000014";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [user, otherUser, '{"workspace_name":"Workspace I"}', '{"workspace_name":"Workspace J"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Cel', 'Rezultat')", [goalId, workspace]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title) values ($1, $2, $3, 'Krok')", [actionId, workspace, goalId]);

    const createdActionId = "90000000-0000-0000-0000-000000000013";
    const createActionCommand = "90000000-0000-0000-0000-000000000029";
    await database.query("select public.create_action_item($1, $2, $3, null, 'Drugi krok', '', null, false, $4)", [workspace, createdActionId, goalId, createActionCommand]);
    await database.query("select public.create_action_item($1, $2, $3, null, 'Zmieniona próba', '', null, false, $4)", [workspace, createdActionId, goalId, createActionCommand]);
    expect(await scalar<string>("select title from public.actions where id = $1", [createdActionId])).toBe("Drugi krok");
    const nextActionCommand = "90000000-0000-0000-0000-000000000030";
    await database.query("select public.set_next_action_checked($1, $2, $3)", [goalId, createdActionId, nextActionCommand]);
    await database.query("select public.set_next_action_checked($1, $2, $3)", [goalId, actionId, nextActionCommand]);
    expect(await scalar<string>("select id::text from public.actions where goal_id = $1 and is_next", [goalId])).toBe(createdActionId);
    const visibilityCommand = "90000000-0000-0000-0000-000000000031";
    await database.query("select public.set_goal_visibility_checked($1, 'archived', $2)", [goalId, visibilityCommand]);
    await database.query("select public.set_goal_visibility_checked($1, 'trashed', $2)", [goalId, visibilityCommand]);
    expect(await scalar<boolean>("select archived_at is not null and trashed_at is null from public.goals where id = $1", [goalId])).toBe(true);

    const seriesCommand = "90000000-0000-0000-0000-000000000032";
    const seriesData = JSON.stringify({ title: "Przegląd", detail: "Pierwsza wersja", goalId, timezone: "Europe/Warsaw", startsOn: "2026-08-06", rule: { unit: "week", interval: 1 }, missedPolicy: "skip_missed", checklist: [{ title: "Sprawdź" }] });
    await database.query("select public.create_recurring_action_template($1, $2, $3::jsonb, $4)", [workspace, seriesId, seriesData, seriesCommand]);
    await database.query("select public.create_recurring_action_template($1, $2, '{\"title\":\"Nie nadpisuj\",\"startsOn\":\"2026-08-07\",\"rule\":{\"unit\":\"day\",\"interval\":1}}'::jsonb, $3)", [workspace, seriesId, seriesCommand]);
    expect(await scalar<string>("select title from public.recurring_action_templates where id = $1", [seriesId])).toBe("Przegląd");
    const futureActionId = "90000000-0000-0000-0000-000000000015";
    await database.query("insert into public.actions (id, workspace_id, goal_id, recurring_template_id, occurrence_date, title) values ($1, $2, $3, $4, '2026-08-13', 'Stary tytuł')", [futureActionId, workspace, goalId, seriesId]);
    const updateSeriesCommand = "90000000-0000-0000-0000-000000000033";
    await database.query("select public.update_recurring_action_template($1, '{\"title\":\"Przegląd tygodnia\"}'::jsonb, true, '2026-08-06', $2)", [seriesId, updateSeriesCommand]);
    await database.query("select public.update_recurring_action_template($1, '{\"title\":\"Nie nadpisuj\"}'::jsonb, true, '2026-08-06', $2)", [seriesId, updateSeriesCommand]);
    expect(await scalar<string>("select title from public.actions where id = $1", [futureActionId])).toBe("Przegląd tygodnia");
    const seriesStatusCommand = "90000000-0000-0000-0000-000000000034";
    await database.query("select public.set_recurring_action_template_status($1, 'paused', $2)", [seriesId, seriesStatusCommand]);
    await database.query("select public.set_recurring_action_template_status($1, 'archived', $2)", [seriesId, seriesStatusCommand]);
    expect(await scalar<string>("select status from public.recurring_action_templates where id = $1", [seriesId])).toBe("paused");

    const actionCommand = "90000000-0000-0000-0000-000000000020";
    const checklist = JSON.stringify({ checklist: [{ id: "check-1", title: "Dowód", completed: true }] });
    await database.query("select public.update_action_checked($1, 1, $2::jsonb, $3)", [actionId, checklist, actionCommand]);
    await database.query("select public.update_action_checked($1, 1, $2::jsonb, $3)", [actionId, checklist, actionCommand]);
    expect(await scalar<number>("select version from public.actions where id = $1", [actionId])).toBe(2);
    await expect(database.query("select public.update_action_checked($1, 1, '{}'::jsonb, $2)", [actionId, "90000000-0000-0000-0000-000000000021"])).rejects.toThrow("action_version_conflict");
    const statusCommand = "90000000-0000-0000-0000-000000000028";
    await database.query("select public.set_action_status_checked($1, 'blocked', 'Czekam na dane', $2)", [actionId, statusCommand]);
    await database.query("select public.set_action_status_checked($1, 'completed', null, $2)", [actionId, statusCommand]);
    expect(await scalar<string>("select status from public.actions where id = $1", [actionId])).toBe("blocked");
    expect(await scalar<number>("select count(*)::int from public.progress_entries where action_id = $1", [actionId])).toBe(1);

    await database.query("select public.set_goal_outcome_status($1, 'achieved', null, $2, 'Cel osiągnięty.', $3)", [goalId, "90000000-0000-0000-0000-000000000022", "90000000-0000-0000-0000-000000000023"]);
    expect(await scalar<number>("select count(*)::int from public.progress_entries where goal_id = $1 and kind = 'decision'", [goalId])).toBe(1);

    const links = JSON.stringify([{ id: "90000000-0000-0000-0000-000000000024", goalId }]);
    const knowledgeCommand = "90000000-0000-0000-0000-000000000025";
    await expect(database.query("select public.create_knowledge_with_goal_links($1, $2, 'resource', 'Niebezpieczne źródło', 'Treść', 'javascript:alert(1)', $3::jsonb, 'reference', $4)", [workspace, knowledgeId, links, knowledgeCommand])).rejects.toThrow("invalid_knowledge_source_url");
    await database.query("select public.create_knowledge_with_goal_links($1, $2, 'note', 'Notatka', 'Treść', null, $3::jsonb, 'reference', $4)", [workspace, knowledgeId, links, knowledgeCommand]);
    await database.query("select public.create_knowledge_with_goal_links($1, $2, 'note', 'Inna nazwa', 'Treść', null, $3::jsonb, 'reference', $4)", [workspace, knowledgeId, links, knowledgeCommand]);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where knowledge_entity_id = $1", [knowledgeId])).toBe(1);
    const replacementLinks = JSON.stringify([]);
    const updateKnowledgeCommand = "90000000-0000-0000-0000-000000000027";
    await database.query("select public.update_knowledge_item($1, '{\"title\":\"Nowa notatka\"}'::jsonb, $2::jsonb, $3)", [knowledgeId, replacementLinks, updateKnowledgeCommand]);
    await database.query("select public.update_knowledge_item($1, '{\"title\":\"Powtórzona próba\"}'::jsonb, $2::jsonb, $3)", [knowledgeId, replacementLinks, updateKnowledgeCommand]);
    expect(await scalar<string>("select title from public.entities where id = $1", [knowledgeId])).toBe("Nowa notatka");
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where knowledge_entity_id = $1 and goal_id is not null", [knowledgeId])).toBe(0);

    const goalVersion = await scalar<number>("select version from public.goals where id = $1", [goalId]);
    await database.query("select public.update_goal_details_checked($1, $2, '{\"title\":\"Cel po kontroli\"}'::jsonb, $3)", [goalId, goalVersion, "90000000-0000-0000-0000-000000000037"]);
    await expect(database.query("select public.update_goal_details_checked($1, $2, '{\"title\":\"Stary szkic\"}'::jsonb, $3)", [goalId, goalVersion, "90000000-0000-0000-0000-000000000038"])).rejects.toThrow("goal_version_conflict");
    const knowledgeVersion = await scalar<number>("select version from public.entities where id = $1", [knowledgeId]);
    await database.query("select public.update_knowledge_item_checked($1, $2, '{\"title\":\"Wiedza po kontroli\"}'::jsonb, '[]'::jsonb, $3)", [knowledgeId, knowledgeVersion, "90000000-0000-0000-0000-000000000039"]);
    await expect(database.query("select public.update_knowledge_item_checked($1, $2, '{\"title\":\"Stary szkic\"}'::jsonb, '[]'::jsonb, $3)", [knowledgeId, knowledgeVersion, "90000000-0000-0000-0000-000000000040"])).rejects.toThrow("knowledge_version_conflict");
    const stableProgressId = "90000000-0000-0000-0000-000000000041";
    await database.query("select public.add_progress_checked($1, $2, $3, 'note', 'Stabilny wpis', null, null, $4)", [workspace, stableProgressId, goalId, stableProgressId]);
    await database.query("select public.add_progress_checked($1, $2, $3, 'note', 'Nie twórz duplikatu', null, null, $4)", [workspace, stableProgressId, goalId, stableProgressId]);
    expect(await scalar<number>("select count(*)::int from public.progress_entries where id = $1", [stableProgressId])).toBe(1);

    await database.query("select public.create_knowledge_with_goal_links($1, $2, 'decision', 'Wybieramy PostgreSQL', 'Uzasadnienie', null, '[]'::jsonb, 'decision', $3)", [workspace, decisionId, "90000000-0000-0000-0000-000000000036"]);
    await database.query("insert into public.knowledge_links (workspace_id, knowledge_entity_id, target_knowledge_entity_id, meaning) values ($1, $2, $3, 'material')", [workspace, knowledgeId, decisionId]);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where knowledge_entity_id = $1 and target_knowledge_entity_id = $2", [knowledgeId, decisionId])).toBe(1);
    await expect(database.query("insert into public.knowledge_links (workspace_id, knowledge_entity_id, target_knowledge_entity_id, meaning) values ($1, $2, $2, 'material')", [workspace, decisionId])).rejects.toThrow("knowledge_links_no_self_reference_check");

    await expect(database.query("insert into public.inbox_items (workspace_id, kind, raw_content) values ($1, 'voice', 'fałszywe nagranie')", [workspace])).rejects.toThrow("capture_asset_required");
    await expect(database.query("insert into public.inbox_items (workspace_id, kind, raw_content) values ($1, 'link', 'javascript:alert(1)')", [workspace])).rejects.toThrow("invalid_capture_url");

    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [otherUser]);
    await expect(database.query("select public.update_action_checked($1, 2, '{}'::jsonb, $2)", [actionId, "90000000-0000-0000-0000-000000000026"])).rejects.toThrow(/action_not_found|workspace_access_denied/);
    await database.exec("reset role");
  });

  it("zamyka bezpośredni zapis audytu i kolejki AI oraz waliduje trwałe URL-e", async () => {
    const user = "a1000000-0000-0000-0000-000000000001";
    const otherUser = "a2000000-0000-0000-0000-000000000002";
    const proposalId = "a1000000-0000-0000-0000-000000000010";
    const knowledgeId = "a1000000-0000-0000-0000-000000000011";
    const commandId = "a1000000-0000-0000-0000-000000000012";
    const approvalId = "a1000000-0000-0000-0000-000000000013";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [user, otherUser, '{"workspace_name":"Workspace Security"}', '{"workspace_name":"Other Security"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    const otherWorkspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [otherUser]);

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);

    await database.query("insert into public.ai_proposals (id, workspace_id, command_name, command_args, preview_diff, risk, expires_at) values ($1, $2, 'create_work_item', '{}', '{}', 'low', now() + interval '1 hour')", [proposalId, workspace]);
    await expect(database.query("update public.ai_proposals set status = 'approved' where id = $1", [proposalId])).rejects.toThrow();
    await expect(database.query("insert into public.ai_proposals (workspace_id, command_name, command_args, preview_diff, risk, status, expires_at) values ($1, 'create_work_item', '{}', '{}', 'low', 'approved', now() + interval '1 hour')", [workspace])).rejects.toThrow();
    await expect(database.query("insert into public.ai_executions (workspace_id, proposal_id, requested_by, idempotency_key) values ($1, $2, $3, $4)", [workspace, proposalId, user, commandId])).rejects.toThrow();
    await expect(database.query("insert into public.activity_events (workspace_id, actor_user_id, source, command_name, correlation_id) values ($1, $2, 'system', 'forged', $3)", [workspace, user, commandId])).rejects.toThrow();

    const executionId = await scalar<string>("select (public.approve_ai_proposal($1, $2)).id::text", [proposalId, approvalId]);
    expect(await scalar<string>("select status::text from public.ai_executions where id = $1", [executionId])).toBe("queued");
    expect(await scalar<string>("select status::text from public.ai_proposals where id = $1", [proposalId])).toBe("approved");

    await database.query("select public.create_knowledge_with_goal_links($1, $2, 'resource', 'Bezpieczne źródło', '', 'https://example.com', '[]'::jsonb, 'reference', $3)", [workspace, knowledgeId, commandId]);
    await expect(database.query("update public.knowledge_items set source_url = 'javascript:alert(1)' where entity_id = $1", [knowledgeId])).rejects.toThrow("knowledge_items_source_url_http_check");
    expect((await database.query("update public.knowledge_items set source_url = 'https://example.com/updated' where entity_id = $1 returning entity_id", [knowledgeId])).rows).toHaveLength(1);
    await database.exec("reset role");

    await expect(database.query("insert into public.ai_executions (workspace_id, proposal_id, requested_by, idempotency_key) values ($1, $2, $3, $4)", [otherWorkspace, proposalId, otherUser, "a2000000-0000-0000-0000-000000000099"])).rejects.toThrow("ai_executions_proposal_workspace_fkey");
  });

  it("izoluje kontekst triage AI i pozwala zapisać tylko przez istniejącą komendę", async () => {
    const user = "d1000000-0000-0000-0000-000000000001";
    const otherUser = "d2000000-0000-0000-0000-000000000002";
    const goalId = "d1000000-0000-0000-0000-000000000010";
    const captureKey = "d1000000-0000-0000-0000-000000000011";
    const actionId = "d1000000-0000-0000-0000-000000000012";
    const triageKey = "d1000000-0000-0000-0000-000000000013";
    const areaId = "d1000000-0000-0000-0000-000000000014";
    const knowledgeId = "d1000000-0000-0000-0000-000000000015";
    const linkId = "d1000000-0000-0000-0000-000000000016";
    const captureKey2 = "d1000000-0000-0000-0000-000000000017";
    const triageKey2 = "d1000000-0000-0000-0000-000000000018";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [user, otherUser, '{"workspace_name":"Workspace Inbox AI"}', '{"workspace_name":"Other Inbox AI"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    const otherWorkspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [otherUser]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    const inboxId = await scalar<string>("select (public.capture_item($1, 'Zrób budżet domowy', 'text', $2)).id::text", [workspace, captureKey]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Budżet domowy', 'Spokojne finanse')", [goalId, workspace]);
    const visibleContext = await database.query<{ value: unknown }>("select public.get_ai_inbox_triage_context($1, $2) as value", [workspace, inboxId]);
    expect(visibleContext.rows[0]?.value).toMatchObject({ workspaceId: workspace, inbox: { id: inboxId, status: "unprocessed" } });
    await expect(database.query("insert into public.ai_inbox_triage_proposals (workspace_id, created_by, inbox_item_id, source_snapshot_at, context_hash, prompt_version, schema_version, provider, model, proposal_json, cache_expires_at) values ($1, $2, $3, now(), repeat('a', 64), 1, 1, 'demo', 'demo', '{}', now())", [workspace, user, inboxId])).rejects.toThrow();
    const triageIntent = JSON.stringify({ kind: "action", actionId, title: "Policz wydatki", detail: "Zbierz liczby.", goalId, targetDate: "2026-09-01" });
    await database.query("select public.triage_inbox_intent($1, $2, $3::jsonb, $4)", [workspace, inboxId, triageIntent, triageKey]);
    expect(await scalar<string>("select scheduled_for::text from public.actions where id = $1", [actionId])).toBe("2026-09-01");
    await database.query("insert into public.areas (id, workspace_id, name) values ($1, $2, 'Projekt AI')", [areaId, workspace]);
    const inboxId2 = await scalar<string>("select (public.capture_item($1, 'Materiał do projektu', 'text', $2)).id::text", [workspace, captureKey2]);
    const knowledgeIntent = JSON.stringify({ kind: "knowledge", knowledgeId, linkId, knowledgeKind: "resource", title: "Materiał projektu", detail: "Opis", projectId: areaId });
    await database.query("select public.triage_inbox_intent($1, $2, $3::jsonb, $4)", [workspace, inboxId2, knowledgeIntent, triageKey2]);
    expect(await scalar<string>("select area_id::text from public.knowledge_links where id = $1", [linkId])).toBe(areaId);
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [otherUser]);
    const hiddenContext = await database.query<{ value: unknown }>("select public.get_ai_inbox_triage_context($1, $2) as value", [workspace, inboxId]);
    expect(hiddenContext.rows[0]?.value).toBeNull();
    expect(await scalar<number>("select count(*)::int from public.ai_inbox_triage_proposals where workspace_id = $1", [otherWorkspace])).toBe(0);
    await database.exec("reset role");
  });

  it("atomowo tworzy relacje Wiedzy i rezultat Działania z idempotencją oraz RLS", async () => {
    const user = "b1000000-0000-0000-0000-000000000001";
    const otherUser = "b2000000-0000-0000-0000-000000000002";
    const goalId = "b1000000-0000-0000-0000-000000000010";
    const actionId = "b1000000-0000-0000-0000-000000000011";
    const artifactId = "b1000000-0000-0000-0000-000000000012";
    const relationId = "b1000000-0000-0000-0000-000000000013";
    const createCommandId = "b1000000-0000-0000-0000-000000000014";
    const invalidId = "b1000000-0000-0000-0000-000000000015";
    const invalidCommandId = "b1000000-0000-0000-0000-000000000016";
    const resultActionId = "b1000000-0000-0000-0000-000000000017";
    const resultId = "b1000000-0000-0000-0000-000000000018";
    const resultLinkId = "b1000000-0000-0000-0000-000000000019";
    const progressId = "b1000000-0000-0000-0000-000000000020";
    const resultCommandId = "b1000000-0000-0000-0000-000000000021";
    const existingActionId = "b1000000-0000-0000-0000-000000000022";
    const existingLinkId = "b1000000-0000-0000-0000-000000000023";
    const existingCommandId = "b1000000-0000-0000-0000-000000000024";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [user, otherUser, '{"workspace_name":"Workspace Knowledge"}', '{"workspace_name":"Other Knowledge"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome) values ($1, $2, 'Cel Wiedzy', 'Rezultat')", [goalId, workspace]);
    await database.query("insert into public.actions (id, workspace_id, goal_id, title) values ($1, $2, $3, 'Akcja źródłowa'), ($4, $2, $3, 'Akcja z nowym rezultatem'), ($5, $2, $3, 'Akcja z istniejącym rezultatem')", [actionId, workspace, goalId, resultActionId, existingActionId]);

    const actionRelation = JSON.stringify([{ id: relationId, meaning: "result", target: { actionId } }]);
    expect(await scalar<string>("select public.create_knowledge_with_relations($1, $2, 'artifact', 'Kanoniczny rezultat', 'Treść', null, null, null, $3::jsonb, $4)::text", [workspace, artifactId, actionRelation, createCommandId])).toBe(artifactId);
    expect(await scalar<string>("select public.create_knowledge_with_relations($1, $2, 'artifact', 'Inny tytuł', 'Inna treść', null, null, null, $3::jsonb, $4)::text", [workspace, artifactId, actionRelation, createCommandId])).toBe(artifactId);
    expect(await scalar<string>("select title from public.entities where id = $1", [artifactId])).toBe("Kanoniczny rezultat");
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where knowledge_entity_id = $1 and meaning = 'result'", [artifactId])).toBe(1);

    await expect(database.query("select public.create_knowledge_with_relations($1, $2, 'note', 'Niedozwolona notatka', '', null, null, null, $3::jsonb, $4)", [workspace, invalidId, actionRelation, invalidCommandId])).rejects.toThrow("knowledge_result_requires_artifact");
    expect(await scalar<number>("select count(*)::int from public.entities where id = $1", [invalidId])).toBe(0);

    const newResultInput = JSON.stringify({ kind: "new", title: "Rezultat z RPC", detail: "Zapisany atomowo" });
    expect(await scalar<string>("select public.record_action_result($1, $2, $3::jsonb, $4, $5, $6, $7)::text", [workspace, resultActionId, newResultInput, resultId, resultLinkId, progressId, resultCommandId])).toBe(resultId);
    expect(await scalar<string>("select public.record_action_result($1, $2, '{\"kind\":\"new\",\"title\":\"Nie nadpisuj\",\"detail\":\"\"}'::jsonb, $3, $4, $5, $6)::text", [workspace, resultActionId, resultId, resultLinkId, progressId, resultCommandId])).toBe(resultId);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where action_id = $1 and meaning = 'result'", [resultActionId])).toBe(1);
    expect(await scalar<number>("select count(*)::int from public.progress_entries where action_id = $1 and knowledge_entity_id = $2 and kind = 'result'", [resultActionId, resultId])).toBe(1);

    const existingInput = JSON.stringify({ kind: "existing" });
    expect(await scalar<string>("select public.record_action_result($1, $2, $3::jsonb, $4, $5, null, $6)::text", [workspace, existingActionId, existingInput, artifactId, existingLinkId, existingCommandId])).toBe(artifactId);
    expect(await scalar<number>("select count(*)::int from public.knowledge_links where action_id = $1 and meaning = 'result'", [existingActionId])).toBe(1);

    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [otherUser]);
    await expect(database.query("select public.record_action_result($1, $2, '{\"kind\":\"new\",\"title\":\"Obcy\"}'::jsonb, $3, $4, null, $5)", [workspace, resultActionId, "b2000000-0000-0000-0000-000000000010", "b2000000-0000-0000-0000-000000000011", "b2000000-0000-0000-0000-000000000012"])).rejects.toThrow("workspace_access_denied");
    await database.exec("reset role");
  });

  it("buduje ograniczony kontekst AI i izoluje wyniki oraz feedback między Workspace", async () => {
    const user = "c1000000-0000-0000-0000-000000000001";
    const otherUser = "c2000000-0000-0000-0000-000000000002";
    const goalId = "c1000000-0000-0000-0000-000000000010";
    const runId = "c1000000-0000-0000-0000-000000000011";
    const reviewId = "c1000000-0000-0000-0000-000000000012";
    await database.query("insert into auth.users (id, raw_user_meta_data) values ($1, $3::jsonb), ($2, $4::jsonb)", [user, otherUser, '{"workspace_name":"Workspace AI"}', '{"workspace_name":"Other AI"}']);
    const workspace = await scalar<string>("select workspace_id::text from public.workspace_members where user_id = $1", [user]);
    await database.query("insert into public.goals (id, workspace_id, title, outcome, updated_at) values ($1, $2, 'Cel AI', 'Jawny rezultat', now() - interval '15 days')", [goalId, workspace]);

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    const context = await scalar<{ goals: Array<{ id: string; signals: Array<{ signalKey: string }> }> }>("select public.get_ai_goal_review_context($1, 28)", [workspace]);
    expect(context.goals).toHaveLength(1);
    expect(context.goals[0]?.signals.map((signal) => signal.signalKey)).toContain(`goal:${goalId}:missing-next-action`);
    expect(context.goals[0]?.signals.map((signal) => signal.signalKey)).toContain(`goal:${goalId}:missing-criteria`);
    await expect(database.query("insert into public.ai_runs (workspace_id,user_id,capability,provider,model,prompt_version,schema_version,status) values ($1,$2,'goal_portfolio_review','nvidia','model',1,1,'running')", [workspace, user])).rejects.toThrow();
    await database.exec("reset role");

    await database.query("insert into public.ai_runs (id,workspace_id,user_id,capability,provider,model,prompt_version,schema_version,status) values ($1,$2,$3,'goal_portfolio_review','nvidia','model',1,1,'succeeded')", [runId, workspace, user]);
    const reviewJson = JSON.stringify({ schemaVersion: 1, headline: "Kierunek", summary: "Podsumowanie", overallStatus: "attention", recommendations: [{ id: "rec-1", title: "Krok", reason: "Powód", suggestedNextStep: "Ruch", horizon: "now", confidence: "high", goalIds: [goalId], actionIds: [], signalKeys: [`goal:${goalId}:missing-next-action`] }], checks: [], goalAssessments: [] });
    await database.query("insert into public.ai_goal_reviews (id,workspace_id,created_by,run_id,period_start,period_end,source_snapshot_at,context_hash,prompt_version,schema_version,provider,model,review_json,analyzed_goal_ids,cache_expires_at) values ($1,$2,$3,$4,current_date-28,current_date,now(),repeat('a',64),1,1,'nvidia','model',$5::jsonb,array[$6::uuid],now()+interval '1 day')", [reviewId, workspace, user, runId, reviewJson, goalId]);

    await database.exec("set role authenticated");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    expect(await scalar<number>("select count(*)::int from public.ai_goal_reviews")).toBe(1);
    expect(await scalar<string>("select language from public.ai_goal_reviews where id = $1", [reviewId])).toBe("pl");
    expect(await scalar<number>("select count(*)::int from public.ai_goal_reviews where language = 'en'")).toBe(0);
    await database.query("select public.set_ai_goal_review_feedback($1,$2,'rec-1','helpful')", [workspace, reviewId]);
    await database.query("select public.set_ai_goal_review_feedback($1,$2,'rec-1','not_helpful')", [workspace, reviewId]);
    expect(await scalar<string>("select rating from public.ai_goal_review_feedback where review_id = $1", [reviewId])).toBe("not_helpful");
    await database.query("select set_config('request.jwt.claim.sub', $1, false)", [otherUser]);
    expect(await scalar<number>("select count(*)::int from public.ai_goal_reviews")).toBe(0);
    expect(await scalar<unknown>("select public.get_ai_goal_review_context($1, 28)", [workspace])).toBeNull();
    await expect(database.query("select public.set_ai_goal_review_feedback($1,$2,'rec-1','helpful')", [workspace, reviewId])).rejects.toThrow("workspace_not_available");
    await database.exec("reset role");
  });
});
