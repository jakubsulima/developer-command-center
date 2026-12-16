import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.3";
import { corsHeaders,jsonResponse } from "../_shared/http.ts";
import { linkMetadata,previewAddress } from "../_shared/inbox-preview.ts";

Deno.serve(async (req:Request) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:corsHeaders});
  const authorization = req.headers.get("authorization");
  if (req.method !== "POST" || !authorization) return jsonResponse({},401);
  try {
    const {id} = await req.json();
    if (typeof id !== "string") return jsonResponse({},400);
    const client = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{
      global:{headers:{Authorization:authorization}},auth:{persistSession:false}
    });
    const {data} = await client.from("inbox_items").select("raw_content").eq("id",id).eq("status","unprocessed").maybeSingle();
    const url = data && previewAddress(data.raw_content);
    if (!url) return jsonResponse({},200);
    const response = await fetch(url,{redirect:"error",signal:AbortSignal.timeout(4500),headers:{Accept:"text/html"}});
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html") || !response.body) return jsonResponse({},200);
    const decoder = new TextDecoder();
    let html = "";
    for await (const chunk of response.body) {
      html += decoder.decode(chunk,{stream:true});
      if (html.length > 192000 || /<\/head>/i.test(html)) break;
    }
    return jsonResponse(linkMetadata(html,url),200);
  } catch { return jsonResponse({},200); }
});
