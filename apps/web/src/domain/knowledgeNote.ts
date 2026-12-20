export interface PreparedKnowledgeNote {
  title: string;
  detail: string;
}

const AUTO_TITLE_CODE_POINTS = 100;

export function prepareKnowledgeNote(content: string, optionalTitle = ""): PreparedKnowledgeNote {
  const detail = content.trim();
  if (!detail) throw new Error("knowledge_note_content_required");

  const manualTitle = optionalTitle.trim();
  if (manualTitle) return { title: manualTitle, detail };

  const firstLine = detail.split(/\r?\n/).find((line) => line.trim()) ?? "";
  const normalizedTitle = firstLine.trim().replace(/\s+/g, " ");
  const codePoints = Array.from(normalizedTitle);
  const title = codePoints.length > AUTO_TITLE_CODE_POINTS
    ? `${codePoints.slice(0, AUTO_TITLE_CODE_POINTS - 1).join("")}…`
    : normalizedTitle;
  if (!title) throw new Error("knowledge_note_content_required");
  return { title, detail };
}

export function knowledgeDisplayDetail({ title, detail }: PreparedKnowledgeNote) {
  const normalize = (text: string) => text.trim().replace(/\s+/g, " ");
  const heading = normalize(title);
  const body = detail.trimStart();
  if (normalize(body) === heading) return "";
  const split = body.indexOf("\n");
  return split >= 0 && normalize(body.slice(0, split)) === heading
    ? body.slice(split + 1).trimStart() : detail;
}

/** List summaries may omit the repeated prefix. The reader always keeps the complete note. */
export function knowledgeListExcerpt(note: PreparedKnowledgeNote) {
  const body = knowledgeDisplayDetail(note);
  if (!body || !note.title.endsWith("…")) return body;
  const prefix = note.title.slice(0, -1).trim().replace(/\s+/g, " ");
  return prefix && body.trimStart().replace(/\s+/g, " ").startsWith(prefix) ? "" : body;
}
