// Helpers partagés par les fonctions boutique. Aucun secret n'est renvoyé au navigateur.
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export class RpcError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "RpcError";
    this.status = status;
  }
}

export function allowedOrigins(): string[] {
  return (Deno.env.get("ALLOWED_ORIGINS") ??
    "https://youthseiko.github.io,http://127.0.0.1:8771,http://localhost:8771")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function corsHeaders(origin: string): Record<string, string> {
  const allowed = allowedOrigins();
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

export function reply(
  status: number,
  body: unknown,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

export function serviceKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { default?: string };
      if (typeof parsed.default === "string" && parsed.default.length > 20) {
        return parsed.default;
      }
    } catch {
      // Ancien format : retomber sur la clé service_role.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

export function adminHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
  };
  if (!key.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function supabaseUrl(): string {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("supabase_url_missing");
  return url;
}

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === "object" && "message" in data) {
    return String((data as { message: unknown }).message);
  }
  return fallback;
}

export async function rpc<T>(name: string, body: unknown): Promise<T> {
  const key = serviceKey();
  if (!key) throw new Error("service_key_missing");

  const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: adminHeaders(key),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    throw new RpcError(errorMessage(data, `rpc_${response.status}`), response.status);
  }
  return data as T;
}

export async function restPatch(path: string, body: unknown): Promise<void> {
  const key = serviceKey();
  if (!key) throw new Error("service_key_missing");

  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    method: "PATCH",
    headers: { ...adminHeaders(key), Prefer: "return=minimal" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`rest_patch_${response.status}`);
  }
}
