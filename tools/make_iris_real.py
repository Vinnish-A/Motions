"""Build the real-eye iris texture for the VRM (v5 climax, two frames).
Takes the iris disc from the real eye photo (img/eye/eye_open.jpg, iris centre from eye.json) and lays it on the
model's iris UV circles (both halves of EyeIris_00.png), with the lid-covered top filled by mirroring and a soft edge."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
EYES = ROOT / 'assets/momo-games/img/eye'
BASE_IRIS = ROOT / 'Legacy/momo-v5/art/model/textures/EyeIris_00.png'
photo = Image.open(EYES / 'eye_open.jpg').convert('RGB')
meta = json.loads((EYES / 'eye.json').read_text())
cx, cy = meta['iris_centre_px']
R = 104                      # iris radius in the photo (px), measured on the 1200x500 frame (inside the limbus)
LID = 150                    # rows above this are under the upper lid / lashes in the photo
P = np.asarray(photo, dtype=np.float32) / 255.0
P = np.power(P, 0.62) * 255.0 * np.array([1.06, 0.98, 0.92])   # lift the dark iris so its texture reads under toon light; a little warmer, like her brown eyes

base = Image.open(BASE_IRIS).convert('RGB')
W, H = base.size
out = np.zeros((H, W, 3), np.float32)
alpha = np.zeros((H, W), np.float32)
# UV circles of the iris (from EyeIris_00_uv_overlay.png): centre and radius in texture px
circles = [((765, 262), (110, 127)), ((258, 262), (110, 127))]   # both drawn irises are tall ellipses
yy, xx = np.mgrid[0:H, 0:W]
for (ux, uy), (urx, ury) in circles:
    dx, dy = (xx - ux) / urx, (yy - uy) / ury
    r = np.sqrt(dx * dx + dy * dy)
    m = r <= 1.08
    sx = cx + dx * R
    sy = cy + dy * R
    # the lid covers the top of the photo iris: fill it with the lower half, mirrored, blending over 14 px so no seam shows
    my = 2 * cy - sy
    w = np.clip((LID + 14 - sy) / 14.0, 0, 1)[..., None]
    def samp(X, Y):
        return P[np.clip(Y, 0, photo.height - 1).astype(int), np.clip(X, 0, photo.width - 1).astype(int)]
    col = samp(sx, sy) * (1 - w) + samp(sx, my) * w
    out[m] = col[m]
    a = np.clip((1.08 - r) / 0.06, 0, 1)               # soft edge, past the drawn iris outline so none of it shows
    alpha = np.maximum(alpha, a)
B = np.asarray(base, dtype=np.float32)
res = out * alpha[..., None] + B * (1 - alpha[..., None])
img = Image.fromarray(np.clip(res, 0, 255).astype(np.uint8))
img.save(EYES / 'iris_real.png', optimize=True)
metadata = {
    'file': 'assets/momo-games/img/eye/iris_real.png', 'size': [W, H],
    'source': 'iris disc from assets/momo-games/img/eye/eye_open.jpg (art agent, GPT Image), centre ' + str([cx, cy]) + f', radius {R}px; gamma 0.62, slight warm tint; lid-covered rows < {LID} mirrored from the lower half',
    'target_uv_ellipses': circles, 'base': 'Legacy/momo-v5/art/model/textures/EyeIris_00.png', 'script': 'tools/make_iris_real.py',
}
(EYES / 'iris_real_metadata.json').write_text(json.dumps(metadata, indent=2) + '\n')
