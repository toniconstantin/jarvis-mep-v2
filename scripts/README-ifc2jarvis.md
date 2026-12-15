# IFC to jarvis-building

Offline converter. The app can also import IFC directly in the browser (File ▾ → Import IFC…, drag-drop, start card): public/ifc/ (web-ifc WASM vendored under public/vendor/), same mapping as this script.

```
python3 scripts/ifc2jarvis.py in.ifc out.json --name "Building" --source-url URL --licence "…"
```

Optional: `--ceiling 2.40` (assumed suspended ceiling above OKFF, metres). The IFC has no ceiling.
Requires `ifcopenshell`, `shapely` and `numpy`.
Storey names become the app's ids (`EG`, `1.OG`, `1.UG`, `TG`, `DA`). Heights satisfy `OKFF < UK_ceiling < UK_slab`.
The output is a `jarvis-building/1` file. Import it with Import building….
Example: `examples/AC20-Institute-jarvis-building.json` (see `examples/LICENSE-KIT.txt`).
