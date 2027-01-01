# Developer Command Center

**A personal workspace for managing projects and learning.** Capture an idea or link, turn it into a concrete next step, and keep resources, decisions, and outcomes with the project they belong to. When you return to your work, you can see what you've already done and what to do next.

[Run the demo locally](#demo-no-account-required) · [Explore features](#what-you-can-do) · [See the tech stack](#tech-stack)

![FinTrack API project with the next action highlighted, two follow-up tasks, and the linked action group.](docs/screenshots/project.png)

[Home on desktop](docs/screenshots/home.png) · [Home on mobile](docs/screenshots/home-mobile.png) · [Actions on mobile](docs/screenshots/actions-mobile.png)

## What you can do

| Feature | How it helps |
| --- | --- |
| **Quick Capture and Inbox** | Save text or a link in a single field. Come back later to turn it into an action, an action group, or a library entry. You can also defer or dismiss it. |
| **Projects and Action Groups** | Keep related actions and knowledge together in a project. Use a category for ongoing topics like performance, or a parent task for work with a specific outcome. |
| **Home and Actions** | See what’s planned for today, what’s overdue, and what you opened recently. Schedule an action, pin it to Home, record a blocker, or log the result when you finish. |
| **Knowledge and Reading Room** | Link notes, resources, decisions, outcomes, and investigations to projects and actions. Use the Reading Room project view to track a book’s reading status and keep notes linked to the source. |
| **Routines** | Schedule recurring work. Each occurrence becomes its own action, so you can complete or reschedule it independently of the series. |
| **Weekly Review and Planning** | Review results, blockers, and progress. Plan upcoming actions, save a weekly review, and revisit past weeks. Export a saved review to Markdown. |

The interface is available in English and Polish on desktop and mobile. You can install it as a progressive web app (PWA), search across projects, actions, and resources, restore items from Archive or Trash, and export your workspace data as JSON. With Web Push configured, you can opt in to reminders to return to your work.

### Optional AI assistance

Open **Inbox** at `/inbox`. Enter saves a thought and keeps the editor open. Shift+Enter inserts a line break. Paste a bulleted list to save separate entries. Mark an entry done to create a completed action, or save an idea under Someday / Maybe. [Set up iPhone Shortcuts](docs/inbox-ios.md) for capture from the share sheet.

The **Inbox Assistant** suggests what to do with a selected entry or a batch of up to 40 entries per model request. The batch preview and manual changes stay in this browser. You can analyze only new entries or rerun the analysis. You can accept, edit, or dismiss the suggestion. **AI Review** looks at progress across active action groups and suggests next steps. You start both features manually. In Supabase mode, server-side functions send the configured provider only the context needed to generate a response. The demo simulates responses locally.

To use your own assistant, open **Export context for AI** on a project, action group, or action. Edit a prompt template or leave the prompt blank for context alone. Choose sources and optionally omit checklists, criteria, knowledge content, or source URLs. Concise Markdown highlights the main item. Detailed Markdown adds related descriptions and checklists. Markdown with IDs adds internal references. JSON is also available. Check the preview before copying or downloading.

## Tech stack

| Layer | Technologies and their roles |
| --- | --- |
| **Frontend** | React 19 and TypeScript for the app, Vite 8 for development and builds, React Router for navigation, TanStack Query for fetching and caching data, and Tailwind CSS 4 and CSS for styling. |
| **PWA and local data** | `vite-plugin-pwa` and Workbox generate the manifest and service worker. Demo mode stores data in the browser using IndexedDB. Web Push delivers reminders in Supabase mode. |
| **Backend** | Managed Supabase provides authentication, PostgreSQL, the Data API, and RPC functions. Row-level security (RLS) policies isolate workspace data. |
| **Server-side functions** | Supabase Edge Functions (Deno) use the OpenAI API or NVIDIA API/NIM for AI Review and Inbox suggestions. Edge Functions also send Web Push reminders. |
| **Testing and deployment** | A pnpm workspace organizes the repository. ESLint, Vitest, and Testing Library cover linting and tests, with PGlite for isolated migration and RLS tests. GitHub Actions runs quality checks, and Vercel hosts the frontend. |

The browser connects to Supabase using a publishable key and the user’s session. AI provider keys are stored as Edge Function secrets.

## Run locally

You’ll need **Node.js 24** and **pnpm 10**. Run the commands from the repository root.

### Demo (no account required)

```bash
pnpm install --frozen-lockfile
VITE_DATA_BACKEND=demo pnpm dev
```

Open [localhost:5173](http://localhost:5173). The demo starts with sample projects, actions, and Inbox entries and stores changes in your browser. You can use it without signing in or configuring Supabase. The Inbox Assistant and AI Review simulate their responses locally without AI provider keys.

#### Try the demo workflow

1. Open **Inbox** and select the sample entry “Check query performance in the `/transactions` endpoint”.
2. Choose **Add action**, select **FinTrack API**, and save the action as “Inspect the `/transactions` query plan”.
3. Open **Projects** → **FinTrack API** to find your new action alongside the existing tasks.

![Inbox with the query performance entry selected and Add action suggested.](docs/screenshots/inbox.png)

### Supabase mode

1. Set up a Supabase project, apply the migrations, and create a user account. Follow the [Supabase setup guide](docs/deployment/managed-supabase.md).
2. Copy [`apps/web/.env.example`](apps/web/.env.example) to `apps/web/.env.local`. Set `VITE_DATA_BACKEND=supabase`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` for your project. Use only public configuration in `VITE_*` variables.
3. Run `pnpm install --frozen-lockfile` and `pnpm dev`, then sign in to the app.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test:coverage
VITE_DATA_BACKEND=demo pnpm build
pnpm performance:audit-ui
pnpm performance:report -- --baseline docs/performance/plan-06-baseline.json
```

Run `pnpm test` to skip the coverage report. Migration and RLS tests use a local PGlite instance. The checks are defined in the [CI workflow](.github/workflows/ci.yml).

## Repository layout

| Directory | Contents |
| --- | --- |
| [`apps/web`](apps/web) | PWA frontend, views, domain logic, and data repositories. |
| [`packages/ai-context`](packages/ai-context) | Shared types and logic for assembling context for a project, action group, or action. |
| [`supabase`](supabase) | PostgreSQL migrations, access policy tests, and Edge Functions. |
| [`docs`](docs) | Architecture decisions, UI documentation, audits, and deployment guides. |

[Product model](CONTEXT.md) · [Architecture decisions](docs/adr) · [Deploy to Vercel](docs/deployment/vercel.md) · [Set up reminders](docs/deployment/return-reminders.md) · [Security policy](SECURITY.md)
