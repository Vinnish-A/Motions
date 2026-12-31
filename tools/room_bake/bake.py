#!/usr/bin/env python3
"""Bake every picture of her room from site/room.js.

  python3 -B tools/room_bake/bake.py render [job ...]   light passes -> .cache (parallel browsers)
  python3 -B tools/room_bake/bake.py lower    reveal the next 216 rows under the live frame
  python3 -B tools/room_bake/bake.py death    death-room material overlay only
  python3 -B tools/room_bake/bake.py mix                .cache -> assets/momo-games/img/room
"""
import base64, functools, http.server, json, sys, threading, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = Path(__file__).resolve().parent / '.cache'
OUT = ROOT / 'assets/momo-games/img/room'
PASSES = ['amb', 'front', 'lamp', 'bounce', 'mon', 'spill', 'win']
SUN = ['sun', 'patch']               # the sunset the run opens on
CURTAIN = [440, 0, 360, 700]        # what a moved curtain can change
CHAIR = [560, 200, 800, 700]        # what the chair and its shadow can change
YAWS = [round(-28 + 4 * i) for i in range(24)]   # degrees, for the empty chair


def jobs():
    full = PASSES + ['sky:night', 'sky:dusk', 'sky:day', 'bulb']
    for c in full + SUN + ['sky:sunset', 'sky:twilight']: yield f'room.{c}', dict(comp=c, n=64)
    for c in SUN + ['sky:sunset', 'sky:twilight']: yield f'open.{c}', dict(comp=c, n=64, crop=CURTAIN, setup=dict(curtain='open'))
    for k, v in (('open', 'open'), ('press', 'press')):
        for c in full: yield f'{k}.{c}', dict(comp=c, n=64, crop=CURTAIN, setup=dict(curtain=v))
    for deg in range(-28, 13, 4):
        if deg:
            for c in PASSES + SUN + ["bulb"]: yield f"turn{deg}.{c}", dict(comp=c, n=20, crop=CHAIR, setup=dict(yaw=deg * np.pi / 180, back=.18))
    for cm in range(2, 19, 2):
        for c in PASSES + SUN + ["bulb"]: yield f"back{cm}.{c}", dict(comp=c, n=20, crop=CHAIR, setup=dict(yaw=0, back=cm / 100))
    for y in YAWS:
        for c in PASSES + SUN + ['bulb']: yield f'yaw{y}.{c}', dict(comp=c, n=20, crop=CHAIR, setup=dict(yaw=y * np.pi / 180))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def work(chunk):
    from playwright.sync_api import sync_playwright
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--enable-unsafe-swiftshader']); g = b.new_page(); g.set_default_timeout(600000)
        g.on('pageerror', lambda e: print('ERR', e, flush=True))
        g.goto(f'http://127.0.0.1:{srv.server_port}/tools/room_bake/bake.html'); g.wait_for_function('window.READY', timeout=60000)
        for name, spec in chunk:
            if name == 'death':
                image = base64.b64decode(g.evaluate('bakeDeath()'))
                if image[8:12] != b'WEBP':
                    raise ValueError('death room bake failed')
                (ROOT / 'site/models/death-room/weather.webp').write_bytes(image)
                print('death-room material pass', len(image), flush=True)
                continue
            if name == 'measure':
                (CACHE / 'measure.json').write_text(json.dumps(g.evaluate('measure()'))); c = g.evaluate('curtainClear()'); print('curtain', c, flush=True)
                for m in c.values():
                    assert m['hem'] > 1.09 and m['back'] > -1.3475, 'the curtain touches the sill or the window frame'
                    assert not m['parts'] or min(p[1] for p in m['parts']) > -1.3475 and min(p[0] for p in m['parts']) > 1.09, 'what is behind the curtain touches the sill or the frame'
                continue
            t = time.time(); crop = spec.get('crop', [0, 0, 1920, 1080])
            a = np.frombuffer(base64.b64decode(g.evaluate('(s)=>bake(s)', spec)), '<f4').reshape(crop[3], crop[2], 3)[::-1]
            np.save(CACHE / f'{name}.npy', a.astype('f2')); print(name, '%.1fs' % (time.time() - t), flush=True)
        b.close()


def render(only):
    CACHE.mkdir(exist_ok=True)
    todo = [('measure', {})] + [(n, s) for n, s in jobs() if not only or any(n.startswith(o) for o in only)]
    k = min(6, len(todo))
    with ProcessPoolExecutor(k) as ex: list(ex.map(work, [todo[i::k] for i in range(k)]))


if __name__ == '__main__':
    if sys.argv[1] == 'render': render(sys.argv[2:])
    elif sys.argv[1] == 'lower':
        # Same camera and lighting as the night plate. Continue below the
        # original window without rescaling or stretching the last scanline.
        import mix
        CACHE.mkdir(exist_ok=True)
        work([(f'lower.{k}',dict(comp=k,n=32,crop=[0,1080,1920,216])) for k in PASSES + ['bulb']])
        mix.save(mix.grade(mix.mixed('lower','night',sky=0)), 'room_night_lower.jpg')
    elif sys.argv[1] == 'death': work([('death', {})])
    else:
        import mix; mix.main()
