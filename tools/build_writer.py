#!/usr/bin/env python3
"""假房间里背对门写题的人：Microsoft Rocketbox（MIT）的 Male_Adult_02，衣服改成旧条纹睡衣。
脸有两张，用哪张由页面挑，都经得起贴着看：paper 是一张撕下来的作业纸，字全糊了；hole 是一个往里凹的黑洞。
两张脸各带一个变形：纸往里吸，绷出眼窝和张开的嘴；洞底那几根东西往外伸。
用法：build_writer.py <FBX2glTF 转出的 glb 目录> <原始 tga 目录>"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, RBFInterpolator

glbs, sources = Path(sys.argv[1]), Path(sys.argv[2]) / 'Male_Adult_02'
out = Path(__file__).resolve().parent.parent / 'site/models/residents/writer.glb'
raw = (glbs / 'Male_Adult_02.glb').read_bytes()
n = struct.unpack('<I', raw[12:16])[0]
doc, blob = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])
rng = np.random.default_rng(3)
TYPES = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
FACE = (255, 168, 92, 95)       # 512 贴图上的脸：中心和半径，发际线到下巴


def read(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]
    w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(bytes(blob), TYPES[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)


def view(data):
    while len(blob) % 4: blob.append(0)
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
    blob.extend(data)
    return len(doc['bufferViews']) - 1


def write(array, kind):
    array = np.ascontiguousarray(array)
    code = 5125 if kind == 'SCALAR' else 5126
    array = array.astype(TYPES[code])
    doc['accessors'].append({'bufferView': view(array.tobytes()), 'componentType': code, 'count': len(array), 'type': kind,
                             **({'min': array.min(0).tolist(), 'max': array.max(0).tolist()} if kind == 'VEC3' else {})})
    return len(doc['accessors']) - 1


# ---------------------------------------------------------------- 贴图
def load(part): return Image.open(next(sources.glob(f'*_{part}.tga')))
def noise(size, cell, lo, hi):
    g = Image.fromarray(rng.uniform(lo, hi, (size // cell + 1,) * 2).astype('u1')).resize((size, size), Image.BICUBIC)
    return np.asarray(g, float)


def pajamas():
    im = load('body_color').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    a = np.asarray(im, float); lum = a.mean(2)
    y, x = np.mgrid[:1024, :1024]
    shirt = (y < 868) & ~((x > 236) & (x < 334) & (y > 700)) & ~((x > 690) & (x < 790) & (y > 700))
    trousers = shirt & (y < 470) & ((x < 312) | (x > 712))
    shade = np.where(trousers, lum / 34, lum / 165)
    shade = np.clip(shade, .35, 1.25) ** np.where(trousers, .55, .9)
    # 洗旧了的蓝灰底，细白条、深条相间；一条一条顺着身子往下
    stripe = np.interp((x % 26), [0, 2, 3, 11, 12, 15, 16, 25], [1, 1, .52, .52, .8, .8, .52, .52])
    base = np.stack([stripe * 132, stripe * 143, stripe * 158], 2)
    worn = noise(1024, 64, 205, 255) / 255 * noise(1024, 5, 225, 255) / 255
    cloth = base * (shade * worn)[..., None]
    skin = a * np.array([.42, .43, .42]) + lum[..., None] * .08
    rest = np.where((y > 868)[..., None], skin, a * .22)
    neck = np.hypot(x - 512, y - 468) < 44              # 领口里是皮肤
    done = np.where((shirt & ~neck)[..., None], cloth, rest)
    return Image.fromarray(np.clip(done, 0, 255).astype('u1'))


# ---------------------------------------------------------------- 贴着看的两张脸
# 两张脸都是另外铺的一层网格：从正中往外一圈一圈，按抹平了的脸走。坐标用贴图上的位置。
CUT = .9                          # 皮挖到半径的多少
SPAN = 1.16                       # 脸这一块贴图铺到半径的多少倍
HANDS = Path(__file__).resolve().parents[2] / 'site/fonts/longcang-gb1.woff2'


def facets(size, points, seed):
    """揉过的纸：一片一片的小平面，交界处就是折痕。"""
    r = np.random.default_rng(seed); q = r.uniform(-.1, 1.1, (points, 2)) * size
    y, x = np.mgrid[:size, :size]
    return LinearNDInterpolator(q, r.uniform(-1, 1, points), 0)(x, y)


def crumple(size=1280):
    y, x = np.mgrid[:size, :size] / size - .5
    h = facets(size, 60, 5) * .0030 + facets(size, 260, 6) * .0011 + facets(size, 900, 7) * .0003
    for ang, off, deep in ((.04, .05, .0030), (1.60, -.09, .0036), (.82, .17, .0016)):     # 叠过的印子
        d = np.abs(x * np.sin(ang) - y * np.cos(ang) - off); h -= deep * np.exp(-d / .03)
    return ndimage.gaussian_filter(h, .8)


def torn(theta, size=4096):
    """撕出来的边：每个方向撕到哪儿。"""
    t = np.linspace(0, 2 * np.pi, size, endpoint=False); r = np.random.default_rng(11); k = np.zeros(size)
    for f, amp in ((2, .034), (3, .030), (5, .018), (8, .008)):
        k += amp * np.sin(f * t + r.uniform(0, 6.28))
    jag = np.interp(t, np.sort(r.uniform(0, 2 * np.pi, 70)), r.uniform(-.022, .022, 70), period=2 * np.pi) + np.interp(t, np.sort(r.uniform(0, 2 * np.pi, 260)), r.uniform(-.008, .008, 260), period=2 * np.pi)
    k += jag                              # 一截一截地扯，不是波浪
    return .94 + np.interp(np.mod(theta, 2 * np.pi), t, k, period=2 * np.pi)


def paper(size=1280):
    """作业纸：横格、写满的字，被湿手抹过，糊得一个都认不出来，只剩一行一行的墨。"""
    r = np.random.default_rng(3); im = Image.new('L', (size, size), 0); d = ImageDraw.Draw(im)
    font = TTFont(HANDS); known = [chr(c) for c in font.getBestCmap() if 0x4e00 <= c < 0x9fa5]; font.flavor = None
    raw = io.BytesIO(); font.save(raw)
    step = 50
    for row, y in enumerate(range(-20, size, step)):
        x = int(r.integers(-30, 10))
        while x < size:
            big = int(r.integers(44, 54)); raw.seek(0)
            if r.random() < .93: d.text((x, y + r.integers(-3, 4)), known[int(r.integers(len(known)))], font=ImageFont.truetype(raw, big), fill=255)
            x += int(big * .84)
    ink = np.asarray(im, float) / 255
    y, x = np.mgrid[:size, :size]
    # 字先在原地洇开，再往左下拖；哪儿湿哪儿糊得厉害
    warp = [ndimage.gaussian_filter(r.standard_normal((size, size)), 9) * 62 for _ in range(2)]
    ink = ndimage.map_coordinates(ink, [y + warp[0], x + warp[1]], order=1, mode='reflect')
    wet = np.clip(noise(size, 210, 0, 255) / 255 * 1.5 - .12, .25, 1)
    drag = lambda n: np.mean([ndimage.shift(ink, (k * .8, -k * .34), order=1, mode='reflect') for k in range(0, n, 3)], 0)
    # 干的地方只洇了一点，湿的地方拖成一片灰，还有几处整滴水泡开
    drop = np.clip((noise(size, 150, 0, 255) / 255 - .62) / .12, 0, 1)
    dry = ndimage.gaussian_filter(ink, 2.4) * 1.05 + ndimage.gaussian_filter(ink, 6) * .35
    ink = dry * (1 - wet) + (ndimage.gaussian_filter(drag(22), 1.6) * .75 + drag(150) * .75) * wet
    ink = np.clip(ink * (1 - drop) + ndimage.gaussian_filter(ink, 16) * 1.3 * drop, 0, 1)
    base = np.array([196., 189., 170.]) * np.ones((size, size, 3))
    line = np.exp(-(((y - 34) % step) / 1.3) ** 2)[..., None] * .45
    base = base * (1 - line) + np.array([118, 128, 140]) * line
    grain = 1 + (r.standard_normal((size, size)) * .5 + ndimage.gaussian_filter(r.standard_normal((size, size)), 1.5) * 2.4) * .035
    stain = noise(size, 180, 0, 255) / 255; ring = np.exp(-((stain - .56) / .018) ** 2) * .16 + np.clip(stain - .56, 0, 1) * .45   # 水渍，干了留一圈黄边
    base *= (grain * (1 - ring * .8))[..., None]
    base[..., 2] *= 1 - ring * .5
    base = base * (1 - ink[..., None] * .93) + np.array([26, 27, 38]) * ink[..., None] * .93
    # 折痕：棱上磨白，沟里积灰
    h = crumple(size); gy, gx = np.gradient(h * size / .2)
    curve = ndimage.gaussian_laplace(h, 2.2); curve /= np.abs(curve).max()
    base *= np.clip(1 + (gy * .55 + gx * .3), .5, 1.4)[..., None]
    base += np.clip(-curve * 5 - .5, 0, 1)[..., None] * 34; base *= 1 - np.clip(curve * 5 - .4, 0, 1)[..., None] * .5
    # 撕开的边：里面的纸毛是白的
    u, v = (x / size - .5) * 2 * SPAN, (y / size - .5) * 2 * SPAN
    left = torn(np.arctan2(v, u)) - np.hypot(u, v)
    fibre = np.clip(1 - left / (.030 + noise(size, 14, 0, 255) / 255 * .035), 0, 1)[..., None]
    base = base * (1 - fibre * .8) + np.array([214, 209, 196]) * fibre * .8 * (.86 + .14 * grain[..., None])
    return base * .78


def skin(ring=1, size=1536):
    a = np.asarray(load('head_color').convert('RGB').resize((size, size), Image.LANCZOS), float); lum = a.mean(2, keepdims=True)
    a = np.where(lum < 72, lum * .2, a * .22 + lum * .24)             # 头发压黑，皮肤压灰
    y, x = np.mgrid[:size, :size] / size * 512
    r = np.hypot((x - FACE[0]) / FACE[2], (y - FACE[1]) / FACE[3])
    return a * (1 - .62 * ring * np.exp(-((r - .9) / .085) ** 2))[..., None]  # 挨着脸的那一圈发青发黑


def things(u, v):
    """黑洞底下那几根东西，坐标按脸的半径算。看不出是什么。"""
    k = np.zeros(np.broadcast(u, v).shape)
    for x, y, x2, y2, w in ((-.36, .30, -.20, -.20, .085), (-.12, .36, -.05, -.32, .095), (.13, .33, .10, -.24, .09), (.36, .22, .25, -.10, .08), (-.05, .52, .30, .46, .10)):
        d = np.array([x2 - x, y2 - y]); t = np.clip(((u - x) * d[0] + (v - y) * d[1]) / (d @ d), 0, 1)
        bow = .05 * np.sin(t * np.pi)
        k = np.maximum(k, np.clip(1 - np.hypot(u - x - t * d[0] - bow, v - y - t * d[1]) / w, 0, 1))
    return np.sqrt(k * (2 - k))


def hole(size=1024):
    """黑洞：横着是绕一圈，竖着是从脸皮边上往里走。皮扯破了翻进去，一道一道收紧的褶，越往里越黑。"""
    r = np.random.default_rng(8); y, x = np.mgrid[:size, :size]; s, t = y / size, x / size * 2 * np.pi
    out = rim(s) * tear(s, t); u, v = out * np.cos(t), out * np.sin(t)
    take = lambda a: np.stack([ndimage.map_coordinates(a[..., k], [(FACE[1] + FACE[3] * v) / 512 * len(a), (FACE[0] + FACE[2] * u) / 512 * len(a)], order=1) for k in range(3)], 2)
    fade = np.clip(s / .05, 0, 1)[..., None]
    colour = take(skin()) * (1 - fade) + take(skin(0)) * fade
    ring = lambda n, seed: np.interp(x[0] / size, np.linspace(0, 1, n + 1), (lambda q: np.append(q, q[0]))(np.random.default_rng(seed).uniform(0, 1, n)))[None]
    # 皮被往里扯：一道道往洞里去的皱，靠边一圈发青发紫，破口上是红的
    pull = np.clip((s - .02) / .14, 0, 1)
    colour *= (1 - pull * (.55 * ring(150, 1) ** 2 + .35 * ring(47, 2) ** 3))[..., None]
    colour *= 1 - pull[..., None] ** 2 * np.array([.42, .58, .50])
    wrap = lambda g, a: ndimage.zoom(np.concatenate([g, g[:, :1]], 1), (size / g.shape[0], (size + 1) / (g.shape[1] + 1)), order=3)[:size, :size] * a
    ridge = wrap(r.uniform(-1, 1, (40, 9)), 1) + wrap(r.uniform(-1, 1, (9, 60)), .9)
    raw = np.stack([64 + 24 * ridge, 41 + 17 * ridge, 38 + 16 * ridge], 2).clip(4, 130)
    into = np.clip((s - .165) / .02, 0, 1)[..., None]
    colour = colour * (1 - into) + raw * into
    colour *= np.where(s < .20, 1, .05 + .95 * np.exp(-(s - .20) / .11))[..., None]
    low = np.clip((s - .72) / .05, 0, 1)
    return colour * (1 - low[..., None]) + (low * (2 + 25 * ndimage.gaussian_filter(things(u, v), 5) ** 1.4 * (.8 + .2 * ring(9, 4))))[..., None] * np.array([1, .95, .88])


# 黑洞的截面：s 从 0 到 1，走到半径多少、往里多深（米）。.16 是破口
def rim(s): return np.interp(s, [0, .16, .20, .40, .72, 1], [1.02, .80, .79, .84, .78, 0])
def deep(s): return np.interp(s, [0, .10, .155, .17, .20, .40, .72, .80, 1], [-.0006, -.0010, -.0022, -.0006, .008, .042, .105, .112, .112])
def tear(s, t):
    r = np.random.default_rng(21); q = np.linspace(0, 2 * np.pi, 4096)
    jag = sum(np.interp(q, np.sort(r.uniform(0, 2 * np.pi, n)), r.uniform(-a, a, n), period=2 * np.pi) for n, a in ((9, .07), (34, .045), (120, .016)))
    return 1 + np.interp(np.mod(t, 2 * np.pi), q, jag) * np.clip(s / .16, 0, 1) * np.clip(1 - (s - .17) / .16, .15, 1) * np.clip((1 - s) / .25, 0, 1)


def smooth(prim):
    """把鼻眼嘴抹平：返回皮（挖掉正中），和按贴图位置查抹平了的脸的函数。"""
    pos, uv = read(prim['attributes']['POSITION']).copy(), read(prim['attributes']['TEXCOORD_0'])
    tri = read(prim['indices']).reshape(-1, 3).astype(int)
    px = uv * 512
    organ = (px[:, 1] > 300) & (px[:, 0] < 95) | (px[:, 1] > 415) & (px[:, 0] < 190)                       # 眼球、口腔
    tri = tri[~organ[tri].any(1)]
    r = np.hypot((px[:, 0] - FACE[0]) / FACE[2], (px[:, 1] - FACE[1]) / FACE[3])
    r[organ] = 9
    _, weld = np.unique(np.round(pos, 5), axis=0, return_inverse=True)
    weld = weld.ravel(); m = weld.max() + 1
    P = np.zeros((m, 5)); P[weld] = np.concatenate([pos, uv], 1)      # 贴图坐标跟着一起抹平，横格才是直的
    R = np.full(m, 9.); np.minimum.at(R, weld, r)
    e = np.concatenate([weld[tri[:, [0, 1]]], weld[tri[:, [1, 2]]], weld[tri[:, [2, 0]]]]); e = np.unique(np.concatenate([e, e[:, ::-1]]), axis=0)
    deg = np.bincount(e[:, 0], minlength=m).clip(1)
    inside = R < 1
    # 眼睛和嘴拆掉里面的东西以后剩下的洞：一圈点收成一个点
    once, count = np.unique(np.sort(np.concatenate([weld[tri[:, [0, 1]]], weld[tri[:, [1, 2]]], weld[tri[:, [2, 0]]]]), axis=1), axis=0, return_counts=True)
    edge = once[(count == 1) & inside[once].all(1)]
    loop = np.arange(m)
    for _ in range(80):
        low = np.minimum(loop[edge[:, 0]], loop[edge[:, 1]]); np.minimum.at(loop, edge[:, 0], low); np.minimum.at(loop, edge[:, 1], low)
    holes = [np.flatnonzero(loop == k) for k in np.unique(loop[edge])]
    for _ in range(900):                                              # 鼻子、眼窝、嘴全抹成一张绷紧的面
        mean = np.stack([np.bincount(e[:, 0], P[e[:, 1], k], m) for k in range(5)], 1) / deg[:, None]
        P[inside] = mean[inside]
        for h in holes: P[h] = P[h].mean(0)
    front = np.unique(weld[tri[(r[tri] < 1.5).all(1)]])
    q = np.stack([(P[front, 3] * 512 - FACE[0]) / FACE[2], (P[front, 4] * 512 - FACE[1]) / FACE[3]], 1)
    near = RBFInterpolator(q, P[front, :3], neighbors=24, smoothing=1e-4, kernel='thin_plate_spline')
    # 正中挖掉：洞边上的点都挪到同一圈上，留给另铺的那层盖
    keep = tri[~(R[weld[tri]] < CUT).all(1)]
    lip = np.flatnonzero(R < CUT); d = (P[lip, 3:] * 512 - FACE[:2]) / FACE[2:]; d *= CUT / np.linalg.norm(d, axis=1, keepdims=True).clip(1e-6)
    P[lip, :3] = near(d); P[lip, 1] += .003; P[lip, 3:] = (d * FACE[2:] + FACE[:2]) / 512
    new = P[weld, :3]; N = normals(P[:, :3], weld[keep])
    skin = {'POSITION': write(new, 'VEC3'), 'NORMAL': write(N[weld], 'VEC3'), 'TEXCOORD_0': write(np.where(inside[weld, None], P[weld, 3:], uv), 'VEC2')}
    return skin, write(keep.reshape(-1, 1), 'SCALAR'), near


def normals(P, f):
    N = np.zeros((len(P), 3)); c = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    for k in range(3): np.add.at(N, f[:, k], c)
    return N / np.linalg.norm(N, axis=1, keepdims=True).clip(1e-9)


def dish(near, radius, lift, uv, turns, steps, moved):
    """一圈一圈铺出来的面。radius(s,θ) 走到哪儿，lift(s,θ,u,v) 离脸皮多高（朝外是正），moved 是变形以后的高度。"""
    s, t = np.meshgrid(np.linspace(0, 1, steps), np.arange(turns) * 2 * np.pi / turns, indexing='ij')
    ring = radius(s, t); u, v = ring * np.cos(t), ring * np.sin(t)
    flat = near(np.stack([u, v], 2).reshape(-1, 2)).reshape(steps, turns, 3)
    eps = .02; du = near(np.stack([u + eps, v], 2).reshape(-1, 2)).reshape(steps, turns, 3) - flat; dv = near(np.stack([u, v + eps], 2).reshape(-1, 2)).reshape(steps, turns, 3) - flat
    n = np.cross(du, dv); n /= np.linalg.norm(n, axis=2, keepdims=True); n *= -np.sign(n[..., 1:2])      # 脸朝 -y
    n = n * np.clip(ring, 0, 1)[..., None] * .8 + np.array([0, -1, 0]) * (1 - np.clip(ring, 0, 1)[..., None] * .8); n /= np.linalg.norm(n, axis=2, keepdims=True)
    i, j = np.meshgrid(np.arange(steps - 1), np.arange(turns), indexing='ij'); k = (j + 1) % (turns + 1)
    f = np.stack([i * (turns + 1) + j, (i + 1) * (turns + 1) + j, i * (turns + 1) + k, i * (turns + 1) + k, (i + 1) * (turns + 1) + j, (i + 1) * (turns + 1) + k], 2).reshape(-1, 3)
    shut = lambda a: np.concatenate([a, a[:, :1]], 1).reshape(-1, a.shape[-1])
    made = []
    for h in (lift, moved):
        P = flat + n * h(s, t, u, v)[..., None]
        same = np.stack([i * turns + j, (i + 1) * turns + j, i * turns + (j + 1) % turns, i * turns + (j + 1) % turns, (i + 1) * turns + j, (i + 1) * turns + (j + 1) % turns], 2).reshape(-1, 3)
        N = normals(P.reshape(-1, 3), same)
        if (N[:, 1].reshape(steps, turns)[2:-2].mean()) > 0: N = -N; flip = True
        else: flip = False
        made.append((shut(P), shut(N.reshape(steps, turns, 3))))
    if flip: f = f[:, ::-1]
    count = steps * (turns + 1);     ss = np.repeat(np.linspace(0, 1, steps), turns + 1); tt = np.tile(np.arange(turns + 1) / turns, steps)
    def every(row, **more):
        doc['accessors'].append({'bufferView': view(np.tile(np.array(row, 'u1'), (count, 1)).tobytes()), 'componentType': 5121, 'count': count, 'type': 'VEC4', **more})
        return len(doc['accessors']) - 1
    return {'attributes': {'POSITION': write(made[0][0], 'VEC3'), 'NORMAL': write(made[0][1], 'VEC3'), 'JOINTS_0': every((HEAD, 0, 0, 0)), 'WEIGHTS_0': every((255, 0, 0, 0), normalized=True),
                           'TEXCOORD_0': write(uv(ss, tt, shut(u[..., None])[:, 0], shut(v[..., None])[:, 0]), 'VEC2')},
            'indices': write(f.reshape(-1, 1), 'SCALAR'),
            'targets': [{'POSITION': write(made[1][0] - made[0][0], 'VEC3'), 'NORMAL': write(made[1][1] - made[0][1], 'VEC3')}]}


def sheet(near):
    h = crumple(); size = h.shape[0]
    def high(s, t, u, v):
        x, y = (u / SPAN / 2 + .5) * size, (v / SPAN / 2 + .5) * size
        curl = np.clip(s - .80, 0, 1) / .2; loose = .5 + .5 * np.sin(3 * t + 1) * np.sin(t * 2 + .4)
        return .0065 + ndimage.map_coordinates(h, [y, x], order=1, mode='nearest') * 1.3 + curl ** 2 * (.0075 * loose - .003)
    def sucked(s, t, u, v):      # 底下有东西往里吸：眼窝和张开的嘴陷下去
        pit = lambda x, y, w, k: np.exp(-(np.hypot((u - x) / w, (v - y) / k)) ** 3)
        return high(s, t, u, v) - .017 * (pit(-.40, -.20, .24, .17) + pit(.40, -.20, .24, .17)) - .030 * pit(0, .52, .25, .30)
    return dish(near, lambda s, t: s ** .9 * torn(t), high, lambda s, t, u, v: np.stack([u / SPAN / 2 + .5, v / SPAN / 2 + .5], 1), 192, 44, sucked)


def pit(near):
    a = np.random.default_rng(8).uniform(0, 6.28, 2)
    def walls(s, t, u, v, up=0):
        ring = np.sin(s * 74 + 1.3 * np.sin(2 * t + a[0]) + .9 * np.sin(3 * t + a[1]))        # 一道道收紧的褶
        low = np.clip((s - .72) / .08, 0, 1)
        return -deep(s) + ring * .0045 * np.clip((s - .2) / .08, 0, 1) * np.clip((.74 - s) / .08, 0, 1) + low * things(u, v) * (.016 + .040 * up)
    return dish(near, lambda s, t: rim(s) * tear(s, t), walls, lambda s, t, u, v: np.stack([t, s], 1), 160, 90,
                lambda *q: walls(*q, 1))          # 那几根东西往外伸


body, head, hair = doc['meshes'][0]['primitives']
prims = [body, hair]
HEAD = next(i for i, j in enumerate(doc['skins'][0]['joints']) if doc['nodes'][j]['name'] == 'Bip01 Head')
doc['images'], doc['textures'], doc['materials'] = [], [], []
doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]


def texture(im, fmt='JPEG'):
    buf = io.BytesIO(); im.save(buf, fmt, **({'quality': 86} if fmt == 'JPEG' else {'optimize': True}))
    doc['images'].append({'bufferView': view(buf.getvalue()), 'mimeType': 'image/' + fmt.lower()})
    doc['textures'].append({'source': len(doc['images']) - 1, 'sampler': 0})
    return {'index': len(doc['textures']) - 1}


def material(name, tex, **more):
    doc['materials'].append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .94, 'baseColorTexture': tex}, **more})
    return len(doc['materials']) - 1


body['material'] = material('body', texture(pajamas()), normalTexture=texture(load('body_normal').convert('RGB').resize((1024, 1024), Image.LANCZOS)))
strands = load('opacity_color').resize((1024, 1024), Image.LANCZOS)
dark = strands.convert('L').point(lambda v: int(v * .55)); grey = Image.merge('LA', (dark, strands.getchannel('A')))
hair['material'] = material('hair', texture(grey, 'PNG'), alphaMode='MASK', alphaCutoff=.42, doubleSided=True)
picture = lambda a: texture(Image.fromarray(np.clip(a, 0, 255).astype('u1')))
rest, kept, near = smooth(head)
prims.append({**head, 'attributes': {**head['attributes'], **rest}, 'indices': kept, 'material': material('skin', picture(skin()))})
prims.append({**sheet(near), 'material': material('paper', picture(paper()), doubleSided=True)})
prims.append({**pit(near), 'material': material('hole', picture(hole()), doubleSided=True)})
for p in prims: p['attributes'].pop('COLOR_0', None)
doc['meshes'][0]['primitives'] = prims
# 只留用得上的：原来那颗头的数据不带走
doc.pop('animations', None)
slots = [(q, k) for p in prims for q in [p['attributes'], *p.get('targets', [])] for k in q] + [(p, 'indices') for p in prims] + [(k, 'inverseBindMatrices') for k in doc['skins']]
used = sorted({q[k] for q, k in slots}); doc['accessors'] = [doc['accessors'][i] for i in used]
for q, k in slots: q[k] = used.index(q[k])
old, blob, views = blob, bytearray(), doc['bufferViews']; doc['bufferViews'] = []; moved = {}
for q in doc['accessors'] + doc['images']:
    v = views[q['bufferView']]; at = v.get('byteOffset', 0); key = q['bufferView']
    if key not in moved: moved[key] = view(old[at:at + v['byteLength']]); doc['bufferViews'][-1].update({k: v[k] for k in ('byteStride', 'target') if k in v})
    q['bufferView'] = moved[key]
while len(blob) % 4: blob.append(0)
doc['buffers'] = [{'byteLength': len(blob)}]
text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
out.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text +
                struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print(out, out.stat().st_size // 1024, 'KB')
