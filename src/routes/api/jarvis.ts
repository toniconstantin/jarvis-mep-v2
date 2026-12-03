import { createFileRoute } from "@tanstack/react-router";

const MODELS = new Set(["grok-4.5"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/jarvis")({
  server: {
    handlers: {
      GET: () => json({ ok: Boolean(process.env.XAI_API_KEY), model: "grok-4.5" }),
      POST: async ({ request }) => {
        const apiKey = process.env.XAI_API_KEY;
        if (!apiKey) return json({ error: "Grok is not available in this environment" }, 503);

        let data: { model?: string; messages?: unknown; tools?: unknown };
        try {
          data = await request.json();
        } catch {
          return json({ error: "invalid JSON" }, 400);
        }
        if (!Array.isArray(data.messages) || data.messages.length === 0 || data.messages.length > 24) {
          return json({ error: "messages missing" }, 400);
        }

        const model = typeof data.model === "string" && MODELS.has(data.model) ? data.model : "grok-4.5";
        const payload: Record<string, unknown> = {
          model,
          messages: data.messages,
          temperature: 0.2,
          max_tokens: 1200,
        };
        if (Array.isArray(data.tools) && data.tools.length) {
          payload.tools = data.tools.slice(0, 80);
          payload.tool_choice = "auto";
        }
        const raw = JSON.stringify(payload);
        if (raw.length > 350_000) return json({ error: "request too large" }, 413);

        const res = await fetch("https://api.x.ai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: raw,
        });
        const text = await res.text();
        return new Response(text.slice(0, 80_000), {
          status: res.status,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      },
    },
  },
});
