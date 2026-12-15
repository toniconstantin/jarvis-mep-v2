/**
 * Security guard for the Jarvis LLM proxy (`/api/jarvis`).
 *
 * The route forwards chat requests to xAI with the server's `XAI_API_KEY`, so
 * every request must be authenticated, same-origin, rate-limited and
 * validated before it can spend that key. Everything here is framework-free
 * (plain Request/Response + node:crypto) so it can be unit-tested with
 * `node --test` (see tests/api-jarvis-security.test.mjs).
 *
 * Auth policy (fail closed):
 *  - `JARVIS_API_TOKEN` set (comma-separated list allowed): the request must send
 *    `Authorization: Bearer <token>` or `X-Jarvis-Token: <token>` -> else 401.
 *  - Not set: anonymous calls are allowed ONLY for local development, i.e. the
 *    Host is localhost / 127.0.0.1 / [::1] and the process is not a deployment
 *    (no GROK_PROJECT_ID / VERCEL / NODE_ENV=production). Everything else -> 503
 *    `auth_not_configured`. `JARVIS_API_ALLOW_ANONYMOUS=1` is an explicit,
 *    documented escape hatch (still same-origin checked and rate-limited).
 *
 * Tunables: JARVIS_RATE_PER_MIN (30), JARVIS_RATE_PER_DAY (500),
 * JARVIS_MAX_BODY_BYTES (368640), JARVIS_ALLOWED_ORIGINS (comma list).
 */
import { createHash, timingSafeEqual } from "node:crypto";

export type Env = Record<string, string | undefined>;

export const DEFAULT_MODEL = "grok-4.5";
export const MODELS = new Set([DEFAULT_MODEL]);
export const MAX_MESSAGES = 64;
export const MAX_TOOLS = 80;
export const MAX_TOOL_CALLS = 32;
export const MAX_CONTENT_CHARS = 200_000;
export const ROLES = new Set(["system", "user", "assistant", "tool"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function envStr(env: Env, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

function envInt(env: Env, key: string, fallback: number): number {
  const n = Number(envStr(env, key));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function limitsFromEnv(env: Env) {
  return {
    perMinute: envInt(env, "JARVIS_RATE_PER_MIN", 30),
    perDay: envInt(env, "JARVIS_RATE_PER_DAY", 500),
    maxBodyBytes: envInt(env, "JARVIS_MAX_BODY_BYTES", 360 * 1024),
  };
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
  });
}

function sha256(s: string): Buffer {
  return createHash("sha256").update(s, "utf8").digest();
}

/** Constant-time comparison (hash first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export function hostnameOf(hostHeader: string | null | undefined): string {
  if (!hostHeader) return "";
  const h = hostHeader.trim().toLowerCase();
  if (h.startsWith("[")) return h.slice(0, h.indexOf("]") + 1);
  return h.split(":")[0];
}

export function requestHost(request: Request): string {
  return (
    request.headers.get("x-forwarded-host")?.split(",")[0].trim() ||
    request.headers.get("host") ||
    new URL(request.url).host
  );
}

export function isDeployed(env: Env): boolean {
  return Boolean(
    envStr(env, "GROK_PROJECT_ID") || envStr(env, "VERCEL") || env.NODE_ENV === "production",
  );
}

export function isLocalRequest(request: Request): boolean {
  const host = hostnameOf(request.headers.get("host") || new URL(request.url).host);
  const fwd = request.headers.get("x-forwarded-host");
  if (fwd && !LOOPBACK.has(hostnameOf(fwd.split(",")[0]))) return false;
  return LOOPBACK.has(host);
}

export function presentedToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  const m = auth && /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (m) return m[1].trim();
  const t = request.headers.get("x-jarvis-token");
  return t ? t.trim() : null;
}

export type AuthResult =
  | { ok: true; identity: string; mode: "token" | "local" | "anonymous" }
  | { ok: false; status: number; code: string; error: string };

export function clientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/** Same-origin / CSRF check: browsers always send Origin on POST fetch. */
export function checkOrigin(
  request: Request,
  env: Env,
): { ok: true } | { ok: false; status: number; code: string; error: string } {
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const allowed = (envStr(env, "JARVIS_ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (origin && origin !== "null") {
    let originHost = "";
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return { ok: false, status: 403, code: "bad_origin", error: "cross-origin request rejected" };
    }
    if (originHost === requestHost(request).toLowerCase() || allowed.includes(origin.toLowerCase()))
      return { ok: true };
    return { ok: false, status: 403, code: "bad_origin", error: "cross-origin request rejected" };
  }
  if (origin === "null" || site === "cross-site") {
    return { ok: false, status: 403, code: "bad_origin", error: "cross-origin request rejected" };
  }
  return { ok: true };
}

export function authorize(request: Request, env: Env): AuthResult {
  const tokens = (envStr(env, "JARVIS_API_TOKEN") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const given = presentedToken(request);
  if (tokens.length) {
    if (given && tokens.some((t) => safeEqual(given, t))) {
      return {
        ok: true,
        identity: "tok:" + sha256(given).toString("hex").slice(0, 16),
        mode: "token",
      };
    }
    return {
      ok: false,
      status: 401,
      code: "auth_required",
      error: "Jarvis access token missing or invalid",
    };
  }
  if (!isDeployed(env) && isLocalRequest(request)) {
    return { ok: true, identity: "ip:" + clientIp(request), mode: "local" };
  }
  if (envStr(env, "JARVIS_API_ALLOW_ANONYMOUS") === "1") {
    return { ok: true, identity: "ip:" + clientIp(request), mode: "anonymous" };
  }
  return {
    ok: false,
    status: 503,
    code: "auth_not_configured",
    error: "Jarvis API access is not configured on this server",
  };
}

/** In-memory sliding-window limiter (per server instance) with minute + day windows. */
export class RateLimiter {
  perMinute: number;
  perDay: number;
  maxKeys: number;
  private hits = new Map<string, number[]>();

  constructor(perMinute: number, perDay: number, maxKeys = 10_000) {
    this.perMinute = perMinute;
    this.perDay = perDay;
    this.maxKeys = maxKeys;
  }

  /** Records a hit when allowed; returns retryAfter seconds when blocked. */
  check(
    key: string,
    now = Date.now(),
  ): { ok: true; remaining: number } | { ok: false; retryAfter: number; window: "minute" | "day" } {
    const DAY = 86_400_000;
    const MIN = 60_000;
    const list = (this.hits.get(key) || []).filter((t) => now - t < DAY);
    const inMinute = list.filter((t) => now - t < MIN);
    if (inMinute.length >= this.perMinute) {
      this.hits.set(key, list);
      return {
        ok: false,
        retryAfter: Math.max(1, Math.ceil((inMinute[0] + MIN - now) / 1000)),
        window: "minute",
      };
    }
    if (list.length >= this.perDay) {
      this.hits.set(key, list);
      return {
        ok: false,
        retryAfter: Math.max(1, Math.ceil((list[0] + DAY - now) / 1000)),
        window: "day",
      };
    }
    list.push(now);
    this.hits.delete(key);
    this.hits.set(key, list);
    if (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest !== undefined) this.hits.delete(oldest);
    }
    return {
      ok: true,
      remaining: Math.min(this.perMinute - inMinute.length - 1, this.perDay - list.length),
    };
  }
}

type Msg = Record<string, unknown>;
export type ValidBody = { model: string; messages: Msg[]; tools: unknown[] | null };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Strict shape check of the chat request; returns a sanitized copy. */
export function validateBody(
  data: unknown,
): { ok: true; body: ValidBody } | { ok: false; error: string } {
  if (!isObj(data)) return { ok: false, error: "body must be a JSON object" };
  const { messages, tools, model } = data;
  if (!Array.isArray(messages) || messages.length === 0)
    return { ok: false, error: "messages missing" };
  if (messages.length > MAX_MESSAGES)
    return { ok: false, error: "too many messages (max " + MAX_MESSAGES + ")" };
  const clean: Msg[] = [];
  for (const [i, m] of messages.entries()) {
    if (!isObj(m)) return { ok: false, error: "message " + i + " is not an object" };
    const role = m.role;
    if (typeof role !== "string" || !ROLES.has(role))
      return { ok: false, error: "message " + i + " has an invalid role" };
    const content = m.content;
    if (content != null && typeof content !== "string")
      return { ok: false, error: "message " + i + " content must be a string" };
    if (typeof content === "string" && content.length > MAX_CONTENT_CHARS)
      return { ok: false, error: "message " + i + " content too long" };
    const out: Msg = { role, content: content ?? (role === "assistant" ? null : "") };
    if (role === "assistant" && m.tool_calls != null) {
      if (!Array.isArray(m.tool_calls) || m.tool_calls.length > MAX_TOOL_CALLS)
        return { ok: false, error: "message " + i + " has invalid tool_calls" };
      for (const c of m.tool_calls) {
        if (
          !isObj(c) ||
          typeof c.id !== "string" ||
          !isObj(c.function) ||
          typeof c.function.name !== "string"
        ) {
          return { ok: false, error: "message " + i + " has invalid tool_calls" };
        }
      }
      out.tool_calls = m.tool_calls;
    }
    if (role === "tool") {
      if (typeof m.tool_call_id !== "string" || !m.tool_call_id)
        return { ok: false, error: "message " + i + " is missing tool_call_id" };
      out.tool_call_id = m.tool_call_id;
    }
    if (typeof m.name === "string" && m.name.length <= 128) out.name = m.name;
    clean.push(out);
  }
  let cleanTools: unknown[] | null = null;
  if (tools != null) {
    if (!Array.isArray(tools)) return { ok: false, error: "tools must be an array" };
    if (tools.length > MAX_TOOLS)
      return { ok: false, error: "too many tools (max " + MAX_TOOLS + ")" };
    for (const t of tools) {
      if (
        !isObj(t) ||
        t.type !== "function" ||
        !isObj(t.function) ||
        typeof t.function.name !== "string"
      ) {
        return { ok: false, error: "invalid tool definition" };
      }
    }
    cleanTools = tools.length ? tools : null;
  }
  const m = typeof model === "string" && MODELS.has(model) ? model : DEFAULT_MODEL;
  return { ok: true, body: { model: m, messages: clean, tools: cleanTools } };
}

export type Deps = {
  env: Env;
  limiter: RateLimiter;
  fetchImpl?: typeof fetch;
  now?: () => number;
  log?: (msg: string) => void;
};

const XAI_URL = "https://api.x.ai/v1/chat/completions";

/** Full POST /api/jarvis pipeline: origin -> auth -> rate limit -> size -> shape -> upstream. */
export async function handleJarvisPost(request: Request, deps: Deps): Promise<Response> {
  const { env, limiter } = deps;
  const log = deps.log ?? ((m: string) => console.warn(m));
  const origin = checkOrigin(request, env);
  if (!origin.ok) return json({ error: origin.error, code: origin.code }, origin.status);

  const auth = authorize(request, env);
  if (!auth.ok) {
    return json(
      { error: auth.error, code: auth.code },
      auth.status,
      auth.status === 401 ? { "www-authenticate": 'Bearer realm="jarvis"' } : {},
    );
  }

  const rl = limiter.check(auth.identity, deps.now ? deps.now() : Date.now());
  if (!rl.ok) {
    return json(
      {
        error: "rate limit exceeded (" + rl.window + ")",
        code: "rate_limited",
        retryAfter: rl.retryAfter,
      },
      429,
      { "retry-after": String(rl.retryAfter) },
    );
  }

  const apiKey = envStr(env, "XAI_API_KEY");
  if (!apiKey)
    return json({ error: "Grok is not available in this environment", code: "unavailable" }, 503);

  const { maxBodyBytes } = limitsFromEnv(env);
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBodyBytes)
    return json({ error: "request too large", code: "too_large" }, 413);
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json({ error: "could not read request body", code: "bad_request" }, 400);
  }
  if (new TextEncoder().encode(raw).byteLength > maxBodyBytes)
    return json({ error: "request too large", code: "too_large" }, 413);

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return json({ error: "invalid JSON", code: "bad_request" }, 400);
  }
  const v = validateBody(data);
  if (!v.ok) return json({ error: v.error, code: "bad_request" }, 400);

  const payload: Record<string, unknown> = {
    model: v.body.model,
    messages: v.body.messages,
    temperature: 0.2,
    max_tokens: 1200,
  };
  if (v.body.tools) {
    payload.tools = v.body.tools;
    payload.tool_choice = "auto";
  }

  const doFetch = deps.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(XAI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    log("[jarvis] upstream request failed: " + (e instanceof Error ? e.name : "error"));
    return json({ error: "Jarvis upstream unavailable", code: "upstream_unavailable" }, 502);
  }
  if (!res.ok) {
    // Never relay upstream bodies: they can echo key fragments or account details.
    log("[jarvis] upstream HTTP " + res.status);
    const status = res.status === 429 ? 429 : 502;
    return json(
      {
        error:
          res.status === 429 ? "Jarvis upstream is busy, retry shortly" : "Jarvis upstream error",
        code: "upstream_error",
        upstreamStatus: res.status,
      },
      status,
      res.status === 429 ? { "retry-after": "10" } : {},
    );
  }
  let out: unknown;
  try {
    out = await res.json();
  } catch {
    return json(
      { error: "Jarvis upstream returned an invalid response", code: "upstream_error" },
      502,
    );
  }
  const o = isObj(out) ? out : {};
  return json({
    id: o.id,
    model: o.model,
    choices: Array.isArray(o.choices) ? o.choices : [],
    usage: o.usage,
  });
}

export function statusPayload(env: Env) {
  return {
    ok: Boolean(envStr(env, "XAI_API_KEY")),
    model: DEFAULT_MODEL,
    authRequired: Boolean(envStr(env, "JARVIS_API_TOKEN")),
  };
}
