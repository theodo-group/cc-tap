import json, glob, os, collections, sys

PROPS = ['color', 'background-color', 'border-color', 'svg-fill', 'svg-stroke', 'font-size', 'font-weight',
         'font-family', 'letter-spacing', 'line-height', 'border-radius', 'spacing', 'box-shadow']
COLOUR_PROPS = PROPS[:5]


def load(label, routes=None):
    out = {}
    for f in glob.glob(os.path.join(os.environ.get('AUDIT_OUT', '/tmp/cc-tap-design-audit'), label, '*', '*.json')):
        r = json.load(open(f))
        if routes is not None and r['route'] not in routes:
            continue
        out[(r['theme'], r['route'])] = r
    return out


def distinct(recs, theme):
    agg = collections.defaultdict(set)
    for (t, _), r in recs.items():
        if t != theme:
            continue
        for p, vals in ((r['styles'] or {}).get('styles') or {}).items():
            agg[p].update(vals)
    agg['all colours'] = set().union(*(agg[p] for p in COLOUR_PROPS))
    return {p: len(agg[p]) for p in PROPS + ['all colours']}


def violations(r, rule=None):
    v = (r['a11y'] or {}).get('violations') or []
    return sum(x['nodeCount'] for x in v if rule is None or x['id'] == rule)


def other_rules(r):
    v = (r['a11y'] or {}).get('violations') or []
    return sorted({x['id'] for x in v if x['id'] != 'color-contrast'})


def style_table(name, before, after):
    print(f'\n### {name}\n')
    print('| Property | Before dark | After dark | Before light | After light |')
    print('|---|---|---|---|---|')
    bd, ad, bl, al = distinct(before, 'dark'), distinct(after, 'dark'), distinct(before, 'light'), distinct(after, 'light')
    for p in ['all colours'] + PROPS:
        print(f'| {p} | {bd[p]} | {ad[p]} | {bl[p]} | {al[p]} |')


three_before = ['/', '/costs', '/insights']
three_after = ['/lab/overview', '/lab/costs', '/lab/insights']
style_table('Three pages, page content only (`main .t-page-enter`)', load('before-scoped'), load('after-scoped'))
style_table('Three pages, whole page including the shell', load('before', three_before), load('after', three_after))

print('\n### Contrast violations, three pages\n')
print('| Page | Before dark | After dark | Before light | After light |')
print('|---|---|---|---|---|')
b, a = load('before'), load('after')
bs, as_ = load('before-scoped'), load('after-scoped')
for old, new in zip(three_before, three_after):
    print(f"| {old} → {new} (whole page) | {violations(b[('dark', old)], 'color-contrast')} | {violations(a[('dark', new)], 'color-contrast')} | {violations(b[('light', old)], 'color-contrast')} | {violations(a[('light', new)], 'color-contrast')} |")
    print(f"| {old} → {new} (content only) | {violations(bs[('dark', old)], 'color-contrast')} | {violations(as_[('dark', new)], 'color-contrast')} | {violations(bs[('light', old)], 'color-contrast')} | {violations(as_[('light', new)], 'color-contrast')} |")
print('\nOther axe rules on the prototype pages:', sorted({x for k, r in a.items() if k[1] in three_after for x in other_rules(r)}) or 'none')

print('\n### Contrast violations, every existing page (shell fix only)\n')
print('| Page | Before dark | After dark | Before light | After light |')
print('|---|---|---|---|---|')
tot = [0, 0, 0, 0]
for (t, route) in sorted(k for k in b if k[0] == 'dark'):
    if ('dark', route) not in a:
        continue
    row = [violations(b[('dark', route)], 'color-contrast'), violations(a[('dark', route)], 'color-contrast'),
           violations(b[('light', route)], 'color-contrast'), violations(a[('light', route)], 'color-contrast')]
    tot = [x + y for x, y in zip(tot, row)]
    shown = route if not route.startswith(('/projects/', '/sessions/')) else route.split('/')[1] + ' detail'
    print(f'| {shown} | ' + ' | '.join(map(str, row)) + ' |')
print('| **Total** | ' + ' | '.join(f'**{x}**' for x in tot) + ' |')
print('\npages with zero contrast violations:',
      'before', sum(1 for k, r in b.items() if violations(r, 'color-contrast') == 0),
      'after', sum(1 for k, r in a.items() if k[1] not in three_after and violations(r, 'color-contrast') == 0),
      'of', len([k for k in a if k[1] not in three_after]))
