import json, glob, os, sys, collections
label = sys.argv[1]
props = ['color','background-color','border-color','svg-fill','svg-stroke','font-size','font-weight','font-family','letter-spacing','line-height','border-radius','spacing','box-shadow']
agg = {t: collections.defaultdict(collections.Counter) for t in ['dark','light']}
a11y = collections.defaultdict(lambda: collections.Counter())
routes = {}
for f in sorted(glob.glob(os.path.join(os.environ.get('AUDIT_OUT', '/tmp/cc-tap-design-audit'), label, '*', '*.json'))):
    r = json.load(open(f)); t = r['theme']
    st = r['styles'] if isinstance(r['styles'], dict) else {}
    for p, vals in (st.get('styles') or {}).items():
        agg[t][p].update(vals)
    v = (r['a11y'] or {}).get('violations') or []
    for x in v: a11y[(t, x['id'])][r['route']] += x['nodeCount']
    routes.setdefault(r['route'], {})[t] = {'contrast': sum(x['nodeCount'] for x in v if x['id']=='color-contrast'), 'other': [(x['id'], x['nodeCount']) for x in v if x['id']!='color-contrast'], 'ready': r['ready_s'], 'flash': [e for e in (r['themelog'] or []) if e.get('dark') != (t=='dark') and e['why'] in ('first-paint','first-contentful-paint','first-raf')]}
print('| property | distinct (dark) | distinct (light) |'); print('|---|---|---|')
for p in props: print(f"| {p} | {len(agg['dark'][p])} | {len(agg['light'][p])} |")
allcolors = {t: set(agg[t]['color']) | set(agg[t]['background-color']) | set(agg[t]['border-color']) | set(agg[t]['svg-fill']) | set(agg[t]['svg-stroke']) for t in agg}
print('\nall distinct colours: dark', len(allcolors['dark']), 'light', len(allcolors['light']))
print('\nper route contrast-violation nodes (dark/light) + other rules:')
for r, d in routes.items(): print(f"  {r:60s} {d.get('dark',{}).get('contrast')}/{d.get('light',{}).get('contrast')} {d.get('dark',{}).get('other')} {d.get('light',{}).get('other')} flash={d.get('light',{}).get('flash')}")
print('\nviolation rules totals:')
tot = collections.Counter()
for (t, i), c in a11y.items(): tot[(i, t)] += sum(c.values())
for k, v in sorted(tot.items()): print('  ', k, v)
json.dump({t: {p: dict(agg[t][p].most_common()) for p in props} for t in agg}, open(os.path.join(os.environ.get('AUDIT_OUT', '/tmp/cc-tap-design-audit'), f'agg-{label}.json'),'w'))
