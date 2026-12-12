#!/usr/bin/env python3
"""Build public/library/* from the Product Data Bot library (jarvis-product-library/data).

Reproducible: python3 scripts/build-library.py [SRC_DIR]
- every data/*.json with a components[] list is included (router_duct_catalog.json is not a component file)
- browser bundle is compacted: no 3D geometry / derived tables / free-text notes; long fire-damper
  installation_situations lists are reduced to their distinct classifications; sources[] keep
  url, title, edition, accessed, official
- core.json loads at start (VAV/CAV, silencers, AHUs, round + small fire-damper families, ductwork and three
  terminal families); the other terminal families, the large rectangular fire-damper families and the Lindab
  fittings are lazy files: JarvisLib prefetches them in the background after start (fittings only on demand)
  and the Library panel loads a category's files when it is opened
"""
import json, os, sys, glob, datetime, collections

SRC = sys.argv[1] if len(sys.argv) > 1 else '/workspace/jarvis-product-library'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'library')
DROP = ('geometry', 'derived_values', 'notes', 'weight_note', 'free_area_note')
SRC_KEYS = ('url', 'title', 'edition', 'accessed', 'official', 'publisher', 'document', 'page')
LAZY_BYTES = 700_000          # a family bigger than this (compact) loads on demand
# terminal families that ship in core.json so suggestions work before anything lazy has loaded
CORE_TERMINALS = ('air_terminals_schako_dqj', 'air_terminals_trox_vdw', 'air_terminals_trox_x_grille_basic')
GROUPS = ['air_terminal', 'fire_damper', 'vav_controller', 'duct_silencer', 'air_handling_unit',
          'duct_segment_round', 'duct_segment_rect', 'duct_fitting']


def compact(c):
    c = {k: v for k, v in c.items() if k not in DROP}
    if isinstance(c.get('sources'), list):
        c['sources'] = [{k: s[k] for k in SRC_KEYS if isinstance(s, dict) and k in s} for s in c['sources']]
    fd = c.get('fire_damper')
    if isinstance(fd, dict):
        fd = dict(fd)
        sit = fd.get('installation_situations')
        if isinstance(sit, list) and len(sit) > 8:
            cls = []
            for s in sit:
                k = s.get('classification') if isinstance(s, dict) else str(s)
                if k and k not in cls:
                    cls.append(k)
            fd['installation_situations_count'] = len(sit)
            fd['installation_classifications'] = cls[:24]
            fd['installation_situations'] = sit[:6]
        fd.pop('mapping_assumptions', None)
        c['fire_damper'] = fd
    if c.get('category') == 'duct_fitting':
        c['connections'] = [{k: v for k, v in x.items() if k in ('role', 'shape', 'end_type', 'diameter_mm', 'nominal_size_mm', 'count')}
                            for x in c.get('connections', []) if isinstance(x, dict)]
    return c


def dump(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False)


def main():
    files = sorted(glob.glob(os.path.join(SRC, 'data', '*.json')))
    core, lazy, used, skipped = [], collections.OrderedDict(), [], []
    for f in files:
        name = os.path.basename(f)[:-5]
        try:
            data = json.load(open(f, encoding='utf-8'))
        except Exception as e:
            skipped.append((name, 'unreadable: %s' % e)); continue
        comps = data.get('components') if isinstance(data, dict) else None
        if not isinstance(comps, list) or not comps:
            skipped.append((name, 'no components[]')); continue
        comps = [compact(c) for c in comps if isinstance(c, dict) and c.get('id') and c.get('category') in GROUPS]
        used.append((name, len(comps)))
        size = len(dump(comps).encode())
        if name.startswith('air_terminals_') and name not in CORE_TERMINALS:
            lazy.setdefault('air_terminals_more', []).extend(comps)
        elif size > LAZY_BYTES or name == 'ducts_round_lindab_safe_fittings':
            lazy[name] = comps
        else:
            core.extend(comps)
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.json')):
        if os.path.basename(old) != 'schema.json':
            os.remove(old)
    note = 'Built by scripts/build-library.py from jarvis-product-library. Compact browser copy; full data and provenance stay in the source library.'
    def write(fn, comps):
        p = os.path.join(OUT, fn)
        open(p, 'w', encoding='utf-8').write(dump({'library': 'jarvis-product-library', 'version': '0.2', 'schema': 'schema.json', 'note': note, 'components': comps}))
        return os.path.getsize(p)
    man_files = [{'file': 'core.json', 'groups': sorted({c['category'] for c in core}), 'count': len(core), 'lazy': False, 'bytes': write('core.json', core)}]
    for name, comps in lazy.items():
        fn = name.replace('_', '-') + '.json'
        man_files.append({'file': fn, 'groups': sorted({c['category'] for c in comps}), 'count': len(comps), 'lazy': True,
                          'prefetch': 'fitting' not in name, 'bytes': write(fn, comps)})
    sch_src = os.path.join(SRC, 'schema', 'component.schema.json')
    if os.path.exists(sch_src):
        sch = json.load(open(sch_src, encoding='utf-8'))
        try:
            sch['allOf'][6]['then']['required'] = ['duct']
        except Exception:
            pass
        sch['$id'] = 'jarvis-library/component.schema.json'
        json.dump(sch, open(os.path.join(OUT, 'schema.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    total = sum(f['count'] for f in man_files)
    by_cat = collections.Counter(c['category'] for c in core)
    for comps in lazy.values():
        by_cat.update(c['category'] for c in comps)
    man = {'version': '0.2', 'built': datetime.date.today().isoformat(), 'total': total, 'byCategory': dict(by_cat),
           'sourceFiles': len(used), 'files': man_files,
           'sources': 'Manufacturer data sheets plus literature fallbacks in duct.generic_reference (VDI 3803-6 Entwurf 2023-07 primary, ASHRAE PHVAC9 secondary). Every entry keeps sources[]. null = not published.'}
    json.dump(man, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    print('source files used:', len(used), 'skipped:', skipped)
    print('total components:', total, dict(by_cat))
    for f in man_files:
        print('  %-48s %5d %8.1f kB %s' % (f['file'], f['count'], f['bytes'] / 1000, 'lazy' if f['lazy'] else 'start'))


if __name__ == '__main__':
    main()
