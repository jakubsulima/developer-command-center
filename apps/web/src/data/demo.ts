import { language, t, translate, type Language } from "../i18n/language";
import { ensureGoalModel, migrateLegacyWorkspaceState } from "../domain/goals";
import type { AppState } from "../domain/types";
import { DEFAULT_AI_REVIEW_SETTINGS } from "../domain/aiReviewSettings";

function createDemoState(language: Language): AppState {
  const t = (source: string) => translate(language, source);
  return {
    aiReviewSettings: { ...DEFAULT_AI_REVIEW_SETTINGS },
    projectCategories: [{ id: "category-work", name: t("Praca"), color: "#60a5fa" }, { id: "category-learning", name: t("Nauka"), color: "#a78bfa" }, { id: "category-personal", name: t("Projekty osobiste"), color: "#34d399" }, { id: "category-ai", name: "AI", color: "#fbbf24" }, { id: "category-reading", name: t("Czytanie"), color: "#f472b6", defaultPreset: "reading" }],
    workspaceTimezone: "Europe/Warsaw",
    areas: [{ id: "area-finanse", name: t("Finanse"), description: t("Budżet, rachunki i decyzje finansowe"), color: "#60a5fa", visibility: "active", createdAt: "2026-07-01T08:00:00.000Z", updatedAt: "2026-07-01T08:00:00.000Z" }, { id: "area-reading", categoryIds: ["category-reading"], preset: "reading", name: t("Czytelnia: architektura"), description: t("Książki o projektowaniu systemów i pracy z danymi"), color: "#f472b6", visibility: "active", createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }],
    goalTemplates: [],
    goals: [{ id: "goal-budget", title: t("Zbudować spokojny budżet domowy"), outcome: t("Co miesiąc wiem, ile mogę bezpiecznie wydać i odłożyć"), kind: "personal", status: "active", visibility: "active", priority: "normal", areaId: "area-finanse", createdAt: "2026-07-15T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }],
    goalCriteria: [{ id: "criterion-budget", goalId: "goal-budget", title: t("Budżet obejmuje stałe koszty i oszczędności"), completed: false }],
    actions: [
      { id: "action-budget-today", version: 1, goalId: "goal-budget", areaId: "area-finanse", title: t("Spisać stałe koszty"), detail: t("Rachunki, subskrypcje i raty"), status: "ready", position: 0, isNext: true, pinnedToToday: true, checklist: [], createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" },
      { id: "action-budget-overdue", version: 1, goalId: "goal-budget", areaId: "area-finanse", title: t("Pobrać historię transakcji"), detail: t("Ostatnie trzy miesiące"), status: "ready", position: 1, isNext: false, pinnedToToday: false, scheduledFor: "2026-08-01", checklist: [], createdAt: "2026-07-28T08:00:00.000Z", updatedAt: "2026-07-28T08:00:00.000Z" },
      { id: "action-budget-upcoming", version: 1, goalId: "goal-budget", areaId: "area-finanse", title: t("Ustalić kwotę automatycznego przelewu"), detail: "", status: "ready", position: 2, isNext: false, pinnedToToday: false, scheduledFor: "2026-08-10", checklist: [], createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }
    ],
    progressEntries: [{ id: "progress-budget-1", goalId: "goal-budget", kind: "decision", content: t("Budżet prowadzę miesięcznie, bez dziennych limitów."), createdAt: "2026-08-01T18:00:00.000Z" }],
    recurringActionTemplates: [{ id: "series-budget", title: t("Przegląd budżetu"), detail: t("Sprawdź wydatki i zaplanuj przelewy"), goalId: "goal-budget", areaId: "area-finanse", timezone: "Europe/Warsaw", startsOn: "2026-08-04", rule: { unit: "week", interval: 1, weekdays: [2] }, missedPolicy: "skip_missed", status: "active", checklist: [{ title: t("Sprawdź saldo") }, { title: t("Zapisz jedną decyzję") }], skippedOccurrenceCount: 0, createdAt: "2026-08-01T08:00:00.000Z", updatedAt: "2026-08-01T08:00:00.000Z" }],
    knowledgeLinks: [
      { id: "link-budget-knowledge", knowledgeItemId: "know-3", goalId: "goal-budget", meaning: "material", createdAt: "2026-08-01T08:00:00.000Z" },
      { id: "link-reading-book-project", knowledgeItemId: "know-book", areaId: "area-reading", meaning: "material", createdAt: "2026-08-01T08:00:00.000Z" },
      { id: "link-reading-note-book", knowledgeItemId: "know-book-note", targetKnowledgeItemId: "know-book", meaning: "source", createdAt: "2026-08-01T08:00:00.000Z" },
      { id: "link-reading-note-project", knowledgeItemId: "know-book-note", areaId: "area-reading", meaning: "reference", createdAt: "2026-08-01T08:00:00.000Z" }
    ],
    projects: [
      {
        id: "fintrack-api",
        name: "FinTrack API",
        initials: "FT",
        color: "violet",
        technology: "Node.js, TypeScript",
        outcome: t("Niezawodne API do zarządzania finansami osobistymi"),
        status: "W trakcie",
        commitmentStatus: "active",
        nextStep: t("Zaprojektuj model danych transakcji"),
        primary: true,
        effortBudgetMinutes: 540,
        usedMinutes: 235,
        requirements: [
          { id: "req-1", title: t("Transakcja należy do jednego konta"), status: "validated" },
          { id: "req-2", title: t("Kategorie wspierają strukturę wielopoziomową"), status: "accepted" },
          { id: "req-3", title: t("Kwoty zachowują precyzję księgową"), status: "accepted" }
        ],
        workItems: [
          { id: "wi-model", title: t("Zaprojektuj encje i relacje dla transakcji"), detail: t("Utwórz diagram ERD i zdefiniuj kluczowe pola."), completed: false },
          { id: "wi-erd", title: t("Zweryfikuj diagram ERD"), detail: t("Sprawdź normalizację i ograniczenia integralności."), completed: false },
          { id: "wi-migration", title: t("Przygotuj migrację"), detail: t("Dodaj tabele i polityki dostępu."), completed: false }
        ]
      },
      {
        id: "portfolio-v2",
        name: "Portfolio v2",
        initials: "PA",
        color: "orange",
        technology: "Next.js, Tailwind",
        outcome: t("Nowa wersja portfolio z case studies i blogiem"),
        status: "Zagrożony",
        commitmentStatus: "active",
        nextStep: t("Dokończ sekcję case studies"),
        blocker: t("Brakujące treści od designu"),
        primary: false,
        effortBudgetMinutes: 360,
        usedMinutes: 188,
        requirements: [
          { id: "req-p1", title: t("Dwa kompletne case studies"), status: "accepted" },
          { id: "req-p2", title: t("Wynik Lighthouse powyżej 90"), status: "proposed" }
        ],
        workItems: [
          { id: "wi-cases", title: t("Dokończ sekcję case studies"), detail: t("Uzupełnij rezultaty i obrazy projektu FinTrack."), completed: false }
        ]
      },
      {
        id: "learnbridge",
        name: "LearnBridge",
        initials: "LB",
        color: "amber",
        technology: "React Native, Expo",
        outcome: t("Aplikacja do nauki z powtórkami opartymi na dowodach"),
        status: "Gotowy do decyzji",
        commitmentStatus: "active",
        nextStep: t("Zdecyduj o MVP i kluczowych funkcjach"),
        blocker: t("Decyzja produktowa w toku"),
        primary: false,
        usedMinutes: 72,
        requirements: [
          { id: "req-l1", title: t("Powtórki wynikają z luk w dowodach"), status: "proposed" }
        ],
        workItems: [
          { id: "wi-mvp", title: t("Zdecyduj o zakresie MVP"), detail: t("Wybierz jedną pętlę nauki do walidacji."), completed: false }
        ]
      }
    ],
    checkpoints: [
      {
        id: "cp-1",
        projectId: "fintrack-api",
        title: t("ERD: Transactions — wersja robocza"),
        currentState: t("Wybrana struktura wiele-do-wielu dla kategorii; relacja konta jest gotowa."),
        nextAction: t("Zaimplementuj repozytoria dla Transactions"),
        branch: "feat/transactions-model",
        file: "src/db/schema.ts",
        createdAt: "2026-08-01T07:10:00.000Z"
      },
      {
        id: "cp-2",
        projectId: "portfolio-v2",
        title: t("Case study — komponent gotowy do treści"),
        currentState: t("Layout działa na desktopie; mobile wymaga korekty obrazów."),
        nextAction: t("Dokończ komponent CaseStudy"),
        branch: "main",
        file: "components/CaseStudy.tsx",
        createdAt: "2026-07-31T14:45:00.000Z"
      },
      {
        id: "cp-3",
        projectId: "learnbridge",
        title: t("Aktualizacja zależności"),
        currentState: t("Expo uruchamia się po aktualizacji, testy przechodzą."),
        nextAction: t("Zweryfikuj zależności i build"),
        branch: "chore/update-deps",
        file: "package.json",
        createdAt: "2026-07-30T12:15:00.000Z"
      }
    ],
    inbox: [
      { id: "in-1", kind: "text", content: t("Sprawdzić wydajność zapytań w endpointzie /transactions"), createdAt: "2026-08-01T07:42:00.000Z", status: "unprocessed" },
      { id: "in-2", kind: "link", content: "https://www.postgresql.org/docs/current/erd.html", createdAt: "2026-08-01T07:15:00.000Z", status: "unprocessed" },
      { id: "in-3", kind: "file", content: t("Diagram ERD — szkic v1"), createdAt: "2026-08-01T06:58:00.000Z", status: "unprocessed" }
    ],
    evidence: [
      { id: "ev-1", learningGoalId: "goal-ts-modeling", title: t("Ukończone ćwiczenie"), detail: t("Modelowanie relacji 1:N i N:M"), result: "supports", assessmentMethod: "self_review", accepted: true, createdAt: "2026-07-31T12:00:00.000Z" },
      { id: "ev-2", learningGoalId: "goal-ts-modeling", title: t("Przejrzany artefakt"), detail: t("Diagram ERD — Transactions v1"), result: "supports", assessmentMethod: "human_feedback", accepted: true, createdAt: "2026-07-30T15:00:00.000Z" },
      { id: "ev-3", learningGoalId: "goal-ts-modeling", title: t("Zidentyfikowana luka wiedzy"), detail: t("Optymalizacja zapytań SQL: JOIN i INDEX"), result: "reveals_gap", assessmentMethod: "self_review", accepted: true, createdAt: "2026-07-29T09:00:00.000Z" }
    ],
    learningGoals: [{ id: "goal-ts-modeling", title: t("Projektuj skalowalne modele danych"), criterion: t("Zaprojektuj i obroń model dla realnego systemu"), status: "shaped", skills: ["TypeScript Architecture", "PostgreSQL"] }],
    knowledge: [
      { id: "know-1", type: "artifact", title: t("Diagram ERD — Transactions v1"), detail: t("Diagram relacji dla transakcji w FinTrack API"), updatedAt: "2026-08-01T08:00:00.000Z" },
      { id: "know-2", type: "decision", title: t("Typ danych dla kwot pieniężnych"), detail: t("DECIMAL(18,2) zamiast float • 2 źródła") },
      { id: "know-3", type: "resource", title: "PostgreSQL: constraints and normalization", detail: t("Dokumentacja źródłowa • użyte w 2 projektach") },
      { id: "know-book", type: "resource", title: "Designing Data-Intensive Applications", detail: t("Notatki i zastosowania z książki"), resourceFormat: "book", resourceAuthor: "Martin Kleppmann", readingStatus: "reading" },
      { id: "know-book-note", type: "note", title: t("Replikacja a dostępność"), detail: t("Replikacja zwiększa dostępność odczytu, ale wymaga jawnej decyzji o spójności i tolerancji opóźnień.") },
      { id: "know-4", type: "note", title: t("Wzorce modelowania transakcji"), detail: t("Notatka robocza • 4 powiązania") }
    ],
    reviews: [],
    aiProposals: [{ id: "ai-proposal-demo", command: "triage_inbox", preview: t("Dodaj pierwszy Inbox Item do Primary Project jako Work Item"), sources: ["in-1"], risk: "low", expectedVersions: {}, expiresAt: "2099-08-02T12:00:00.000Z", status: "pending" }],
    aiExecutions: [],
    focusSessions: [],
    focus: {
      running: false,
      elapsedBeforeStart: 0,
      projectId: "fintrack-api",
      workItemId: "wi-model",
      scratchpad: t("Encje: User, Account, Transaction, Category.\nRelacje: User (1) — (N) Account, Account (1) — (N) Transaction.")
    },
    aiProposal: "pending"
  };
}

const polishDemo = createDemoState("pl");
const englishDemo = createDemoState("en");
export const demoState = language === "en" ? englishDemo : polishDemo;

const demoProjectIds = new Set(polishDemo.projects.map(({ id }) => id));
const demoLearningIds = new Set(polishDemo.learningGoals.map(({ id }) => id));
const demoExampleTimestamp = "2026-08-01T08:00:00.000Z";

/** Only fixture aggregates become current demo records. Other legacy data remains historical. */
function projectDemoWorkspace(state: AppState): AppState {
  const projects = state.projects.filter(({ id }) => demoProjectIds.has(id));
  const learningGoals = state.learningGoals.filter(({ id }) => demoLearningIds.has(id));
  const projected = ensureGoalModel({ ...state, projects, learningGoals });
  const projectIds = new Set(projects.map(({ id }) => id));
  const goalIds = new Set([...projectIds, ...learningGoals.map(({ id }) => id)]);
  const actionIds = new Set(projects.flatMap(({ workItems }) => workItems.map(({ id }) => id)));
  const criterionIds = new Set(projects.flatMap(({ requirements }) => requirements.map(({ id }) => id)));
  learningGoals.forEach(({ id }) => criterionIds.add(`${id}-criterion`));

  return migrateLegacyWorkspaceState({
    ...projected,
    projects: state.projects,
    learningGoals: state.learningGoals,
    knowledge: projected.knowledge.map((item) => item.id === "know-1"
      && ["Diagram ERD — Transactions v1", translate("en", "Diagram ERD — Transactions v1")].includes(item.title)
      && ["FinTrack API • zaktualizowano wczoraj", translate("en", "FinTrack API • zaktualizowano wczoraj")].includes(item.detail)
      ? { ...item, detail: t("Diagram relacji dla transakcji w FinTrack API"), updatedAt: item.updatedAt ?? demoExampleTimestamp }
      : item),
    areas: projected.areas.map((area) => projectIds.has(area.id) && area.createdAt === new Date(0).toISOString()
      ? { ...area, createdAt: demoExampleTimestamp, updatedAt: area.updatedAt === area.createdAt ? demoExampleTimestamp : area.updatedAt }
      : area),
    goals: projected.goals.map((goal) => goalIds.has(goal.id) ? { ...goal, legacySource: undefined } : goal),
    actions: projected.actions.map((action) => actionIds.has(action.id) ? { ...action, legacySourceId: undefined } : action),
    goalCriteria: projected.goalCriteria.map((criterion) => criterionIds.has(criterion.id) ? { ...criterion, legacySourceId: undefined } : criterion)
  });
}

const fixtureCollections = [
  "projectCategories", "areas", "goals", "goalCriteria", "actions", "progressEntries",
  "recurringActionTemplates", "projects", "checkpoints", "inbox", "evidence", "learningGoals", "knowledge", "aiProposals",
] as const;

const storedExamples = (() => {
  const polish = projectDemoWorkspace(polishDemo);
  const english = projectDemoWorkspace(englishDemo);
  return fixtureCollections.map(collection => {
    const englishById = new Map((english[collection] ?? []).map(item => [item.id, item]));
    const examples = new Map((polish[collection] ?? []).map(item => [item.id, { polish: item, english: englishById.get(item.id) }]));
    return { collection, examples };
  });
})();

function localizeFixture<T>(value: T, polish: unknown, english: unknown): T {
  if (typeof value === "string" && typeof polish === "string" && typeof english === "string") {
    return value === polish || value === english ? (language === "en" ? english : polish) as T : value;
  }
  if (Array.isArray(value) && Array.isArray(polish) && Array.isArray(english)) {
    if (value.length !== polish.length || polish.length !== english.length) return value;
    return value.map((item, index) => {
      const expected = polish[index];
      if (item?.id !== expected?.id) return item;
      return localizeFixture(item, expected, english[index]);
    }) as T;
  }
  if (!value || !polish || !english || typeof value !== "object" || typeof polish !== "object" || typeof english !== "object") return value;
  const source = polish as Record<string, unknown>;
  const target = english as Record<string, unknown>;
  return Object.fromEntries(Object.entries(value).map(([field, content]) => [
    field, localizeFixture(content, source[field], target[field]),
  ])) as T;
}

/** Update only unedited example values, including examples saved before language selection was added. */
export function normalizeDemoWorkspace(state: AppState): AppState {
  const projected = projectDemoWorkspace(state);
  return {
    ...projected,
    ...Object.fromEntries(storedExamples.map(({ collection, examples }) => [
      collection,
      projected[collection]?.map(item => {
        const fixture = examples.get(item.id);
        return fixture ? localizeFixture(item, fixture.polish, fixture.english) : item;
      }),
    ])),
  };
}
