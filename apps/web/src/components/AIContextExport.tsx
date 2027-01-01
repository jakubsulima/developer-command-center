import { t } from "../i18n/language";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  buildContextBundle,
  renderContextMarkdown,
  contextLimits,
  type MarkdownFormat,
  type ContextRequest,
} from "../../../../packages/ai-context/src/index";
import { useStore } from "../app/useStore";
import { loadContextData } from "../data/aiContextRepository";
import { contextInputFromData } from "../domain/aiContext";
import { createSupabaseWorkspaceRepository } from "../data/supabaseWorkspaceRepository";
import { useAuth } from "../auth/useAuth";
import { ProjectSummary } from "./ProjectSummary";
import { Modal } from "./Modal";
import { Button } from "./ui";
const prompts = [
  [t("Własne polecenie"), ""],
  [
    t("Wybierz następny krok"),
    t(
      "Wybierz jedno działanie, które mogę zacząć teraz. Uzasadnij wybór, uwzględniając terminy i blokady. Podaj pierwszy krok i warunek ukończenia.",
    ),
  ],
  [
    t("Ułóż plan"),
    t(
      "Zaproponuj do pięciu kroków w kolejności wykonania. Przy każdym podaj oczekiwany wynik i zależności. Nie wymyślaj terminów.",
    ),
  ],
  [
    t("Wznów pracę"),
    t(
      "Podsumuj, co już ustalono, co pozostaje otwarte i od czego wznowić pracę. Uwzględnij najnowsze wpisy o postępie.",
    ),
  ],
  [
    t("Przeanalizuj blokady"),
    t(
      "Wskaż przeszkody i ich wpływ. Dla każdej zaproponuj sposób odblokowania. Oddziel potwierdzone blokady od możliwych ryzyk.",
    ),
  ],
  [
    t("Porównaj rozwiązania"),
    t(
      "Porównaj dostępne warianty w tabeli według korzyści, kosztów i ryzyka. Wskaż rekomendację i co mogłoby ją zmienić.",
    ),
  ],
  [
    t("Połącz notatki"),
    t(
      "Zbierz najważniejsze wnioski z materiałów. Przy każdym podaj tytuł źródła. Wskaż sprzeczności i pytania bez odpowiedzi.",
    ),
  ],
] as const;

export function AIContextExport({
  target,
  compact = false,
}: {
  target: ContextRequest["target"];
  compact?: boolean;
}) {
  const { user } = useAuth();
  const { state, mode } = useStore();
  const [open, setOpen] = useState(false);
  if (
    compact &&
    (import.meta.env.VITE_AI_PROJECT_SUMMARY === "false" ||
      (mode === "supabase" && import.meta.env.VITE_AI_PROJECT_SUMMARY !== "true"))
  )
    return null;
  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        {compact ? t("Przypomnij z AI") : t("Przekaż kontekst do AI")}
      </Button>
      <Modal open={open} title={t("Kontekst do AI")} onClose={() => setOpen(false)} className="ai-context-modal">
        {open ? (
          <AIContextPanel
            key={JSON.stringify([user?.id, state.workspaceId, target])}
            target={target}
            compact={compact}
          />
        ) : null}
      </Modal>
    </>
  );
}
function AIContextPanel({ target, compact = false }: { target: ContextRequest["target"]; compact?: boolean }) {
  const { state, mode } = useStore();
  const { user } = useAuth();
  const [preset, setPreset] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const intent = drafts[preset] ?? prompts[preset]![1];
  const [includeActions, setIncludeActions] = useState(true);
  const [fields, setFields] = useState({ lists: true, knowledgeText: true, urls: true });
  const [selection, setSelection] = useState<ContextRequest["selection"]>({
    includeProject: true,
    includeGoal: true,
    includeProgress: compact,
    includeKnowledge: compact,
    extraKnowledgeIds: [],
    excludedSourceIds: [],
  });
  const [excluded, setExcluded] = useState<string[]>([]);
  const [format, setFormat] = useState<MarkdownFormat | "json">("markdown");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [searchText, setSearchText] = useState("");
  const request = useMemo<ContextRequest>(
    () => ({ target: { type: target.type, id: target.id }, selection }),
    [selection, target.id, target.type],
  );
  const query = useQuery({
    queryKey: ["ai-context", mode, user?.id, state.workspaceId, target.type, target.id, selection],
    queryFn: () => loadContextData(state, mode, request),
    staleTime: 0,
  });
  const results = useQuery({
    queryKey: ["ai-context-knowledge-search", mode, user?.id, state.workspaceId, searchText],
    enabled: searchText.trim().length >= 2,
    queryFn: async () =>
      mode === "demo"
        ? state.knowledge
            .filter(
              (item) =>
                !item.archivedAt &&
                !item.trashedAt &&
                `${item.title} ${item.detail}`.toLocaleLowerCase().includes(searchText.trim().toLocaleLowerCase()),
            )
            .slice(0, 10)
            .map((item) => ({ id: item.id, title: item.title, type: "knowledge" }))
        : (await createSupabaseWorkspaceRepository().search(searchText, 20)).filter(
            (item) => item.type === "knowledge",
          ),
  });
  const { bundle, text, error, allSources } = useMemo(() => {
    if (!query.data || query.isError) return { text: "", allSources: [] };
    try {
      const data = includeActions ? query.data : { ...query.data, actions: [] };
      const input = contextInputFromData(data, request);
      const allSources = input.sections.map((section) => section.source);
      for (const section of input.sections) {
        // Only budget text that the chosen format will display.
        const brief = format === "markdown" && section !== input.sections[0];
        if (brief && section.type === "project") section.description = "";
        if (brief && section.type === "action") section.detail = "";
        if (brief && section.type === "goal" && request.target.type === "project") section.outcome = "";
        if (section.type === "knowledge") {
          if (!fields.urls) delete section.url;
          if (!fields.knowledgeText) section.detail = "";
        }
        if ((brief || !fields.lists) && section.type === "action") section.checklist = [];
        if ((brief || !fields.lists) && section.type === "goal") section.criteria = [];
      }
      const bundle = buildContextBundle(
        { ...request, intent, selection: { ...request.selection, excludedSourceIds: excluded } },
        input,
        new Date(query.dataUpdatedAt).toISOString(),
        t,
      );
      const text = format === "json" ? JSON.stringify(bundle, null, 2) : renderContextMarkdown(bundle, t, format);
      if (new TextEncoder().encode(text).byteLength > contextLimits.bytes)
        return { allSources, text: "", error: t("Pakiet przekracza limit 256 KiB. Zmniejsz wybór źródeł.") };
      return { bundle, text, allSources };
    } catch (cause) {
      return {
        text: "",
        error: cause instanceof Error ? cause.message : t("Nie udało się zbudować pakietu."),
        allSources: [],
      };
    }
  }, [query.data, query.isError, query.dataUpdatedAt, request, intent, excluded, format, includeActions, fields]);
  const partial =
    !includeActions ||
    excluded.length > 0 ||
    !selection.includeGoal ||
    !selection.includeKnowledge ||
    !selection.includeProgress;
  const download = () => {
    if (!text) return;
    const url = URL.createObjectURL(
      new Blob([text], { type: format !== "json" ? "text/markdown;charset=utf-8" : "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `command-${target.type}-${target.id}.${format !== "json" ? "md" : "json"}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="ai-context-body" data-modal-scroll-body onChange={() => setMessage("")}>
      <div className="ai-export-options">
        <div>
          <label className="field-label" htmlFor="ai-preset">
            {t("Cel rozmowy")}
          </label>
          <select id="ai-preset" value={preset} onChange={(event) => setPreset(Number(event.target.value))}>
            {prompts.map(([name], index) => (
              <option value={index} key={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="ai-context-format">
            Format
          </label>
          <select
            id="ai-context-format"
            value={format}
            onChange={(event) => setFormat(event.target.value as typeof format)}
          >
            <option value="markdown">{t("Markdown · skrót")}</option>
            <option value="details">{t("Markdown · ze szczegółami")}</option>
            <option value="full">{t("Markdown · z identyfikatorami")}</option>
            <option value="json">JSON</option>
          </select>
        </div>
      </div>
      <label className="field-label" htmlFor="ai-context-intent">
        {t("Co AI ma pomóc zrobić?")}
      </label>
      <textarea
        id="ai-context-intent"
        placeholder={t("Wpisz polecenie lub zostaw puste, aby przekazać sam kontekst.")}
        maxLength={contextLimits.intent}
        rows={3}
        value={intent}
        onChange={(event) => setDrafts({ ...drafts, [preset]: event.target.value })}
      />
      <fieldset>
        <legend>{t("Zakres źródeł")}</legend>
        {(
          [
            ["includeProject", t("Projekt")],
            ["includeGoal", t("Grupy działań")],
            ["includeActions", t("Działania")],
            ["includeProgress", t("Postęp")],
            ["includeKnowledge", t("Wiedza")],
          ] as const
        ).map(([key, label]) => (
          <label className="checkbox-field" key={key}>
            <input
              type="checkbox"
              checked={key === "includeActions" ? includeActions : selection[key]}
              disabled={
                (key === "includeProject" && target.type === "project") ||
                (key === "includeGoal" && target.type === "goal") ||
                (key === "includeActions" && target.type === "action")
              }
              onChange={(event) =>
                key === "includeActions"
                  ? setIncludeActions(event.target.checked)
                  : setSelection({ ...selection, [key]: event.target.checked })
              }
            />
            {label}
          </label>
        ))}
      </fieldset>
      <details>
        <summary>{t("Pola w eksporcie")}</summary>
        {(
          [
            ["lists", t("Listy kroków i kryteria")],
            ["knowledgeText", t("Treść materiałów z Wiedzy")],
            ["urls", t("Adresy źródeł z Wiedzy")],
          ] as const
        ).map(([key, label]) => (
          <label className="checkbox-field" key={key}>
            <input
              type="checkbox"
              checked={fields[key]}
              disabled={key !== "lists" && !selection.includeKnowledge}
              onChange={(event) => setFields({ ...fields, [key]: event.target.checked })}
            />
            {label}
          </label>
        ))}
        {format === "markdown" && (
          <p>
            {t(
              "Skrót pokazuje listy i kryteria tylko dla głównego elementu. Aby zobaczyć wszystkie, wybierz Markdown ze szczegółami.",
            )}
          </p>
        )}
      </details>
      {selection.includeKnowledge ? (
        <details>
          <summary>
            {t("Dodaj inne źródło z Biblioteki (")}
            {selection.extraKnowledgeIds.length}/10)
          </summary>
          <label htmlFor="ai-context-search">{t("Tytuł lub treść")}</label>
          <div className="button-row">
            <input id="ai-context-search" value={search} onChange={(event) => setSearch(event.target.value)} />
            <Button onClick={() => setSearchText(search)}>{t("Szukaj")}</Button>
          </div>
          {results.isError ? (
            <p role="alert">
              {t("Nie udało się wyszukać źródeł.")}{" "}
              <Button onClick={() => void results.refetch()}>{t("Ponów")}</Button>
            </p>
          ) : null}
          {results.data?.map((item) => (
            <label className="checkbox-field" key={item.id}>
              <input
                type="checkbox"
                checked={selection.extraKnowledgeIds.includes(item.id)}
                disabled={
                  selection.extraKnowledgeIds.length >= 10 && !selection.extraKnowledgeIds.includes(item.id)
                }
                onChange={(event) =>
                  setSelection((current) => ({
                    ...current,
                    extraKnowledgeIds: event.target.checked
                      ? [...current.extraKnowledgeIds, item.id]
                      : current.extraKnowledgeIds.filter((id) => id !== item.id),
                  }))
                }
              />
              {item.title}
            </label>
          ))}
        </details>
      ) : null}
      {query.isPending ? <p role="status">{t("Wczytywanie aktualnych źródeł…")}</p> : null}
      {query.isError ? (
        <p role="alert">
          {query.error.message} <Button onClick={() => void query.refetch()}>{t("Spróbuj ponownie")}</Button>
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {allSources.length > 0 ? (
        <details>
          <summary>
            {t("Źródła pakietu (")}
            {bundle?.sources.length ?? allSources.filter((source) => !excluded.includes(source.key)).length})
          </summary>
          {allSources.map((source) => (
            <label className="checkbox-field" key={source.key}>
              <input
                type="checkbox"
                disabled={source.key === `${target.type}:${target.id}`}
                checked={!excluded.includes(source.key)}
                onChange={(event) =>
                  setExcluded((current) =>
                    event.target.checked ? current.filter((key) => key !== source.key) : [...current, source.key],
                  )
                }
              />
              {source.type === "progress"
                ? query.data?.progressEntries.find((entry) => entry.id === source.id)?.content.slice(0, 100)
                : source.title}
            </label>
          ))}
        </details>
      ) : null}
      {bundle && !error ? (
        <>
          <p role="status">
            {bundle.completeness === "limited"
              ? t("Pakiet ograniczony — sprawdź pominięcia w podglądzie.")
              : t("Kompletny pakiet w wybranym zakresie.")}
          </p>
          <div className="ai-export-caption">
            <label className="field-label" htmlFor="ai-context-preview">
              {t("Podgląd finalnej treści")}
            </label>
            <span className="ai-export-count">{t("Znaki: {0}", text.length)}</span>
          </div>
          <textarea id="ai-context-preview" className="ai-context-preview" readOnly rows={10} value={text} />
          <div className="button-row">
            <Button
              disabled={!text || query.isFetching}
              onClick={() =>
                void (async () => {
                  try {
                    if (!navigator.clipboard) throw new Error("clipboard_unavailable");
                    await navigator.clipboard.writeText(text);
                    setMessage(t("Skopiowano pakiet."));
                  } catch {
                    setMessage(t("Schowek jest niedostępny. Pobierz plik lub zaznacz treść podglądu."));
                  }
                })()
              }
            >
              {t("Kopiuj")}
            </Button>
            <Button disabled={!text || query.isFetching} onClick={download}>
              {t("Pobierz plik")}
            </Button>
            <Button variant="ghost" onClick={() => void query.refetch()}>
              {t("Odśwież źródła")}
            </Button>
          </div>
        </>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {target.type === "project" &&
        bundle &&
        query.data &&
        !query.isError &&
        !query.isFetching &&
        (!fields.knowledgeText && bundle.sources.some((source) => source.type === "knowledge") ? (
          <p>{t("Podsumowanie AI wymaga treści materiałów. Włącz ją w polach eksportu lub odznacz Wiedzę.")}</p>
        ) : selection.includeKnowledge && selection.extraKnowledgeIds.length ? (
          <p>{t("Odznacz dodatkowe źródła spoza Projektu, aby podsumować.")}</p>
        ) : (
          <ProjectSummary
            compact={compact}
            key={JSON.stringify([query.dataUpdatedAt, bundle.sources.map((s) => s.key), selection])}
            data={query.data}
            bundle={bundle}
            partial={partial}
          />
        ))}
    </div>
  );
}
