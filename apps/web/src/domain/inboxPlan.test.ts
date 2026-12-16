import {expect, it} from "vitest";
import {parsePlan} from "../../../../supabase/functions/_shared/ai/inbox-plan";
import {linkMetadata,previewAddress} from "../../../../supabase/functions/_shared/inbox-preview";
import {captureList} from "./capture";
import {destinations} from "./inboxPlan";
import {emptyState} from "../data/empty";

const row = {id:"x",title:"Book",choice:"action" as const,project:"",group:"",duplicate:"",reason:"",detail:""};
it("accepts exactly one suggestion per requested item and only known duplicates", () => {
  expect(parsePlan({items:[row]},["x"],[])).toEqual([row]);
  expect(() => parsePlan({items:[row,row]},["x","y"],[])).toThrow();
  expect(() => parsePlan({items:[{...row,choice:"merge",duplicate:"a"}]},["x"],[])).toThrow();
  expect(destinations(emptyState,row).ambiguous).toBe(false);
});
it("never splits ordinary paragraphs or mixed content into tasks", () => {
  expect(captureList("Początek\n- Druga linia")).toEqual([]);
  expect(captureList("1. Jeden\n2. Dwa")).toEqual(["Jeden","Dwa"]);
});
it("previews only supported publisher URLs and keeps comments out of requests", () => {
  expect(previewAddress("https://example.com/test")).toBeUndefined();
  expect(previewAddress("https://github.com/account?token=private")).toBeUndefined();
  const target = previewAddress("https://react.dev/learn\nMoja notatka")!;
  expect(target.href).toBe("https://react.dev/learn");
  expect(linkMetadata('<meta content="A &amp; B" property="og:title"><meta property="og:image" content="https://example.com/p.png">',target)).toMatchObject({title:"A & B",image:undefined});
});

it("decodes HTML entities in link previews exactly once", () => {
  const html = `<title>&amp;quot; &amp;#39; &amp;amp;</title>
    <meta property="og:description" content="&QUOT;A&#39; &amp; B &amp;quot;">`;
  expect(linkMetadata(html, new URL("https://react.dev/"))).toMatchObject({
    title: "&quot; &#39; &amp;",
    description: `"A' & B &quot;`
  });
});

it("derives the same request ID when iOS replays a queued file", async () => {
  const {shortcutRequestId} = await import("../../../../supabase/functions/_shared/shortcut-request");
  const name = "20261216110214101-12345678.txt";
  expect(await shortcutRequestId(name)).toMatch(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  expect(await shortcutRequestId(name)).toBe(await shortcutRequestId(name));
  expect(await shortcutRequestId(name)).not.toBe(await shortcutRequestId("20261216110214102-12345678.txt"));
});
