import { routeVariants } from "./routeCore.js";

self.onmessage = (ev) => {
  try {
    const variants = routeVariants(ev.data).map(v => ({
      id: v.id,
      label: v.label,
      score: v.score,
      badges: v.badges || [],
      metrics: v.metrics,
      result: {
        segments: v.result.segments,
        tees: v.result.tees,
        terminals: v.result.terminals,
        unreachable: v.result.unreachable,
        metrics: v.result.metrics
      }
    }));
    self.postMessage({ ok: true, variants });
  } catch (e) {
    self.postMessage({ ok: false, error: String(e && e.message || e) });
  }
};
