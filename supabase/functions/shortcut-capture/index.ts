import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { shortcutRequestId } from "../_shared/shortcut-request.ts";
import { createClient } from "npm:@supabase/supabase-js@2.112.3";

Deno.serve(async (request: Request) => {
  const fail = (status: number) => Response.json({saved:false}, {status});
  if (request.method !== "POST") return fail(405);
  const token = request.headers.get("x-capture-key");
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return fail(401);
  if (Number(request.headers.get("content-length")) > 100000) return fail(413);
  try {
    const {id,content} = await request.json();
    if (typeof id !== "string" || !/^[a-zA-Z0-9._-]{8,128}$/.test(id)
        || typeof content !== "string" || !content.trim() || content.length > 16000) return fail(400);
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
    const key = Deno.env.get("SUPABASE_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
    const client = createClient(Deno.env.get("SUPABASE_URL")!,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error} = await client.rpc("shortcut_capture",{
      digest_hex:Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,"0")).join(""),
      content,request_id:await shortcutRequestId(id)
    });
    if (error) return fail(503);
    return data === true ? Response.json({saved:true,id}) : fail(403);
  } catch { return fail(400); }
});
