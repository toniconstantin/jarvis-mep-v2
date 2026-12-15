// Module worker: parses an IFC with web-ifc (WASM, vendored under /vendor/web-ifc) off the main thread and
// returns a jarvis-building/1 object + an import report. Messages: {type:"progress"|"done"|"error"}.
import { runImport } from "./importCore.js";

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  if (msg.type !== "import") return;
  try {
    const out = await runImport(msg.buffer, msg.fileName, msg.opts || {}, (p) => self.postMessage({ type: "progress", ...p }));
    self.postMessage({ type: "done", ...out });
  } catch (err) {
    self.postMessage({ type: "error", error: String((err && err.message) || err) });
  }
};
