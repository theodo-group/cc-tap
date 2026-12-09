import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = sys.argv[1]
LABEL = sys.argv[2]
ROUTES = sys.argv[3].split(',')
THEMES = sys.argv[4].split(',') if len(sys.argv) > 4 else ['dark', 'light']
OUT = os.path.join(os.environ.get('AUDIT_OUT', '/tmp/cc-tap-design-audit'), LABEL)
SCOPE = os.environ.get('SCOPE', '')
COLLECT = open(os.path.join(HERE, 'collect.js')).read().replace('__SCOPE__', SCOPE)
SKELETON_GONE = "!document.querySelector('[data-slot=skeleton]') && !/loading\\.\\.\\./i.test(document.querySelector('header')?.innerText || '')"

env = dict(os.environ, AGENT_BROWSER_DEFAULT_TIMEOUT='120000')


def ab(session, *args, stdin=None, init=None):
    cmd = ['agent-browser', '--session', session, '--json']
    for script in init or []:
        cmd += ['--init-script', script]
    cmd += list(args)
    p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, env=env)
    try:
        return json.loads(p.stdout)
    except Exception:
        return {'success': False, 'raw': p.stdout[-500:], 'err': p.stderr[-500:]}


def result(r):
    data = r.get('data') or {}
    v = data.get('result')
    if isinstance(v, str):
        try:
            return json.loads(v)
        except Exception:
            return v
    return v


for theme in THEMES:
    session = f'audit-{LABEL}-{theme}'
    d = os.path.join(OUT, theme)
    os.makedirs(d, exist_ok=True)
    ab(session, 'close')
    ab(session, 'open', init=[os.path.join(HERE, f'init-{theme}.js')])
    ab(session, 'set', 'viewport', '1440', '900')
    for route in ROUTES:
        name = route.strip('/').replace('/', '_') or 'overview'
        t0 = time.time()
        ab(session, 'open', BASE + route)
        ab(session, 'wait', '1500')
        ready = ab(session, 'wait', '--fn', SKELETON_GONE)
        ready_s = round(time.time() - t0, 1)
        ab(session, 'wait', '2500')
        themelog = result(ab(session, 'eval', "sessionStorage.getItem('__themeLog') || '[]'"))
        styles = result(ab(session, 'eval', '--stdin', stdin=COLLECT))
        a11y = ab(session, 'a11y', '--json', *(['--selector', SCOPE] if SCOPE else []))
        ab(session, 'screenshot', os.path.join(d, f'{name}.png'))
        rec = {
            'route': route, 'theme': theme, 'ready_s': ready_s, 'ready_ok': bool(ready.get('success')),
            'themelog': themelog, 'styles': styles, 'a11y': a11y.get('data'),
        }
        json.dump(rec, open(os.path.join(d, f'{name}.json'), 'w'))
        v = (a11y.get('data') or {}).get('violations') or []
        print(f"{theme} {route} ready={ready_s}s ok={rec['ready_ok']} els={(styles or {}).get('elements') if isinstance(styles, dict) else '?'} a11y={[(x['id'], x['nodeCount']) for x in v]}", flush=True)
    ab(session, 'close')
print('DONE-MARKER', flush=True)
