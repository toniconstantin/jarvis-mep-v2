/** Build a routeTree input from a plain project snapshot. No DOM, no Three.js. */

const CORRIDOR = /flur|\bgang\b|korridor|halle|foyer|vorraum|corridor|hallway|lobby|diele/i;

export function isCorridorRoom(room) {
  return CORRIDOR.test(`${room.use || ""} ${room.name || ""} ${room.category || ""} ${room.no || ""}`);
}

function wallKind(raw, kinds) {
  const name = Array.isArray(raw) ? (kinds && kinds[raw[4]]) || "solid" : raw.kind || "solid";
  if (name === "column") return "column";
  if (name === "light") return "light";
  return "solid";
}

export function fromProject(model) {
  const kinds = model.wallKinds || ["concrete", "light", "column"];
  const walls = (model.walls || []).map(w => {
    if (w && w.a && w.b) return { a: [+w.a[0], +w.a[1]], b: [+w.b[0], +w.b[1]], kind: wallKind(w, kinds) };
    return { a: [+w[0], +w[1]], b: [+w[2], +w[3]], kind: wallKind(w, kinds) };
  }).filter(w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 1e-4);
  const rooms = (model.rooms || []).map(r => ({
    id: r.id,
    no: r.no || "",
    name: r.name || "",
    use: r.use || r.category || "",
    polygon: (r.polygon || r.pts || []).map(p => [+p[0], +p[1]])
  })).filter(r => r.polygon.length >= 3);
  return {
    walls,
    rooms,
    source: { x: +model.source.x, y: +model.source.y },
    targets: (model.targets || []).slice(),
    blocked: (model.blocked || []).map(poly => poly.map(p => [+p[0], +p[1]])).filter(p => p.length >= 3),
    preferred: (model.preferred || []).map(poly => poly.map(p => [+p[0], +p[1]])).filter(p => p.length >= 3),
    halfWidth: model.halfWidth == null ? 0.1 : +model.halfWidth,
    weights: model.weights || null,
    rules: model.rules || null
  };
}
