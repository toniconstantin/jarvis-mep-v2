#!/usr/bin/env python3
"""IFC -> Jarvis MEP building JSON ("jarvis-building/1").

Turns the IfcSpaces / IfcWalls / IfcColumns / IfcDoors / floor IfcSlabs of an IFC file into the exact storey-block
shape that jarvis.html reads from <script type="application/json" id="storey-XX">:
  {project, storey, source, units, origin_offset, levels, wallKinds, walls:[[x1,y1,x2,y2,kind]],
   rooms:[{id,no,name,din,area,needs,c,pts}], outline:[{outer,holes}]}
plus the storey table row of Z0 ({id, OKFF, UK_slab, UK_ceiling, assumed, note}).

usage: ifc2jarvis.py in.ifc out.json [--ceiling 2.40] [--name "..."] [--licence-file F]
needs: pip install ifcopenshell shapely numpy
"""
import sys, json, re, argparse, math, hashlib, collections
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.util.element as ue
from shapely.geometry import Polygon, MultiPolygon, Point
from shapely.ops import unary_union

UMLAUT = [("Buero", "Büro"), ("buero", "büro"), ("Waesche", "Wäsche"), ("Kueche", "Küche"),
          ("Aufzug", "Aufzug")]

def fix_name(n):
    n = (n or "").strip()
    for a, b in UMLAUT:
        n = n.replace(a, b)
    return n

def storey_id(name, elev, lowest_above_ground):
    """Map an IFC storey name to the app's storey ids (TG, n.UG, EG, n.OG, DA)."""
    s = (name or "").lower()
    if re.search(r"dach|roof", s): return "DA"
    if re.search(r"keller|untergeschoss|basement|\bug\b", s):
        m = re.search(r"(\d+)", s); return f"{m.group(1) if m else 1}.UG"
    if re.search(r"erdgeschoss|ground|\beg\b", s): return "EG"
    m = re.search(r"(\d+)", s)
    if m: return f"{int(m.group(1))}.OG"
    return name

def din_needs(name):
    """Name -> (DIN 277 class, needs) the way the DOV01 room stamps do it."""
    s = name.lower()
    if re.search(r"treppe|flur|gang|aufzug|empfang|foyer", s): return "VF9", "none"
    if re.search(r"^wc|toilet|sanit", s): return "NUF7", "extract"
    if re.search(r"technik|elt|rlt|heizung|schacht|server", s): return "TF8", "none"
    if re.search(r"labor|werkstatt", s): return "NUF3", "supply"
    if re.search(r"seminar|unterricht|schulung", s): return "NUF5", "supply"
    if re.search(r"dachboden|lager|archiv|abstell", s): return "NUF4" if "dachboden" not in s else "NUF7", "none"
    if re.search(r"büro|buero|besprech|sekr|aufsicht|bedien", s): return "NUF2", "supply"
    return "NUF2", "supply"

def mesh_xy(shape):
    v = np.array(shape.geometry.verts).reshape(-1, 3)
    f = np.array(shape.geometry.faces).reshape(-1, 3)
    return v, f

def footprint(shape, eps=1e-6):
    """Union of the triangles projected to XY (works for prisms, walls, columns)."""
    v, f = mesh_xy(shape)
    tris = []
    for a, b, c in f:
        p = Polygon([v[a][:2], v[b][:2], v[c][:2]])
        if p.area > eps:
            tris.append(p.buffer(0))
    if not tris: return None
    return unary_union(tris).buffer(0.002).buffer(-0.002)

def polys(g):
    if g is None or g.is_empty: return []
    return [g] if isinstance(g, Polygon) else [p for p in g.geoms if isinstance(p, Polygon)]

def rnd(p, nd=3): return [round(float(p[0]), nd), round(float(p[1]), nd)]

def ring_pts(ring, tol=0.01):
    pg = Polygon(ring).simplify(tol, preserve_topology=True)
    pts = [rnd(p) for p in list(pg.exterior.coords)[:-1]]
    return pts

def ccw_neg(pts):  # DOV01 stores most rooms/outlines clockwise-ish; keep orientation as shapely gives (CCW) -> flip to CW for outline
    a = sum(pts[i][0]*pts[(i+1)%len(pts)][1]-pts[(i+1)%len(pts)][0]*pts[i][1] for i in range(len(pts)))/2
    return a

def seg_edges(g, kind):
    out = []
    for p in polys(g):
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.simplify(0.01, preserve_topology=False).coords)
            for a, b in zip(c, c[1:]):
                if math.hypot(b[0]-a[0], b[1]-a[1]) > 0.02:
                    out.append([round(a[0],3), round(a[1],3), round(b[0],3), round(b[1],3), kind])
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ifc"); ap.add_argument("out")
    ap.add_argument("--ceiling", type=float, default=2.40, help="assumed suspended-ceiling height above OKFF (m)")
    ap.add_argument("--name", default=None)
    ap.add_argument("--source-url", default="")
    ap.add_argument("--licence", default="")
    a = ap.parse_args()

    f = ifcopenshell.open(a.ifc)
    st = ifcopenshell.geom.settings(); st.set("use-world-coords", True)
    project = a.name or (f.by_type("IfcBuilding")[0].Name or f.by_type("IfcProject")[0].Name)

    storeys = sorted(f.by_type("IfcBuildingStorey"), key=lambda s: s.Elevation or 0)
    elev = [float(s.Elevation or 0) for s in storeys]
    pitch_last = (elev[-1] - elev[-2]) if len(elev) > 1 else 3.0

    # global shift so the building sits near the origin (like the DOV01 blocks); reversible via origin_offset
    allp = []
    for sp in f.by_type("IfcSpace"):
        fp = footprint(ifcopenshell.geom.create_shape(st, sp)); allp += polys(fp)
    cx, cy = unary_union(allp).centroid.coords[0]
    ox, oy = round(cx, 1), round(cy, 1)
    def sh(g):
        from shapely.affinity import translate
        return translate(g, -ox, -oy)

    result = []
    for i, s in enumerate(storeys):
        sid = storey_id(s.Name, elev[i], elev[0])
        o = elev[i]
        pitch = (elev[i+1] - o) if i + 1 < len(storeys) else pitch_last
        # elements of this storey
        els = ue.get_decomposition(s) if hasattr(ue, "get_decomposition") else []
        contained = [e for e in els]
        spaces = [e for e in contained if e.is_a("IfcSpace")]
        walls = [e for e in contained if e.is_a("IfcWall")]
        cols = [e for e in contained if e.is_a("IfcColumn")]
        doors = [e for e in contained if e.is_a("IfcDoor")]
        slabs = [e for e in contained if e.is_a("IfcSlab") and getattr(e, "PredefinedType", None) == "FLOOR"]
        if not spaces:
            continue
        # slab thickness / room height
        sp_h = []
        rooms = []
        space_polys = []
        for sp in sorted(spaces, key=lambda e: e.Name or ""):
            g = footprint(ifcopenshell.geom.create_shape(st, sp))
            if g is None: continue
            g = sh(g)
            parts = sorted(polys(g), key=lambda p: -p.area)
            if not parts: continue
            p = parts[0]
            pts = ring_pts(p.exterior)
            if ccw_neg(pts) > 0:   # DOV01 room stamps: mixed; keep CCW (shapely default)
                pass
            ps = ue.get_psets(sp)
            props = ps.get("ArchiCADProperties", {})
            name = fix_name(props.get("Raumname") or sp.LongName or sp.Name)
            no = (props.get("Raumnummer") or sp.Name or "").strip()
            din, needs = din_needs(name)
            bq = ps.get("BaseQuantities", {})
            if bq.get("Height"): sp_h.append(float(bq["Height"]))
            poly = Polygon(pts)
            c = poly.centroid if poly.contains(poly.centroid) else poly.representative_point()
            area = round(abs(ccw_neg(pts)), 2)
            rooms.append({"id": f"R{len(rooms)}", "no": no, "name": name, "din": din, "area": area, "needs": needs,
                          "c": rnd(c.coords[0]), "pts": pts,
                          "_ifc": {"guid": sp.GlobalId, "netArea": bq.get("NetFloorArea"), "grossArea": bq.get("GrossFloorArea"),
                                   "category": props.get("Raumkategorie")}})
            space_polys.append(p)
        # doors -> openings cut out of the wall lines
        door_u = unary_union([sh(footprint(ifcopenshell.geom.create_shape(st, d))).buffer(0.03)
                              for d in doors if footprint(ifcopenshell.geom.create_shape(st, d)) is not None]) if doors else None
        thick, thin = [], []
        for w in walls:
            g = footprint(ifcopenshell.geom.create_shape(st, w))
            if g is None: continue
            width = ue.get_psets(w).get("BaseQuantities", {}).get("Width") or 0.2
            (thick if width >= 0.25 else thin).append(sh(g))
        wall_geo = []
        for kind, lst in ((0, thick), (1, thin)):
            if not lst: continue
            u = unary_union(lst)
            if door_u is not None: u = u.difference(door_u)
            wall_geo.append((kind, u))
        wsegs = []
        for kind, u in wall_geo: wsegs += seg_edges(u, kind)
        for c_ in cols:
            g = footprint(ifcopenshell.geom.create_shape(st, c_))
            if g is not None: wsegs += seg_edges(sh(g), 2)
        # outline: union of floor slab footprints of this storey; fall back to spaces+walls
        sl = [sh(footprint(ifcopenshell.geom.create_shape(st, e))) for e in slabs]
        sl = [g for g in sl if g is not None]
        base = unary_union(sl) if sl else unary_union(space_polys + [g for _, g in wall_geo])
        base = unary_union([base] + space_polys).buffer(0.05).buffer(-0.05)
        outline = []
        for p in sorted(polys(base), key=lambda p: -p.area):
            outline.append({"outer": ring_pts(p.exterior, 0.02), "holes": [ring_pts(r, 0.02) for r in p.interiors if Polygon(r).area > 1.0]})
        slab_t = 0.3
        room_h = max(sp_h) if sp_h else pitch - slab_t
        uk_slab = round(o + pitch - slab_t, 3)            # underside of the slab above
        uk_ceil = round(o + min(a.ceiling, room_h), 3)    # assumed suspended ceiling
        levels = {"OKFF": round(o, 3), "UK_ceiling": uk_ceil, "UK_slab": uk_slab, "ceiling_void": round(uk_slab - uk_ceil, 3), "slab_thickness": slab_t,
                  "note": f"IFC storey '{s.Name}' elevation {o:+.2f} m; slab {slab_t} m, room height {room_h} m from IFC; "
                          f"suspended ceiling at +{a.ceiling:.2f} m is an ASSUMPTION (the IFC has no ceiling)"}
        # doors -> door records (position, width, angle, the two rooms they connect); ext = only one room found
        door_recs = []
        room_polys = [(r, Polygon(r["pts"]).buffer(0)) for r in rooms]
        for d in doors:
            g = footprint(ifcopenshell.geom.create_shape(st, d))
            if g is None: continue
            g = sh(g)
            if g.is_empty or g.area <= 0: continue
            cs = list(g.minimum_rotated_rectangle.exterior.coords)[:4]
            e1 = math.hypot(cs[1][0]-cs[0][0], cs[1][1]-cs[0][1]); e2 = math.hypot(cs[2][0]-cs[1][0], cs[2][1]-cs[1][1])
            width = float(getattr(d, "OverallWidth", None) or max(e1, e2)); width = width/1000 if width > 20 else width
            a_, b_ = (cs[1], cs[0]) if e1 >= e2 else (cs[2], cs[1])
            ang = math.degrees(math.atan2(a_[1]-b_[1], a_[0]-b_[0])) % 180
            probe = g.buffer(0.45); hits = []
            for r_, p_ in room_polys:
                ar = p_.intersection(probe).area
                if ar > 0.02: hits.append((ar, r_["no"]))
            hits.sort(reverse=True); rn = [h[1] for h in hits[:2]]
            c_ = g.centroid
            door_recs.append({"id": "D%d" % (len(door_recs)+1), "guid": d.GlobalId, "name": d.Name or "", "x": round(c_.x, 3), "y": round(c_.y, 3),
                              "w": round(width, 3), "ang": round(ang, 1), "rooms": rn, "ext": len(rn) < 2})
        block = {"project": project, "storey": sid, "source": f"{a.ifc.split('/')[-1]}#{s.GlobalId}", "units": "m",
                 "origin_offset": [ox, oy], "levels": levels, "wallKinds": ["concrete", "light", "column"],
                 "walls": wsegs, "rooms": rooms, "outline": outline, "doors": door_recs, "shafts": []}
        table = {"id": sid, "OKFF": round(o, 3), "UK_slab": uk_slab, "UK_ceiling": uk_ceil,
                 "assumed": ["UK_ceiling"], "note": levels["note"]}
        result.append({"id": sid, "ifcName": s.Name, "ifcGuid": s.GlobalId, "table": table, "block": block})

    out = {"schema": "jarvis-building/1", "name": project,
           "source": {"file": a.ifc.split("/")[-1], "url": a.source_url, "licence": a.licence,
                      "sha256": hashlib.sha256(open(a.ifc, "rb").read()).hexdigest(), "ifcSchema": f.schema},
           "converter": "ifc2jarvis.py", "origin_offset": [ox, oy], "storeys": result}
    json.dump(out, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    for r in result:
        b = r["block"]; print(r["id"], "rooms", len(b["rooms"]), "walls", len(b["walls"]), "outline", len(b["outline"]),
                              "area", round(sum(x["area"] for x in b["rooms"]), 1), r["table"]["OKFF"])

if __name__ == "__main__":
    main()
