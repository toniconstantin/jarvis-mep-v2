// Browser IFC import pipeline (worker or main-thread fallback): web-ifc -> extract -> map.
import * as WebIFC from "../vendor/web-ifc/web-ifc-api.js";
import { extractIfc } from "./ifcExtract.js";
import { mapIfcToBuilding } from "./ifcMap.js";

let apiPromise = null;
function getApi() {
  if (!apiPromise) {
    apiPromise = (async () => {
      const api = new WebIFC.IfcAPI();
      api.SetWasmPath(new URL("../vendor/web-ifc/", import.meta.url).href, true);
      await api.Init();
      try { api.SetLogLevel && api.SetLogLevel(WebIFC.LogLevel ? WebIFC.LogLevel.LOG_LEVEL_OFF : 6); } catch (e) { /* ignore */ }
      return api;
    })();
  }
  return apiPromise;
}

async function sha256Hex(buf) {
  try {
    const d = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch (e) { return ""; }
}

/**
 * @param {ArrayBuffer} buffer
 * @param {string} fileName
 * @param {{fallbackZones?:boolean, ceiling?:number}} opts
 * @param {(p:{phase:string,done?:number,total?:number,pct?:number})=>void} progress
 */
export async function runImport(buffer, fileName, opts, progress) {
  const t0 = Date.now();
  progress({ phase: "Loading IFC engine", pct: 2 });
  const api = await getApi();
  progress({ phase: "Checksum", pct: 5 });
  const sha = await sha256Hex(buffer);
  progress({ phase: "Parsing IFC (" + Math.round(buffer.byteLength / 1048576 * 10) / 10 + " MB)", pct: 8 });
  const model = api.OpenModel(new Uint8Array(buffer), { COORDINATE_TO_ORIGIN: false });
  const tParse = Date.now();
  try {
    const ex = extractIfc(api, WebIFC, model, {
      fileName,
      onProgress: (p) => {
        let pct = 12;
        if (p.phase === "Reading properties") pct = 15;
        if (p.phase === "Geometry" && p.total) pct = 18 + Math.round((70 * (p.done || 0)) / p.total);
        progress({ phase: p.phase === "Geometry" ? "Geometry " + p.done + " / " + p.total + " elements" : p.phase, pct });
      },
    });
    progress({ phase: "Mapping storeys, rooms, walls", pct: 90 });
    const tExtract = Date.now();
    const res = mapIfcToBuilding(ex, { sha256: sha, fallbackZones: !!opts.fallbackZones, ceiling: opts.ceiling });
    const t1 = Date.now();
    res.report.timing = { totalMs: t1 - t0, parseMs: tParse - t0, extractMs: tExtract - tParse, mapMs: t1 - tExtract };
    res.report.ifcSchema = ex.schema;
    res.report.unit = ex.unit;
    res.report.fileName = fileName;
    res.report.bytes = buffer.byteLength;
    progress({ phase: "Done", pct: 100 });
    return res;
  } finally {
    try { api.CloseModel(model); } catch (e) { /* ignore */ }
  }
}
