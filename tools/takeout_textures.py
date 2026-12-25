"""《外卖凉了》老楼的贴图：用 img/games/pbr 里现成的扫描图（CC0）改，加上自己画的污渍、小广告、防盗门、窗外。
用法：python3 -B tools/takeout_textures.py（在 Motions 根目录），输出到 assets/momo-games/img/games/takeout/
小广告只画被刮花、撕剩的残片，认不出完整的字和号码。
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1] / 'assets/momo-games/img/games'
PBR, OUT = ROOT / 'pbr', ROOT / 'takeout'
OUT.mkdir(exist_ok=True)
R = np.random.default_rng(6)
FONT = next(p for p in ('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc') if Path(p).exists())


def load(name, w, h, rep=1):
    im = Image.open(PBR / f'{name}.jpg').convert('RGB').resize((w // rep, w // rep), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    return np.tile(a, (h // (w // rep) + 1, rep, 1))[:h, :w]


def fbm(h, w, lo, hi, p=1.8, seed=0):
    """能无缝拼接的云状噪声，0..1；lo..hi 是整张图里的起伏个数"""
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(h) * h, np.fft.fftfreq(w) * w, indexing='ij')
    f = np.hypot(fy, fx); amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1.) ** -p, 0)
    x = np.fft.ifft2(np.fft.fft2(r.standard_normal((h, w))) * amp).real
    x = (x - x.mean()) / x.std()
    return np.clip(x * .18 + .5, 0, 1)


def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lum(a): l = a @ [.3, .59, .11]; return (l / l.mean())[..., None]
def mix(a, b, k): return a * (1 - k[..., None]) + b * k[..., None]
def rgb(*c): return np.array(c, float) / 255


def save(name, a, q=88):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(OUT / name, quality=q); print(name, a.shape[:2])


def normal(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


# ---------- 白灰墙：发黄，返潮，鼓包掉皮
N = 1024
chips = load('damaged_plaster_diff', N, N, 2) * .82
lime = rgb(196, 190, 172) * lum(load('painted_plaster_wall_diff', N, N, 2)) ** 1.6
lime = mix(lime, rgb(150, 132, 100) * lum(load('painted_plaster_wall_diff', N, N)), smooth(fbm(N, N, 1, 14, 1.6, 1), .55, .86) * .55)
lime = mix(lime, rgb(96, 92, 80), smooth(fbm(N, N, 2, 60, 1.3, 2), .62, .95) * .4)
m = fbm(N, N, 3, 120, 1.35, 3); peel = smooth(m, .70, .725)
edge = smooth(m, .675, .70) * (1 - peel)
wall = mix(mix(lime, chips, peel), lime * 1.12, edge * .8)
streak = smooth(fbm(8, N, 3, 260, .7, 4).mean(0), .53, .62)[None, :] * smooth(fbm(N, N, 1, 7, 1.5, 5), .45, .8)
save('wall.jpg', wall * (1 - .28 * streak[..., None]))
bump = fbm(N, N, 6, 400, 1.1, 8) * .5 - peel * .55 + load('damaged_plaster_diff', N, N, 2).mean(-1) * peel * .5
save('wall_nor.jpg', normal(bump, 5.), 90)

# ---------- 一米二高的浅绿墙裙：掉漆、鞋印、蹭黑的下半截
H, W = 512, 1024
v = np.linspace(1, 0, H)[:, None]                      # 1 顶边，0 踢脚
tint = lum(load('green_metal_rust_diff', W, H)) ** .6 * lum(load('painted_plaster_wall_diff', W, H, 2)) ** 1.2
paint = rgb(104, 134, 118) * tint
paint = mix(paint, rgb(74, 92, 82), smooth(fbm(H, W, 1, 18, 1.5, 11), .5, .85) * .6)
m = fbm(H, W, 4, 160, 1.25, 12) + .10 * (1 - v) ** 2
peel = smooth(m, .685, .70)
under = mix(rgb(190, 184, 166) * lum(load('painted_plaster_wall_diff', W, H, 2)), load('damaged_plaster_diff', W, H, 2) * .75, smooth(m, .74, .76))
dado = mix(paint, under, peel)
dado = mix(dado, paint * .55, smooth(m, .67, .685) * (1 - peel) * .7)
dado *= (1 - .45 * smooth(1 - v, .62, 1.0) * (.6 + .4 * fbm(H, W, 3, 60, 1.2, 13)))[..., None]
im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
for _ in range(46):                                    # 鞋蹭的、家具磕的
    x, y, a, l = R.uniform(0, W), H * R.uniform(.45, .97), R.uniform(-.5, .5), R.uniform(12, 90)
    d.line([x, y, x + l * np.cos(a), y + l * np.sin(a)], fill=int(R.uniform(60, 190)), width=int(R.uniform(1, 5)))
dado = mix(dado, rgb(34, 34, 32), np.asarray(im.filter(ImageFilter.GaussianBlur(1.2)), float) / 255 * .6)
dado = mix(dado, rgb(58, 74, 66), (v[:, 0][:, None] > .965) * np.ones((1, W)) * .8)     # 顶上那道分色线
save('dado.jpg', dado)
save('dado_nor.jpg', normal(fbm(H, W, 10, 300, 1.1, 14) * .3 - peel * .8, 4.), 90)

# ---------- 踏步：中间磨得发亮，两边积灰，前沿磕豁了，两道防滑槽
def concrete(w, h, seed):
    a = load('painted_plaster_wall_diff', w, w, 2)[:h] ** 1.1
    c = rgb(132, 128, 120) * lum(a) ** 2.2
    c = mix(c, rgb(84, 80, 72), smooth(fbm(h, w, 2, 40, 1.3, seed), .55, .9) * .7)
    grain = R.standard_normal((h, w)); c *= (1 + .07 * grain)[..., None]
    return c


W, H = 1024, 256
u = np.linspace(-1, 1, W)[None, :]; v = np.linspace(1, 0, H)[:, None]    # v 0 前沿，1 靠踢面
t = concrete(W, H, 21)
worn = np.exp(-(u / .52) ** 2) * smooth(1 - v, .1, .8)
t = t * (1 + .42 * worn * (.7 + .6 * fbm(H, W, 3, 50, 1.2, 22)))[..., None]
dirt = np.clip(smooth(np.abs(u), .72, 1) * .75 + smooth(v, .72, 1.) * .8, 0, .9) * (.7 + .5 * fbm(H, W, 4, 90, 1.1, 23))
t = mix(t, rgb(36, 33, 29), np.clip(dirt, 0, .92))
for y0 in (.13, .21):
    t = mix(t, rgb(40, 37, 33), np.exp(-((v - y0) / .012) ** 2) * (np.abs(u) < .94) * .8)
nick = smooth(fbm(H, W, 6, 120, 1.1, 24), .56, .6) * smooth(1 - v, .93, .985)
t = mix(t, rgb(176, 168, 152), nick * .8)
t *= (1 + .5 * np.exp(-((v) / .03) ** 2))[..., None]
save('tread.jpg', t)
H = 160; v = np.linspace(1, 0, H)[:, None]
r = concrete(W, H, 31) * .82
r *= (1 - .62 * smooth(1 - v, .55, 1.))[..., None]
for _ in range(60):
    x, y, s = R.uniform(0, W), R.uniform(20, H - 30), R.uniform(6, 26)
    yy, xx = np.ogrid[:H, :W]; r = mix(r, rgb(40, 38, 35), np.exp(-(((xx - x) / s) ** 2 + ((yy - y) / (s * .35)) ** 2)) * R.uniform(.15, .5))
save('riser.jpg', r)
N = 1024
fl = concrete(N, N, 41)
cr = load('cracked_concrete_diff', N, N, 1); k = smooth(-(cr.mean(-1) - cr.mean()), .10, .24)
fl = mix(fl, rgb(48, 44, 38), k * .75)
fl = mix(fl, rgb(60, 55, 47), smooth(fbm(N, N, 1, 22, 1.4, 42), .52, .85) * .65)
save('floor.jpg', fl)
save('floor_nor.jpg', normal(fbm(N, N, 20, 480, .9, 43) * .25 - k * .6, 4.), 90)

# ---------- 防盗门：深红漆，压出来的花格，猫眼和锁另做
W, H = 512, 1024
h = np.zeros((H, W))
def panel(x0, y0, x1, y1, depth=1., b=14):
    yy, xx = np.mgrid[:H, :W]
    d_ = np.minimum.reduce([xx - x0, x1 - xx, yy - y0, y1 - yy]).astype(float)
    return depth * np.clip(d_ / b, 0, 1)
for x0, y0, x1, y1 in ((52, 60, 460, 380), (52, 560, 460, 960)):
    h += panel(x0, y0, x1, y1); h -= panel(x0 + 44, y0 + 44, x1 - 44, y1 - 44, .8, 22)
h += panel(52, 420, 460, 520, .8)
base = load('rusty_painted_metal_diff', 512, 1024)
ruddy = rgb(98, 38, 32) * lum(load('green_metal_rust_diff', 512, 1024)) ** .9
rust = smooth(fbm(H, W, 3, 90, 1.25, 51) + .12 * smooth(np.linspace(0, 1, H)[:, None], .86, 1.), .72, .76)
door = mix(ruddy, base * [.5, .42, .36], rust)
door *= (1 - .3 * smooth(fbm(H, W, 1, 12, 1.5, 52), .5, .9))[..., None]
yy = np.linspace(0, 1, H)[:, None]; xx = np.linspace(0, 1, W)[None, :]
door = mix(door, door * 1.5 + .03, np.exp(-(((xx - .87) / .09) ** 2 + ((yy - .5) / .07) ** 2)) * .5)       # 手摸亮的那一块
save('door.jpg', door)
save('door_nor.jpg', normal(np.asarray(Image.fromarray((h / max(1, h.max()) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2)), float) / 255 * 6 + fbm(H, W, 10, 200, 1.1, 53) * .12, 3.), 90)

# ---------- 窗外：下着毛毛雨的夜，对面楼零星几盏灯，隔着一层脏玻璃
W, H = 768, 640
yy = np.linspace(0, 1, H)[:, None]
sky = rgb(9, 13, 22) * (1 - yy)[..., None] + rgb(26, 27, 33) * yy[..., None]
sky = np.repeat(sky, W, 1) if sky.shape[1] == 1 else sky
im = Image.fromarray((sky * 255).astype('uint8')); d = ImageDraw.Draw(im)
def lamp(): k = R.uniform(.45, 1); return tuple(int(q * k) for q in ((214, 160, 92) if R.random() < .75 else (150, 176, 196)))
for x0, x1, y0, c in ((-20, 210, 250, (11, 12, 16)), (190, 430, 170, (8, 9, 13)), (420, 600, 300, (12, 13, 17)), (580, 800, 210, (9, 10, 14))):
    d.rectangle([x0, y0, x1, H], fill=c)
    for yw in range(y0 + 22, H - 60, 40):
        for xw in range(x0 + 16, x1 - 24, 34):
            p = R.random()
            if p < .07: d.rectangle([xw, yw, xw + 17, yw + 21], fill=lamp())
            elif p < .75: d.rectangle([xw, yw, xw + 17, yw + 21], fill=(5, 6, 8))
glow = np.asarray(im.filter(ImageFilter.GaussianBlur(14)), float) / 255; sharp = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)), float) / 255
win = sharp * .75 + glow * .9
drop = Image.new('L', (W, H), 0); d = ImageDraw.Draw(drop)
for _ in range(900):
    x, y, s = R.uniform(0, W), R.uniform(0, H), R.uniform(.6, 2.6); d.ellipse([x - s, y - s, x + s, y + s * 1.3], fill=int(R.uniform(40, 190)))
for _ in range(26):
    x, y = R.uniform(0, W), R.uniform(0, H * .7)
    for q in range(int(R.uniform(20, 90))): x += R.uniform(-.7, .7); d.ellipse([x - 1.3, y + q * 2, x + 1.3, y + q * 2 + 3], fill=90)
dr = np.asarray(drop.filter(ImageFilter.GaussianBlur(.6)), float) / 255
win = win + dr[..., None] * rgb(80, 96, 116) * .55
win = mix(win, rgb(30, 30, 30), smooth(fbm(H, W, 2, 40, 1.4, 61), .55, .9) * .35)
save('night.jpg', win)

# ---------- 小广告、水渍、手蹭的黑印：一张透明的图集，四列两行，每格 256
S = 256; atlas = Image.new('RGBA', (S * 4, S * 2), (0, 0, 0, 0))
def scrape(im, n, w0, w1):
    a = np.asarray(im).copy(); k = Image.new('L', im.size, 255); d = ImageDraw.Draw(k)
    for _ in range(n):
        x, y = R.uniform(0, S), R.uniform(0, S); l, th = R.uniform(40, 200), R.uniform(-.5, .5)
        d.line([x, y, x + l * np.cos(th), y + l * np.sin(th)], fill=0, width=int(R.uniform(w0, w1)))
    keep = np.asarray(k.filter(ImageFilter.GaussianBlur(.8)), float) / 255 * smooth(fbm(S, S, 3, 90, 1.1, int(R.integers(1e6))), .30, .42)
    a[..., 3] = (a[..., 3] * keep).astype('uint8'); return Image.fromarray(a)
def scrawl(d, x, y, size, col, n):                                # 像字又认不出的笔画
    for i in range(n):
        cx = x + i * size * 1.05
        for _ in range(7):
            a = (cx + R.uniform(0, size), y + R.uniform(0, size)); horizontal = R.random() < .55
            b = (a[0] + (R.uniform(.3, .8) * size if horizontal else R.uniform(-.1, .1) * size), a[1] + (R.uniform(-.06, .06) * size if horizontal else R.uniform(.3, .7) * size))
            d.line([a, (min(b[0], cx + size), min(b[1], y + size))], fill=col, width=max(2, int(size * .11)))
def ad(col, ink, frame, seedn):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); y0, y1 = 64, 196
    if col: d.rectangle([14, y0, S - 14, y1], fill=col)
    if frame: d.rectangle([20, y0 + 6, S - 20, y1 - 6], outline=ink, width=4)
    scrawl(d, 34, y0 + 18, 42, ink, 4); scrawl(d, 32, y1 - 48, 25, ink, 7)
    return scrape(im.rotate(R.uniform(-7, 7), Image.BICUBIC), seedn, 4, 15)
cells = [ad((214, 206, 180, 255), (150, 30, 26, 255), True, 13), ad(None, (32, 48, 108, 235), True, 9), ad((176, 160, 92, 255), (28, 28, 30, 255), False, 15), ad(None, (140, 26, 24, 225), False, 8)]
# 撕剩的白纸
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); n = fbm(S, S, 2, 40, 1.4, 77); yy, xx = np.mgrid[:S, :S] / S
k = smooth(n - 1.1 * np.maximum(np.abs(xx - .5), np.abs(yy - .5)), .06, .075)
cells.append(Image.fromarray(np.dstack([np.repeat((190 + 50 * fbm(S, S, 4, 90, 1.2, 78))[..., None], 3, 2) * [1, .97, .88], k * 235]).clip(0, 255).astype('uint8')))
# 渗水的黄渍
n = fbm(S, S, 1, 26, 1.5, 79); r_ = np.hypot(xx - .5, (yy - .42) * .8)
ring = np.exp(-((r_ + (n - .5) * .5 - .30) / .022) ** 2) * .8 + smooth(.32 - r_ - (n - .5) * .5, 0, .2) * .35
cells.append(Image.fromarray(np.dstack([np.full((S, S, 3), (92, 70, 40)), (ring * 190).clip(0, 255)]).astype('uint8')))
# 手一路扶上去蹭的黑印
n = fbm(S, S, 2, 60, 1.2, 80); k = np.exp(-((yy - .5) / .13) ** 2) * smooth(n, .38, .75) * smooth(.5 - np.abs(xx - .5), 0, .2)
cells.append(Image.fromarray(np.dstack([np.full((S, S, 3), (30, 28, 25)), k * 200]).astype('uint8')))
# 褪了色的门神纸：只剩红底子
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); d.polygon([(128, 12), (244, 128), (128, 244), (12, 128)], fill=(138, 34, 28, 245)); d.polygon([(128, 30), (226, 128), (128, 226), (30, 128)], outline=(196, 152, 70, 200), width=4)
cells.append(scrape(im, 9, 5, 22))
for i, c in enumerate(cells): atlas.paste(c, (i % 4 * S, i // 4 * S))
atlas.save(OUT / 'decal.png'); print('decal.png')

# ---------- 塑料袋：长褶子（底下鼓着平，越往袋口越密，都朝提手收），和透出来的那只圆碗
H, W = 512, 1024
yy, xx = np.mgrid[:H, :W]; t = 1 - yy / H; u = xx / W
warp = (fbm(H, W, 1, 9, 1.5, 91) - .5) * .5
fold = np.zeros((H, W))
for k, amp, sd in ((9, .7, 1), (17, .55, 2), (31, .35, 3)):
    fold += amp * np.abs(np.sin((u + warp * (.16 + .1 * (1 - t))) * np.pi * k + sd * 1.7)) ** .55 * smooth(t, .28, .95)
crease = np.abs(fbm(H, W, 1, 22, 1.6, 92) - .5) * 2
fold += (1 - crease) ** 7 * .55 * (1 - .4 * t)
fold = np.asarray(Image.fromarray((np.clip(fold / 2.2, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.6)), float) / 255
save('crumple_nor.jpg', normal(fold, 26.), 92)
bowl = smooth(t, .05, .09) * (1 - smooth(t, .40, .44)); rim = np.exp(-((t - .42) / .012) ** 2)
col = np.ones((H, W, 3)) * rgb(224, 219, 206)
col = mix(col, rgb(176, 152, 118), bowl * .55); col = mix(col, rgb(120, 104, 84), rim * .5)
col *= (.86 + .2 * fold)[..., None]
save('bag.jpg', col)
# 纸箱
N = 512; c = rgb(128, 96, 62) * lum(load('painted_plaster_wall_diff', N, N, 2)) ** .8
c *= (1 + .035 * np.sin(np.arange(N) / N * 2 * np.pi * 60))[None, :, None]
c = mix(c, rgb(70, 52, 34), smooth(fbm(N, N, 1, 30, 1.4, 95), .58, .85) * .6)
c[int(N * .16):int(N * .28)] = c[int(N * .16):int(N * .28)] * .45 + rgb(168, 140, 96) * .5
save('carton.jpg', c)
