"""Mix the light passes of bake.py into the pictures the live room uses, and write room.json / creep.json."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from bake import CACHE, OUT, CHAIR, CURTAIN, YAWS, PASSES, SUN

W, H = 1920, 1080
SRC = Path(__file__).resolve().parent / 'people'      # cut-outs the room is dressed with
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
tint = lambda h, k: lin(hexc(h)) / lin(hexc(h)).max() * k

# strength and colour of each light. sky: which view is in the window and how bright it is
LOOK = {
    'night': dict(amb=tint('#a9b4cc', .74), front=tint('#c3c4d0', .24), lamp=tint('#ffd9a8', .60), bounce=tint('#ffd2a0', .62), mon=tint('#9db9ff', .085), spill=tint('#7f9cff', .060), win=tint('#8ea9dc', .030), sky=('night', 1.0), bulb=tint('#ffe3b8', 1.6)),
    'dusk': dict(amb=tint('#bcc4d6', 1.35), front=tint('#c8cad6', .5), lamp=tint('#ffdcae', .52), bounce=tint('#ffd6a8', .26), mon=tint('#a8c0ff', .07), spill=tint('#8ea6ff', .045), win=tint('#c4c2cf', .30), sky=('dusk', .62), bulb=tint('#ffe6c0', 1.6)),
    # tonight's opening: the sun setting into the rain. Warm only where the sun reaches; everything else keeps its own colour, shadows lean blue-violet
    'afternoon': dict(amb=tint('#cbc6d2', 1.7), front=tint('#ecdfd0', .8), lamp=tint('#ffd9a8', .34), bounce=tint('#ffd2a0', .18), mon=tint('#a8c0ff', .05), spill=tint('#9fb0e8', .03), win=tint('#ffc190', 1.0), sun=tint('#ffad5c', 5.4), patch=tint('#ffb068', 1.7), sky=('sunset', 1.55), bulb=tint('#ffe6bc', 1.2)),
    'afternoon_out': dict(amb=tint('#a9abca', .66), front=tint('#b8b4c4', .18), mon=tint('#a8c0ff', .08), spill=tint('#9fb0e8', .06), win=tint('#ffb98c', .36), sun=tint('#ffa454', 3.6), patch=tint('#ffa65e', 1.1), sky=('sunset', 1.15)),
    # on the way to night: the sun is gone, what is left is pink going violet
    'twilight': dict(amb=tint('#a6a2cc', 1.12), front=tint('#c4bccc', .42), lamp=tint('#ffd9a8', .5), bounce=tint('#ffd2a0', .4), mon=tint('#9db9ff', .07), spill=tint('#8ea2f4', .045), win=tint('#e8a4bc', .5), sun=tint('#ff9c8c', 1.0), patch=tint('#ff9a94', .42), sky=('twilight', 1.05), bulb=tint('#ffe3b8', 1.4)),
    'twilight_out': dict(amb=tint('#8a8cc0', .5), front=tint('#9c9cc4', .13), mon=tint('#96b0ff', .1), spill=tint('#86a0ff', .075), win=tint('#d898b8', .28), sun=tint('#ff9490', .6), patch=tint('#ff9494', .26), sky=('twilight', .8)),
    'day': dict(amb=tint('#dfe3ea', 2.9), front=tint('#e8e6e4', 1.45), mon=tint('#b4c8ff', .05), win=tint('#e2e8f0', 1.05), sky=('day', 1.0), bulb=tint('#d8d4cc', .5)),
    'out': dict(amb=tint('#7088b8', .34), front=tint('#8494c0', .10), mon=tint('#86a8ff', .11), spill=tint('#6f92ff', .085), win=tint('#86a4e0', .055), sky=('night', .85)),
    'dusk_out': dict(amb=tint('#8094bc', .5), front=tint('#93a0c4', .12), mon=tint('#90acff', .10), spill=tint('#7f9aff', .07), win=tint('#aab0c8', .16), sky=('dusk', .38)),
    'endcard': dict(amb=tint('#94a2c4', .40), front=tint('#aab0c4', .08), lamp=tint('#ffd9a8', .30), bounce=tint('#ffd2a0', .14), spill=tint('#7f9cff', .02), win=tint('#8ea9dc', .03), sky=('night', .75), bulb=tint('#ffe3b8', .9)),
}
cache = {}
def load(n):
    if n not in cache: cache[n] = np.load(CACHE / f'{n}.npy').astype('f4')
    return cache[n]
def mixed(prefix, look, sky=None):
    L, out = LOOK[look], 0
    for k in PASSES + SUN + ['bulb']:
        if k in L: out = out + load(f'{prefix}.{k}') * L[k]
    s = load(f'{prefix}.sky:{L["sky"][0]}') if sky is None else sky
    return out + s * L['sky'][1]
def grade(x):
    x = np.maximum(x, 0); x = x * (1 + x / 1.6 ** 2) / (1 + x)          # soft shoulder
    g = (x @ [.2126, .7152, .0722])[..., None]; x = np.clip(g + (x - g) * .9, 0, 1)
    s = np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
    return np.clip(s * 255 + np.random.default_rng(3).normal(0, .7, s.shape), 0, 255).astype('u1')
def save(a, name, q=90):
    im = a if isinstance(a, Image.Image) else Image.fromarray(a)
    (OUT / name).parent.mkdir(exist_ok=True); im.convert('RGB').save(OUT / name, quality=q, subsampling=0, optimize=True); return im


def figure(day):
    """someone standing outside the window: a head, long hair, shoulders, seen through wet glass"""
    k = 4; w, h = 250, 300; m = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(m); S = lambda *p: [v * k for v in p]
    d.ellipse(S(92, 18, 160, 106), fill=255); d.polygon(S(94, 62, 158, 62, 174, 178, 78, 178), fill=255)
    d.polygon(S(112, 92, 140, 92, 142, 134, 206, 158, 226, 300, 26, 300, 46, 158, 110, 134), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(5 * k)).resize((w, h), Image.LANCZOS)
    a = np.asarray(m) / 255.0 * (.62 if day else .93)
    rgb = np.ones((h, w, 3)) * ([66, 76, 88] if day else [3, 4, 8])
    return Image.fromarray(np.dstack([rgb, a * 255]).astype('u1'), 'RGBA')


def rest_chairs():
    # Roll straight back first, then swivel at the rear position.
    frames = ['yaw0'] + [f'back{cm}' for cm in range(2, 18, 2)]
    frames += [f'turn{deg}' if deg else 'back18' for deg in range(-28, 13, 4)]
    w, h = CHAIR[2] // 2, CHAIR[3] // 2
    sky = np.zeros((CHAIR[3], CHAIR[2], 3), 'f4')
    for light in ('night', 'dusk', 'afternoon', 'twilight', 'day'):
        sheet = Image.new('RGB', (w * 5, h * 4))
        for i, frame in enumerate(frames):
            image = Image.fromarray(grade(mixed(frame, light, sky=sky)))
            sheet.paste(image.resize((w, h), Image.LANCZOS), (i % 5 * w, i // 5 * h))
        save(sheet, f'room_{light}_rest.jpg', 86)
    cache.clear()


def main():
    rest_chairs()
    M = json.loads((CACHE / 'measure.json').read_text()); r1 = lambda v: [r1(q) for q in v] if isinstance(v, (list, tuple)) else round(v, 1)
    pics = {}
    # the curtain hangs over the right edge of the glass: rain stops there
    edge = M['curtain'][0] + 4
    for k in (1, 3): M['window']['panes_poly'][k] = [[min(x, edge), y] for x, y in M['window']['panes_poly'][k]]
    M['window']['glass_bbox'] = [0, 0, edge, max(y for q in M['window']['panes_poly'] for _, y in q)]
    for name, look in (('room_night', 'night'), ('room_dusk', 'dusk'), ('room_afternoon', 'afternoon'), ('room_afternoon_out', 'afternoon_out'), ('room_twilight', 'twilight'), ('room_twilight_out', 'twilight_out'), ('room_day', 'day'), ('room_night_out', 'out'), ('room_dusk_out', 'dusk_out'), ('room_endcard', 'endcard')):
        pics[name] = save(grade(mixed('room', look)), name + '.jpg')
    save(pics['room_day'], 'room_endcard_day.jpg')

    # the curtain and the window while nobody looks
    pane = M['window']['panes_poly'][3]; px0, px1 = pane[0][0], min(pane[1][0], edge); base_y = pane[2][1]
    mask = Image.new('L', (W, H)); ImageDraw.Draw(mask).polygon([tuple(p) for p in pane], fill=255)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in M['window']['panes_poly'][1]], fill=255)
    figs = {'night': {}, 'day': {}}
    def crop_in(pic, prefix, look):
        im = pic.copy(); im.paste(Image.fromarray(grade(mixed(prefix, look))), CURTAIN[:2]); return im
    def with_fig(pic, day, s, cloth):
        f = figure(day); w, h = int(f.width * s), int(f.height * s); f = f.resize((w, h), Image.LANCZOS)
        lay = Image.new('RGBA', (W, H)); at = (int((px0 + px1) / 2 - w / 2), int(base_y - h)); lay.paste(f, at)
        lay.putalpha(Image.fromarray((np.asarray(lay.getchannel('A')) / 255.0 * np.asarray(mask)).astype('u1')))
        front = np.zeros((H, W), 'u1'); x, y, cw, ch = CURTAIN; g = cloth  # the cloth stays in front of the glass
        if g is not None: front[y:y + ch, x:x + cw] = g
        lay.putalpha(Image.fromarray(np.where(front > 0, 0, np.asarray(lay.getchannel('A'))).astype('u1')))
        out = pic.convert('RGBA'); out.alpha_composite(lay); return out.convert('RGB'), at, f
    for t, look, out in (('night', 'night', 'out'), ('day', 'day', None)):
        c1 = crop_in(pics[f'room_{t}'], 'open', look); save(c1, f'creep/room_{t}_c1.jpg')
        c2 = crop_in(pics[f'room_{t}'], 'press', look); save(c2, f'creep/room_{t}_c2.jpg')
        if out: save(crop_in(pics['room_night_out'], 'open', out), 'creep/room_night_c1_out.jpg'); save(crop_in(pics['room_night_out'], 'press', out), 'creep/room_night_c2_out.jpg')
        # where the glass shows no sky at all it is covered by cloth, plant or frame
        cloth = (load('press.sky:day').max(2) < 1e-4).astype('u1')
        c5, at, f = with_fig(c2, t == 'day', .82, cloth); save(c5, f'creep/room_{t}_c5.jpg')
        if t == 'night': c5m, _, _ = with_fig(c2, False, 1.12, cloth); save(c5m, 'creep/room_night_c5m.jpg')
        clean, at, f = with_fig(pics[f'room_{t}'], t == 'day', .95, None)
        lay = Image.new('RGBA', (W, H)); lay.paste(f, at); lay.putalpha(Image.fromarray((np.asarray(lay.getchannel('A')) * (np.asarray(mask) / 255.0) * (load('room.sky:day').max(2) > 1e-4)).astype('u1')))
        b = lay.getbbox(); lay.crop(b).save(OUT / f'creep/fig_window_{t}.png'); figs[t]['window'] = dict(file=f'fig_window_{t}.png', rect=list(b))

    # act two only ever finds the curtain pulled open while it is still light
    for t in ('afternoon', 'twilight'):
        for o in ('', '_out'): save(crop_in(pics[f'room_{t}{o}'], 'open', t + o), f'creep/room_{t}_c1{o}.jpg')

    # the chair alone, at every angle it turns through
    for t, look in (('night', 'night'), ('dusk', 'dusk'), ('afternoon', 'afternoon'), ('twilight', 'twilight'), ('day', 'day')):
        cw, ch = CHAIR[2] // 2, CHAIR[3] // 2; sheet = Image.new('RGB', (cw * 6, ch * 4))
        sky = np.zeros((CHAIR[3], CHAIR[2], 3), 'f4')
        for i, y in enumerate(YAWS): sheet.paste(Image.fromarray(grade(mixed(f'yaw{y}', look, sky=sky))).resize((cw, ch), Image.LANCZOS), (i % 6 * cw, i // 6 * ch))
        save(sheet, f'room_{t}_chair.jpg', 86)

    old = json.loads((OUT / 'creep/creep.json').read_text())
    for t in ('night', 'day'):
        # the half face between frame and cloth
        f = Image.open(SRC / f'fig_curtain_{t}.png').convert('RGBA'); x0, y0 = int(M['curtain'][0]) + 4, 62
        f.putalpha(Image.fromarray((np.asarray(f.getchannel('A')) * np.clip(np.arange(f.width) / 16, 0, 1)).astype('u1')))  # her hair thins out over the glass
        f.save(OUT / f'creep/fig_curtain_{t}.png'); figs[t]['curtain'] = dict(file=f'fig_curtain_{t}.png', rect=[x0, y0, x0 + f.width, y0 + f.height])
        # the one in the corner, behind the books and the desk
        f = Image.open(SRC / f'fig_corner_{t}.png'); f = f.resize((f.width, int(f.height * 1.1)), Image.LANCZOS)
        lay = Image.new('RGBA', (W, H)); lay.paste(f, (0, 70)); hide = Image.new('L', (W, H), 255); d = ImageDraw.Draw(hide)
        d.polygon([tuple(p) for p in M['occluders']['books']], fill=0); d.rectangle([0, M['desk_far_edge_y'], W, H], fill=0)
        lay.putalpha(Image.fromarray((np.asarray(lay.getchannel('A')) * (np.asarray(hide) / 255.0)).astype('u1')))
        b = lay.getbbox(); lay.crop(b).save(OUT / f'creep/fig_corner_{t}.png'); figs[t]['corner'] = dict(file=f'fig_corner_{t}.png', rect=list(b))
        old[t]['figs'] = figs[t]
    for t in ('afternoon', 'twilight'): old[t] = dict(plates={'1': f'room_{t}_c1.jpg'}, outs={'1': f'room_{t}_c1_out.jpg'})
    old['note'] = 'baked by tools/room_bake; states: 1 curtain pulled open, 2 face pressed into it, 5 also someone behind the glass; rect = [x0, y0, x1, y1] in picture px'
    (OUT / 'creep/creep.json').write_text(json.dumps(old, ensure_ascii=False, indent=1) + '\n')
    M = {'note': 'written by tools/room_bake/bake.py mix from site/room.js; px at 1920x1080', **{k: r1(v) if not isinstance(v, dict) else {a: r1(b) for a, b in v.items()} for k, v in M.items()},
         'chair_sheet': {'rect': CHAIR, 'yaw0': YAWS[0], 'step': YAWS[1] - YAWS[0], 'count': len(YAWS), 'cols': 6}}
    (OUT / 'room.json').write_text(json.dumps(M, ensure_ascii=False, separators=(', ', ': ')) + '\n')
