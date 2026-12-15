import { createFileRoute } from "@tanstack/react-router";
import {
  RateLimiter,
  handleJarvisPost,
  json,
  limitsFromEnv,
  statusPayload,
} from "@/lib/jarvis-guard.server";

// One limiter per server instance (serverless instances each keep their own window).
const limits = limitsFromEnv(process.env);
const limiter = new RateLimiter(limits.perMinute, limits.perDay);

export const Route = createFileRoute("/api/jarvis")({
  server: {
    handlers: {
      GET: () => json(statusPayload(process.env)),
      POST: ({ request }) => handleJarvisPost(request, { env: process.env, limiter }),
    },
  },
});
