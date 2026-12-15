// Security tests for the /api/jarvis LLM proxy guard (src/lib/jarvis-guard.server.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RateLimiter,
  authorize,
  checkOrigin,
  handleJarvisPost,
  validateBody,
  statusPayload,
} from "../src/lib/jarvis-guard.server.ts";

const SECRET = "xai-SECRET-KEY-should-never-leak-123456";
const TOKEN = "jarvis-test-token-abc";
const OK_BODY = { model: "grok-4.5", messages: [{ role: "user", content: "Hallo Jarvis" }] };

function req(body, { host = "jarvis.example.com", headers = {}, raw } = {}) {
  return new Request("http://" + host + "/api/jarvis", {
    method: "POST",
    headers: { host, "content-type": "application/json", ...headers },
    body: raw ?? JSON.stringify(body),
  });
}

function upstreamOk() {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      JSON.stringify({
        id: "x1",
        model: "grok-4.5",
        choices: [{ message: { role: "assistant", content: "ok" } }],
        usage: { total_tokens: 3 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  return { calls, fetchImpl };
}

const prodEnv = (extra = {}) => ({
  XAI_API_KEY: SECRET,
  JARVIS_API_TOKEN: TOKEN,
  GROK_PROJECT_ID: "p1",
  ...extra,
});
const deps = (env, extra = {}) => ({
  env,
  limiter: new RateLimiter(100, 1000),
  log: () => {},
  ...extra,
});

async function bodyText(res) {
  return await res.text();
}

test("401 when a token is configured and none is sent", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const res = await handleJarvisPost(req(OK_BODY), deps(prodEnv(), { fetchImpl }));
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("www-authenticate"), 'Bearer realm="jarvis"');
  assert.equal(JSON.parse(await bodyText(res)).code, "auth_required");
  assert.equal(calls.length, 0, "upstream must not be called");
});

test("401 on a wrong token (Bearer and X-Jarvis-Token)", async () => {
  const { calls, fetchImpl } = upstreamOk();
  for (const headers of [{ authorization: "Bearer nope" }, { "x-jarvis-token": TOKEN + "x" }]) {
    const res = await handleJarvisPost(req(OK_BODY, { headers }), deps(prodEnv(), { fetchImpl }));
    assert.equal(res.status, 401);
  }
  assert.equal(calls.length, 0);
});

test("503 fail-closed when deployed without JARVIS_API_TOKEN", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const env = { XAI_API_KEY: SECRET, GROK_PROJECT_ID: "p1" };
  const res = await handleJarvisPost(req(OK_BODY), deps(env, { fetchImpl }));
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(await bodyText(res)).code, "auth_not_configured");
  // Even a spoofed localhost Host must not unlock a deployment.
  const res2 = await handleJarvisPost(
    req(OK_BODY, { host: "localhost:8080" }),
    deps(env, { fetchImpl }),
  );
  assert.equal(res2.status, 503);
  assert.equal(calls.length, 0);
});

test("non-local host without token is rejected even when not deployed", () => {
  const r = authorize(req(OK_BODY, { host: "abc.grok-sandbox.com" }), { XAI_API_KEY: SECRET });
  assert.equal(r.ok, false);
  assert.equal(r.status, 503);
  const spoof = authorize(
    req(OK_BODY, { host: "localhost", headers: { "x-forwarded-host": "evil.example" } }),
    {},
  );
  assert.equal(spoof.ok, false);
});

test("local dev (localhost / 127.0.0.1 / [::1]) works without a token", () => {
  for (const host of ["localhost:8080", "127.0.0.1:8080", "[::1]:8080"]) {
    const r = authorize(req(OK_BODY, { host }), { XAI_API_KEY: SECRET });
    assert.equal(r.ok, true, host);
    assert.equal(r.mode, "local");
  }
  assert.equal(
    authorize(req(OK_BODY, { host: "localhost" }), { NODE_ENV: "production" }).ok,
    false,
  );
});

test("explicit JARVIS_API_ALLOW_ANONYMOUS=1 opt-in", () => {
  const r = authorize(req(OK_BODY), { GROK_PROJECT_ID: "p1", JARVIS_API_ALLOW_ANONYMOUS: "1" });
  assert.equal(r.ok, true);
  assert.equal(r.mode, "anonymous");
});

test("403 for cross-origin browser requests", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const headers = { authorization: "Bearer " + TOKEN, origin: "https://evil.example" };
  const res = await handleJarvisPost(req(OK_BODY, { headers }), deps(prodEnv(), { fetchImpl }));
  assert.equal(res.status, 403);
  assert.equal(
    checkOrigin(req(OK_BODY, { headers: { "sec-fetch-site": "cross-site" } }), {}).ok,
    false,
  );
  assert.equal(checkOrigin(req(OK_BODY, { headers: { origin: "null" } }), {}).ok, false);
  assert.equal(
    checkOrigin(req(OK_BODY, { headers: { origin: "https://jarvis.example.com" } }), {}).ok,
    true,
  );
  assert.equal(
    checkOrigin(req(OK_BODY, { headers: { origin: "https://app.other" } }), {
      JARVIS_ALLOWED_ORIGINS: "https://app.other",
    }).ok,
    true,
  );
  assert.equal(calls.length, 0);
});

test("200 + forwarded upstream request with a valid token; key only goes upstream", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const headers = { authorization: "Bearer " + TOKEN, origin: "https://jarvis.example.com" };
  const body = {
    ...OK_BODY,
    tools: [{ type: "function", function: { name: "get_findings", parameters: {} } }],
    extra: "dropped",
  };
  const res = await handleJarvisPost(req(body, { headers }), deps(prodEnv(), { fetchImpl }));
  assert.equal(res.status, 200);
  const out = JSON.parse(await bodyText(res));
  assert.equal(out.choices[0].message.content, "ok");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.x.ai/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, "Bearer " + SECRET);
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.model, "grok-4.5");
  assert.equal(sent.tool_choice, "auto");
  assert.equal(sent.extra, undefined, "unknown fields are not forwarded");
  assert.ok(!JSON.stringify(out).includes(SECRET));
});

test("model allow-list: unknown models fall back to the default", () => {
  const v = validateBody({ model: "gpt-5-expensive", messages: [{ role: "user", content: "x" }] });
  assert.equal(v.ok, true);
  assert.equal(v.body.model, "grok-4.5");
});

test("429 with Retry-After once the per-minute window is full", async () => {
  const { calls, fetchImpl } = upstreamOk();
  let now = 1_000_000;
  const d = {
    env: prodEnv(),
    limiter: new RateLimiter(3, 100),
    fetchImpl,
    now: () => now,
    log: () => {},
  };
  const headers = { "x-jarvis-token": TOKEN };
  for (let i = 0; i < 3; i++)
    assert.equal((await handleJarvisPost(req(OK_BODY, { headers }), d)).status, 200);
  const blocked = await handleJarvisPost(req(OK_BODY, { headers }), d);
  assert.equal(blocked.status, 429);
  const ra = Number(blocked.headers.get("retry-after"));
  assert.ok(ra >= 1 && ra <= 60, "Retry-After within the minute window: " + ra);
  assert.equal(calls.length, 3);
  now += 61_000; // window slides
  assert.equal((await handleJarvisPost(req(OK_BODY, { headers }), d)).status, 200);
});

test("rate limiter: daily window and per-identity isolation", () => {
  const rl = new RateLimiter(100, 5);
  let t = 0;
  for (let i = 0; i < 5; i++) assert.equal(rl.check("a", (t += 61_000)).ok, true);
  const r = rl.check("a", (t += 61_000));
  assert.equal(r.ok, false);
  assert.equal(r.window, "day");
  assert.ok(r.retryAfter > 3600);
  assert.equal(rl.check("b", t).ok, true, "other identity unaffected");
  assert.equal(rl.check("a", t + 86_400_000).ok, true, "day window slides");
});

test("rate limiter bounds memory (key eviction)", () => {
  const rl = new RateLimiter(10, 10, 50);
  for (let i = 0; i < 500; i++) rl.check("k" + i, 1);
  assert.ok(rl.hits.size <= 50);
});

test("400 for invalid bodies", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const headers = { "x-jarvis-token": TOKEN };
  const bad = [
    { raw: "{not json" },
    { body: [] },
    { body: { messages: [] } },
    { body: { messages: "hi" } },
    { body: { messages: Array.from({ length: 65 }, () => ({ role: "user", content: "x" })) } },
    { body: { messages: [{ role: "developer", content: "x" }] } },
    { body: { messages: [{ role: "user", content: { evil: 1 } }] } },
    { body: { messages: [{ role: "tool", content: "x" }] } },
    { body: { messages: [{ role: "assistant", content: null, tool_calls: [{ nope: 1 }] }] } },
    { body: { messages: [{ role: "user", content: "x" }], tools: [{ type: "code", x: 1 }] } },
    {
      body: {
        messages: [{ role: "user", content: "x" }],
        tools: Array.from({ length: 81 }, (_, i) => ({
          type: "function",
          function: { name: "t" + i },
        })),
      },
    },
  ];
  for (const b of bad) {
    const res = await handleJarvisPost(
      req(b.body, { headers, raw: b.raw }),
      deps(prodEnv(), { fetchImpl }),
    );
    assert.equal(res.status, 400, JSON.stringify(b).slice(0, 80));
    assert.equal(JSON.parse(await res.text()).code, "bad_request");
  }
  assert.equal(calls.length, 0);
});

test("valid tool-calling round trip passes validation", () => {
  const v = validateBody({
    messages: [
      { role: "system", content: "rules" },
      { role: "user", content: "summary?" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          {
            id: "c1",
            type: "function",
            function: { name: "get_project_summary", arguments: "{}" },
          },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: '{"rooms":82}' },
    ],
  });
  assert.equal(v.ok, true);
  assert.equal(v.body.messages.length, 4);
});

test("413 for oversized payloads", async () => {
  const { calls, fetchImpl } = upstreamOk();
  const env = prodEnv({ JARVIS_MAX_BODY_BYTES: "4096" });
  const big = { messages: [{ role: "user", content: "x".repeat(5000) }] };
  const res = await handleJarvisPost(
    req(big, { headers: { "x-jarvis-token": TOKEN } }),
    deps(env, { fetchImpl }),
  );
  assert.equal(res.status, 413);
  assert.equal(calls.length, 0);
});

test("upstream errors are sanitized (no secret / body echo)", async () => {
  const leaky = async () =>
    new Response('{"error":"Incorrect API key provided: ' + SECRET + '"}', { status: 401 });
  const res = await handleJarvisPost(
    req(OK_BODY, { headers: { "x-jarvis-token": TOKEN } }),
    deps(prodEnv(), { fetchImpl: leaky }),
  );
  assert.equal(res.status, 502);
  const text = await res.text();
  assert.ok(!text.includes(SECRET));
  assert.ok(!text.includes("Incorrect API key"));

  const throws = async () => {
    throw new Error("connect ECONNREFUSED " + SECRET + " at stack");
  };
  const res2 = await handleJarvisPost(
    req(OK_BODY, { headers: { "x-jarvis-token": TOKEN } }),
    deps(prodEnv(), { fetchImpl: throws }),
  );
  assert.equal(res2.status, 502);
  const t2 = await res2.text();
  assert.ok(!t2.includes(SECRET) && !t2.includes("stack") && !t2.includes("ECONNREFUSED"));

  const busy = async () => new Response("slow down", { status: 429 });
  const res3 = await handleJarvisPost(
    req(OK_BODY, { headers: { "x-jarvis-token": TOKEN } }),
    deps(prodEnv(), { fetchImpl: busy }),
  );
  assert.equal(res3.status, 429);
  assert.ok(res3.headers.get("retry-after"));
});

test("503 when XAI_API_KEY is missing (after auth)", async () => {
  const res = await handleJarvisPost(
    req(OK_BODY, { headers: { "x-jarvis-token": TOKEN } }),
    deps({ JARVIS_API_TOKEN: TOKEN, GROK_PROJECT_ID: "p" }),
  );
  assert.equal(res.status, 503);
});

test("GET status never reveals the key or token", () => {
  const s = JSON.stringify(statusPayload(prodEnv()));
  assert.ok(!s.includes(SECRET) && !s.includes(TOKEN));
  assert.deepEqual(JSON.parse(s), { ok: true, model: "grok-4.5", authRequired: true });
});
