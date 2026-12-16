// The offline queue retains the same filename even when the response is lost.
export async function shortcutRequestId(name:string) {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode("shortcut:v1:"+name));
  const hex = Array.from(new Uint8Array(bytes,0,16),byte => byte.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
