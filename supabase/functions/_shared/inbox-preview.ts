// Only contact preselected publishers. No user-provided hosts or redirects.
const publishers = new Set(["www.youtube.com","github.com","developer.mozilla.org","www.postgresql.org","docs.spring.io","react.dev","en.wikipedia.org","pl.wikipedia.org"]);
export function previewAddress(content: string) {
  try {
    const url = new URL(content.trim().split(/\s/)[0]);
    if (url.protocol !== "https:" || url.port || url.username || url.password) return;
    if (url.hostname === "youtu.be" || url.hostname === "www.youtube.com" || url.hostname === "youtube.com") {
      const video = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
      if (!video || !/^[\w-]{11}$/.test(video)) return;
      return new URL("https://www.youtube.com/watch?v="+video);
    }
    if (!publishers.has(url.hostname) || url.search || url.pathname.length > 500) return;
    url.hash = "";
    return url;
  } catch { return; }
}

export function linkMetadata(html:string, url:URL) {
  const clean = (text: string) => text.replace(/&(?:amp|quot|#39);/gi, (entity) => {
    switch (entity.toLowerCase()) {
      case "&amp;": return "&";
      case "&quot;": return '"';
      case "&#39;": return "'";
      default: return entity;
    }
  }).trim().slice(0, 320);
  const fields = new Map<string,string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]{1,2048}>/gi)) {
    const attributes = new Map(Array.from(tag.matchAll(/\b(name|property|content)\s*=\s*(["'])(.*?)\2/gi),m => [m[1].toLowerCase(),m[3]] as const));
    const key = attributes.get("property") ?? attributes.get("name");
    if (key && attributes.has("content")) fields.set(key,clean(attributes.get("content")!));
  }
  let image: string | undefined;
  try {
    const candidate = new URL(fields.get("og:image") ?? "");
    if (candidate.protocol === "https:" && !candidate.username && !candidate.password && !candidate.port &&
        [url.hostname,"i.ytimg.com","opengraph.githubassets.com","upload.wikimedia.org"].includes(candidate.hostname)) image = candidate.href;
  } catch { /* No usable thumbnail */ }
  return {title:fields.get("og:title") || clean(html.match(/<title[^>]*>([^<]{1,512})<\/title>/i)?.[1] ?? ""),
    description:fields.get("og:description") || fields.get("description"),
    publisher:fields.get("og:site_name") || url.hostname, image};
}
