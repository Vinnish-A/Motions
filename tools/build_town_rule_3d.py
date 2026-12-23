#!/usr/bin/env python3
"""
Programmatic 3D Roblox-Style Narrative Video Generator for `town_rule.mp4` (v4 Voiced & Audio-Synced)
Synchronizes 4-shot 3D R6 character animation, camera cuts, Roblox chat bubbles, and VHS horror effects
millisecond-for-millisecond with the mixed voiceover + sound-design master track (`town_rule_master.wav`).
成片另外垫了 TEMPOREX《Numbers》的前奏：开头 10.2175 秒（四小节）循环，比人声低约 8 分贝，19.56 秒雪花切断时一起停。
重新渲染画面后要再混一次。
"""
import json
import math
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = REPO_ROOT / "assets/momo-games/audio/phone_src"
OUT_MP4_STAGE = REPO_ROOT / "assets/momo-games/video/phone/town_rule.mp4"
OUT_COVER_STAGE = REPO_ROOT / "assets/momo-games/img/phone/town_rule.jpg"
OUT_MP4_PUBLIC = OUT_MP4_STAGE

FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"

DEFAULT_CUES = {
    "fps": 24,
    "duration": 19.781,
    "t_s1_end": 3.363,
    "t_call_start": 5.391,
    "t_freeze": 5.811,
    "t_c2a_start": 7.683,
    "t_s3a_start": 9.891,
    "t_s3b_start": 12.051,
    "t_s4a_start": 13.468,
    "t_s4b_start": 16.137,
    "t_s4c_start": 17.675,
    "t_static_cut": 19.561,
}


def load_font(size: int) -> ImageFont.FreeTypeFont:
    for idx in (2, 0):
        try:
            return ImageFont.truetype(FONT_BOLD, size=size, index=idx)
        except Exception:
            pass
    return ImageFont.load_default()


# ----------------------------- 3D Math & Primitives -----------------------------

def rot_x(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]], dtype=np.float32)


def rot_y(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]], dtype=np.float32)


def rot_z(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], dtype=np.float32)


def trans(x: float, y: float, z: float) -> np.ndarray:
    return np.array([[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]], dtype=np.float32)


def make_box(sx: float, sy: float, sz: float, color, cx: float = 0.0, cy: float = 0.0, cz: float = 0.0, emissive: float = 0.0, no_fog: bool = False):
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    verts = np.array([
        [cx - hx, cy - hy, cz - hz],
        [cx + hx, cy - hy, cz - hz],
        [cx + hx, cy + hy, cz - hz],
        [cx - hx, cy + hy, cz - hz],
        [cx - hx, cy - hy, cz + hz],
        [cx + hx, cy - hy, cz + hz],
        [cx + hx, cy + hy, cz + hz],
        [cx - hx, cy + hy, cz + hz],
    ], dtype=np.float32)
    faces = [
        [4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6],
        [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4],
    ]
    normals = np.array([
        [0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
    ], dtype=np.float32)
    return {
        "verts": verts,
        "faces": faces,
        "normals": normals,
        "color": np.array(color, dtype=np.float32),
        "emissive": emissive,
        "no_fog": no_fog,
    }


def make_cylinder_y(radius: float, height: float, sides: int, color, cy: float = 0.0, emissive: float = 0.0, no_fog: bool = False):
    hy = height * 0.5
    verts = []
    for y in (-hy, hy):
        for i in range(sides):
            ang = (2.0 * math.pi * i) / sides
            verts.append([radius * math.sin(ang), cy + y, radius * math.cos(ang)])
    verts = np.array(verts, dtype=np.float32)
    faces, normals = [], []
    for i in range(sides):
        ni = (i + 1) % sides
        faces.append([i, ni, sides + ni, sides + i])
        ang = (2.0 * math.pi * (i + 0.5)) / sides
        normals.append([math.sin(ang), 0.0, math.cos(ang)])
    faces.append([sides + i for i in range(sides)])
    normals.append([0.0, 1.0, 0.0])
    faces.append([i for i in reversed(range(sides))])
    normals.append([0.0, -1.0, 0.0])
    return {
        "verts": verts,
        "faces": faces,
        "normals": np.array(normals, dtype=np.float32),
        "color": np.array(color, dtype=np.float32),
        "emissive": emissive,
        "no_fog": no_fog,
    }


def make_gable_roof(wx: float, hy: float, dz: float, color, cy: float = 0.0):
    hx, hz = wx * 0.5, dz * 0.5
    verts = np.array([
        [-hx, cy, -hz], [hx, cy, -hz], [0.0, cy + hy, -hz],
        [-hx, cy, +hz], [hx, cy, +hz], [0.0, cy + hy, +hz],
    ], dtype=np.float32)
    faces = [[3, 4, 5], [1, 0, 2], [4, 1, 2, 5], [0, 3, 5, 2]]
    ln = math.hypot(hy, hx)
    normals = np.array([
        [0, 0, 1], [0, 0, -1], [hy / ln, hx / ln, 0], [-hy / ln, hx / ln, 0],
    ], dtype=np.float32)
    return {
        "verts": verts,
        "faces": faces,
        "normals": normals,
        "color": np.array(color, dtype=np.float32),
        "emissive": 0.0,
        "no_fog": False,
    }


class Camera:
    def __init__(self, pos, target, fov_deg=54.0, w=540, h=960, roll=0.0):
        self.pos = np.array(pos, dtype=np.float32)
        target = np.array(target, dtype=np.float32)
        fwd = target - self.pos
        fwd = fwd / (np.linalg.norm(fwd) + 1e-8)
        world_up = np.array([math.sin(roll), math.cos(roll), 0.0], dtype=np.float32)
        right = np.cross(fwd, world_up)
        right = right / (np.linalg.norm(right) + 1e-8)
        up = np.cross(right, fwd)
        self.fwd = fwd
        self.right = right
        self.up = up
        self.w = w
        self.h = h
        self.focal = (h * 0.5) / math.tan(math.radians(fov_deg) * 0.5)

    def world_to_view(self, pts: np.ndarray) -> np.ndarray:
        rel = pts - self.pos
        return np.stack([rel @ self.right, rel @ self.up, rel @ self.fwd], axis=-1)

    def project_view_poly(self, vpoly: np.ndarray, near: float = 0.20):
        pts = list(vpoly)
        out = []
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            da, db = a[2] - near, b[2] - near
            if da >= 0 and db >= 0:
                out.append(b)
            elif da >= 0 and db < 0:
                out.append(a + (da / (da - db + 1e-8)) * (b - a))
            elif da < 0 and db >= 0:
                out.append(a + (da / (da - db + 1e-8)) * (b - a))
                out.append(b)
        if len(out) < 3:
            return None
        arr = np.array(out, dtype=np.float32)
        px = self.w * 0.5 + (arr[:, 0] / arr[:, 2]) * self.focal
        py = self.h * 0.5 - (arr[:, 1] / arr[:, 2]) * self.focal
        if np.max(px) < -50 or np.min(px) > self.w + 50 or np.max(py) < -50 or np.min(py) > self.h + 50:
            return None
        return np.stack([px, py], axis=-1).astype(np.int32)

    def project_point(self, pt):
        v = self.world_to_view(np.array([pt], dtype=np.float32))[0]
        if v[2] < 0.2:
            return None
        return (
            float(self.w * 0.5 + (v[0] / v[2]) * self.focal),
            float(self.h * 0.5 - (v[1] / v[2]) * self.focal),
            float(v[2]),
        )


# ----------------------------- Scene & Lighting -----------------------------

FOG_COLOR = np.array([38.0, 48.0, 64.0], dtype=np.float32)
LAMP_POSITIONS = [
    np.array([-4.1, 4.3, -11.5], dtype=np.float32),
    np.array([+4.1, 4.3, -1.4], dtype=np.float32),
    np.array([-4.1, 4.3, +6.5], dtype=np.float32),
    np.array([+4.1, 4.3, +16.5], dtype=np.float32),
]


def shade_color(base_rgb: np.ndarray, normal_w: np.ndarray, center_w: np.ndarray, cam_pos: np.ndarray, emissive: float, no_fog: bool, lamp_gain: float, red_shift: float = 0.0):
    if emissive > 0.0:
        if emissive >= 1.5:
            return tuple(int(max(0, min(255, c))) for c in base_rgb)
        col = base_rgb * (0.45 + 0.75 * lamp_gain)
        if red_shift > 0:
            col = col * np.array([1.0, 1.0 - 0.65 * red_shift, 1.0 - 0.82 * red_shift])
        dist = float(np.linalg.norm(center_w - cam_pos))
        fog_f = 0.0 if no_fog else (1.0 - math.exp(-0.025 * max(0.0, dist - 2.0)))
        res = col * (1.0 - 0.5 * fog_f) + FOG_COLOR * (0.5 * fog_f)
        return tuple(int(max(0, min(255, c))) for c in res)

    moon_dir = np.array([-0.35, 0.85, -0.38], dtype=np.float32)
    ndotl = max(0.0, float(np.dot(normal_w, moon_dir)))
    amb = np.array([0.22, 0.26, 0.35], dtype=np.float32) + ndotl * np.array([0.15, 0.18, 0.26], dtype=np.float32)

    lamp_col = np.array([1.10, 0.86 * (1.0 - 0.58 * red_shift), 0.48 * (1.0 - 0.78 * red_shift)], dtype=np.float32)
    pt_light = np.zeros(3, dtype=np.float32)
    for idx, lp in enumerate(LAMP_POSITIONS):
        diff = lp - center_w
        d2 = float(np.dot(diff, diff)) + 1.0
        if d2 > 280.0:
            continue
        d = math.sqrt(d2)
        ldir = diff / d
        nl = max(0.0, float(np.dot(normal_w, ldir)))
        cone = max(0.18, min(1.0, (lp[1] - center_w[1]) / (d + 0.01) * 1.3))
        gain = lamp_gain if idx in (1, 2) else 0.9
        att = (12.0 * gain * cone) / (1.0 + 0.22 * d2)
        pt_light += lamp_col * ((0.30 + 0.70 * nl) * att)

    lit = base_rgb * (amb + pt_light)
    if no_fog:
        return tuple(int(max(0, min(255, c))) for c in lit)

    dist = float(np.linalg.norm(center_w - cam_pos))
    fog_f = 1.0 - math.exp(-0.055 * max(0.0, dist - 1.8))
    fog_c = FOG_COLOR * (1.0 - 0.45 * red_shift) + np.array([58.0, 14.0, 18.0], dtype=np.float32) * red_shift
    final = lit * (1.0 - fog_f) + fog_c * fog_f
    return tuple(int(max(0, min(255, c))) for c in final)


def build_static_town():
    ground = []
    solids = []
    I = np.eye(4, dtype=np.float32)

    for iz in range(-11, 13):
        zc = iz * 2.0 + 1.0
        for xc in (-2.8, 0.0, 2.8):
            ground.append((make_box(2.82, 0.04, 2.02, (48, 53, 62), xc, -0.02, zc), I))
        if iz != 0 and iz % 2 == 0:
            ground.append((make_box(0.16, 0.045, 1.05, (198, 192, 158), 0.0, -0.015, zc), I))
        for sx in (-5.2, +5.2):
            ground.append((make_box(2.02, 0.12, 2.02, (112, 116, 124), sx, 0.0, zc), I))
        for gx in (-9.5, +9.5):
            ground.append((make_box(6.6, 0.06, 2.02, (38, 58, 42), gx, -0.01, zc), I))

    for cx in (-3.0, -1.8, -0.6, 0.6, 1.8, 3.0):
        ground.append((make_box(0.68, 0.046, 2.4, (214, 218, 224), cx, -0.012, 0.0), I))

    for side in (-1, 1):
        fx = side * 6.45
        for zf in range(-18, 22, 3):
            solids.append((make_box(0.14, 1.05, 2.75, (88, 64, 44), fx, 0.52, zf), I))
            solids.append((make_box(0.20, 1.18, 0.20, (74, 52, 36), fx, 0.59, zf + 1.4), I))

    house_specs = [
        (-11.5, -13.0, (114, 122, 136), (62, 48, 46)),
        (-11.8, +2.0,  (128, 120, 108), (54, 58, 68)),
        (-11.4, +15.5, (102, 116, 122), (58, 46, 44)),
        (+11.6, -10.5, (124, 116, 114), (56, 52, 62)),
        (+11.8, +4.5,  (108, 118, 132), (64, 50, 46)),
        (+11.5, +17.5, (120, 118, 106), (52, 56, 60)),
    ]
    for hx, hz, wcol, rcol in house_specs:
        solids.append((make_box(6.8, 4.4, 7.6, wcol, hx, 2.2, hz), I))
        solids.append((make_gable_roof(7.4, 2.2, 8.0, rcol, 4.4), trans(hx, 0, hz)))
        wx = hx + (3.43 if hx < 0 else -3.43)
        for wz in (hz - 1.9, hz + 1.9):
            for wy in (1.5, 3.1):
                solids.append((make_box(0.08, 0.95, 1.1, (22, 28, 38), wx, wy, wz), I))

    tree_coords = [(-7.5, -6.5), (-7.8, +8.8), (+7.6, -3.5), (+7.8, +11.2), (-7.6, +21.0), (+7.5, -17.5)]
    for tx, tz in tree_coords:
        solids.append((make_box(0.55, 2.0, 0.55, (74, 52, 36), tx, 1.0, tz), I))
        solids.append((make_box(2.5, 1.6, 2.5, (38, 66, 44), tx, 2.6, tz), I))
        solids.append((make_box(1.8, 1.3, 1.8, (44, 76, 50), tx, 3.85, tz), I))
        solids.append((make_box(1.0, 0.9, 1.0, (50, 84, 56), tx, 4.8, tz), I))

    for lp in LAMP_POSITIONS:
        side = -1.0 if lp[0] < 0 else 1.0
        px = side * 5.05
        pz = float(lp[2])
        solids.append((make_box(0.18, 4.5, 0.18, (86, 92, 100), px, 2.25, pz), I))
        arm_cx = (px + float(lp[0])) * 0.5
        solids.append((make_box(abs(px - float(lp[0])) + 0.25, 0.12, 0.14, (86, 92, 100), arm_cx, 4.48, pz), I))
        solids.append((make_box(0.44, 0.16, 0.30, (255, 236, 175), float(lp[0]), 4.35, pz, emissive=1.0), I))

    return ground, solids


# ----------------------------- Articulated R6 Character -----------------------------

def build_r6_character(
    pos,
    yaw: float,
    walk_phase: float = 0.0,
    walk_amp: float = 0.0,
    torso_yaw: float = 0.0,
    torso_pitch: float = 0.0,
    head_yaw: float = 0.0,
    head_pitch: float = 0.0,
    head_roll: float = 0.0,
    arm_raise_l: float = 0.0,
    arm_raise_r: float = 0.0,
    scale: float = 1.0,
    is_shadow: bool = False,
    face_mode: str = "normal",
    eye_shift: float = 0.0,
    sweat: bool = False,
):
    parts = []
    bob = abs(math.sin(walk_phase)) * 0.045 * walk_amp
    M_root = trans(pos[0], pos[1] + bob, pos[2]) @ rot_y(yaw)
    if scale != 1.0:
        M_root = M_root @ np.diag([scale, scale, scale, 1.0]).astype(np.float32)

    leg_swing = math.sin(walk_phase) * 0.62 * walk_amp
    arm_swing = -math.sin(walk_phase) * 0.55 * walk_amp

    if is_shadow:
        c_void = (7, 9, 13)
        for side, ang in ((-1.0, leg_swing), (+1.0, -leg_swing)):
            M_leg = M_root @ trans(side * 0.18, 0.72, 0.0) @ rot_x(ang)
            parts.append((make_box(0.33, 0.72, 0.34, c_void, 0.0, -0.36, 0.0, no_fog=True), M_leg))

        M_torso = M_root @ trans(0.0, 0.72, 0.0) @ rot_y(torso_yaw) @ rot_x(torso_pitch)
        parts.append((make_box(0.70, 0.74, 0.36, c_void, 0.0, 0.37, 0.0, no_fog=True), M_torso))

        for side, sw, extra in ((-1.0, -arm_swing, arm_raise_r), (+1.0, arm_swing, arm_raise_l)):
            M_arm = M_torso @ trans(side * 0.53, 0.68, 0.0) @ rot_x(sw - extra)
            parts.append((make_box(0.32, 0.76, 0.33, c_void, 0.0, -0.38, 0.0, no_fog=True), M_arm))

        M_head = M_torso @ trans(0.0, 0.74, 0.0) @ rot_y(head_yaw) @ rot_x(head_pitch) @ rot_z(head_roll)
        parts.append((make_cylinder_y(0.235, 0.43, 12, c_void, cy=0.22, no_fog=True), M_head))

        if face_mode == "shadow_eyes":
            for ex in (-0.082, 0.082):
                parts.append((make_box(0.048, 0.038, 0.02, (240, 248, 255), ex, 0.24, 0.236, emissive=2.0), M_head))
            parts.append((make_box(0.15, 0.018, 0.02, (215, 225, 240), 0.0, 0.12, 0.235, emissive=2.0), M_head))
            parts.append((make_box(0.036, 0.024, 0.02, (215, 225, 240), -0.085, 0.133, 0.232, emissive=2.0), M_head))
            parts.append((make_box(0.036, 0.024, 0.02, (215, 225, 240), +0.085, 0.133, 0.232, emissive=2.0), M_head))
        return parts

    c_torso = (46, 86, 152)
    c_sleeve = (40, 76, 136)
    c_skin = (224, 180, 145)
    c_pants = (32, 38, 48)
    c_shoe = (24, 26, 32)
    c_sole = (225, 228, 235)
    c_cap = (22, 26, 34)
    c_bag = (52, 42, 38)

    for side, ang in ((-1.0, leg_swing), (+1.0, -leg_swing)):
        M_leg = M_root @ trans(side * 0.18, 0.72, 0.0) @ rot_x(ang)
        parts.append((make_box(0.33, 0.58, 0.34, c_pants, 0.0, -0.29, 0.0), M_leg))
        parts.append((make_box(0.34, 0.11, 0.37, c_shoe, 0.0, -0.635, 0.015), M_leg))
        parts.append((make_box(0.35, 0.04, 0.38, c_sole, 0.0, -0.70, 0.015), M_leg))

    M_torso = M_root @ trans(0.0, 0.72, 0.0) @ rot_y(torso_yaw) @ rot_x(torso_pitch)
    parts.append((make_box(0.70, 0.72, 0.36, c_torso, 0.0, 0.36, 0.0), M_torso))
    parts.append((make_box(0.46, 0.22, 0.04, (36, 68, 122), 0.0, 0.18, 0.185), M_torso))
    parts.append((make_box(0.48, 0.50, 0.20, c_bag, 0.0, 0.38, -0.26), M_torso))

    for side, sw, extra in ((-1.0, -arm_swing, arm_raise_r), (+1.0, arm_swing, arm_raise_l)):
        M_arm = M_torso @ trans(side * 0.53, 0.68, 0.0) @ rot_x(sw - extra)
        parts.append((make_box(0.33, 0.54, 0.34, c_sleeve, 0.0, -0.24, 0.0), M_arm))
        parts.append((make_box(0.31, 0.18, 0.32, c_skin, 0.0, -0.60, 0.0), M_arm))

    M_head = M_torso @ trans(0.0, 0.74, 0.0) @ rot_y(head_yaw) @ rot_x(head_pitch) @ rot_z(head_roll)
    parts.append((make_cylinder_y(0.232, 0.42, 12, c_skin, cy=0.21), M_head))
    parts.append((make_cylinder_y(0.248, 0.16, 12, c_cap, cy=0.36), M_head))
    parts.append((make_box(0.30, 0.045, 0.21, c_cap, 0.0, 0.295, -0.26), M_head))

    es = eye_shift * 0.026
    eh = 0.070 if face_mode != "shock" else 0.088
    ew = 0.044 if face_mode != "shock" else 0.056
    for ex in (-0.075 + es, 0.075 + es):
        parts.append((make_box(ew, eh, 0.02, (20, 18, 18), ex, 0.225, 0.232, no_fog=True), M_head))
        if face_mode == "shock":
            parts.append((make_box(0.018, 0.022, 0.024, (245, 248, 255), ex, 0.232, 0.236, emissive=2.0), M_head))

    by = 0.285 if face_mode != "shock" else 0.302
    for side in (-1, 1):
        parts.append((make_box(0.064, 0.016, 0.02, (26, 20, 18), side * 0.075 + es * 0.4, by, 0.232, no_fog=True), M_head))

    if face_mode == "shock":
        parts.append((make_box(0.088, 0.056, 0.02, (26, 16, 18), 0.0, 0.122, 0.232, no_fog=True), M_head))
    else:
        parts.append((make_box(0.095, 0.018, 0.02, (26, 18, 18), 0.0, 0.128, 0.232, no_fog=True), M_head))

    if sweat:
        parts.append((make_box(0.026, 0.055, 0.02, (125, 220, 255), +0.148, 0.24, 0.222, emissive=2.0), M_head))

    return parts


# ----------------------------- Rasterizer & Atmosphere -----------------------------

def render_mesh_list(canvas: np.ndarray, cam: Camera, items, lamp_gain: float, red_shift: float = 0.0):
    prepared = []
    for mesh, M in items:
        verts_local = mesh["verts"]
        ones = np.ones((len(verts_local), 1), dtype=np.float32)
        verts_w = (np.hstack([verts_local, ones]) @ M.T)[:, :3]
        center_obj = np.mean(verts_w, axis=0)
        dist2 = float(np.sum((center_obj - cam.pos) ** 2))
        prepared.append((dist2, mesh, M, verts_w))

    prepared.sort(key=lambda x: x[0], reverse=True)

    for _, mesh, M, verts_w in prepared:
        R = M[:3, :3]
        normals_w = mesh["normals"] @ R.T
        normals_w = normals_w / (np.linalg.norm(normals_w, axis=1, keepdims=True) + 1e-8)
        verts_v = cam.world_to_view(verts_w)

        vis_faces = []
        for fi, fidxs in enumerate(mesh["faces"]):
            fc_w = np.mean(verts_w[fidxs], axis=0)
            nw = normals_w[fi]
            if float(np.dot(nw, fc_w - cam.pos)) >= 0.0:
                continue
            poly2d = cam.project_view_poly(verts_v[fidxs])
            if poly2d is None:
                continue
            f_dist2 = float(np.sum((fc_w - cam.pos) ** 2))
            col = shade_color(mesh["color"], nw, fc_w, cam.pos, mesh["emissive"], mesh["no_fog"], lamp_gain, red_shift)
            vis_faces.append((f_dist2, poly2d, col))

        vis_faces.sort(key=lambda x: x[0], reverse=True)
        for _, poly2d, col in vis_faces:
            cv2.fillConvexPoly(canvas, poly2d, col, lineType=cv2.LINE_AA)


def draw_sky(canvas: np.ndarray, red_shift: float = 0.0):
    H, _ = canvas.shape[:2]
    y_lin = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    top_c = np.array([13.0 + 22 * red_shift, 17.0, 28.0], dtype=np.float32)
    hor_c = FOG_COLOR * (1.0 - 0.35 * red_shift) + np.array([62.0, 14.0, 18.0], dtype=np.float32) * red_shift
    sky = top_c * (1.0 - y_lin) + hor_c * y_lin
    canvas[:] = np.clip(sky[:, None, :], 0, 255).astype(np.uint8)


def draw_lamp_glows(canvas: np.ndarray, cam: Camera, lamp_gain: float, red_shift: float = 0.0):
    H, W = canvas.shape[:2]
    overlay = np.zeros_like(canvas, dtype=np.float32)
    for idx, lp in enumerate(LAMP_POSITIONS):
        pr = cam.project_point(lp)
        if pr is None:
            continue
        px, py, vz = pr
        if px < -220 or px > W + 220 or py < -220 or py > H + 220:
            continue
        gain = lamp_gain if idx in (1, 2) else 0.85
        if gain <= 0.05:
            continue
        rad = int(max(28, min(260, 480.0 / (vz + 0.5))))
        cone_h = int(rad * 2.5)
        cone_pts = np.array([
            [int(px), int(py)],
            [int(px - rad * 1.25), int(py + cone_h)],
            [int(px + rad * 1.25), int(py + cone_h)],
        ], dtype=np.int32)
        c_col = (
            float(88 * gain),
            float(68 * gain * (1.0 - 0.55 * red_shift)),
            float(34 * gain * (1.0 - 0.75 * red_shift)),
        )
        tmp = np.zeros_like(canvas, dtype=np.float32)
        cv2.fillConvexPoly(tmp, cone_pts, c_col, lineType=cv2.LINE_AA)
        cv2.circle(tmp, (int(px), int(py)), int(rad * 0.6), (c_col[0] * 1.8, c_col[1] * 1.8, c_col[2] * 1.8), -1, lineType=cv2.LINE_AA)
        ksize = max(15, (rad // 2) * 2 + 1)
        tmp = cv2.GaussianBlur(tmp, (ksize, ksize), 0)
        overlay += tmp * 0.45

    canvas[:] = np.clip(canvas.astype(np.float32) + overlay, 0, 255).astype(np.uint8)


def draw_drifting_mist(canvas: np.ndarray, t: float, density: float = 1.0, red_shift: float = 0.0):
    H, W = canvas.shape[:2]
    yy, xx = np.mgrid[0:H:4, 0:W:4].astype(np.float32)
    wave1 = np.sin(xx * 0.022 + t * 1.4) * np.cos(yy * 0.018 - t * 0.45)
    wave2 = np.sin(xx * 0.045 - t * 0.95 + yy * 0.012)
    band = np.exp(-((yy * 4.0 - H * 0.52) / (H * 0.25)) ** 2)
    mist = np.clip((0.52 + 0.28 * wave1 + 0.20 * wave2) * band * 28.0 * density, 0, 42).astype(np.float32)
    mist_full = cv2.resize(mist, (W, H), interpolation=cv2.INTER_LINEAR)
    arr = canvas.astype(np.float32)
    arr[:, :, 0] += mist_full * (0.85 + 0.50 * red_shift)
    arr[:, :, 1] += mist_full * (0.92 * (1.0 - 0.4 * red_shift))
    arr[:, :, 2] += mist_full * (1.08 * (1.0 - 0.5 * red_shift))
    canvas[:] = np.clip(arr, 0, 255).astype(np.uint8)


def draw_roblox_chat_bubble(im: Image.Image, xy, text: str, font, eerie: bool = False):
    draw = ImageDraw.Draw(im, "RGBA")
    W, _ = im.size
    cx, cy = int(xy[0]), int(xy[1])
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    bw, bh = tw + 26, th + 16
    cx_box = max(bw // 2 + 10, min(W - bw // 2 - 10, cx))
    x0, y0 = cx_box - bw // 2, cy - bh - 12
    x1, y1 = cx_box + bw // 2, cy - 12

    bg = (22, 16, 20, 238) if eerie else (246, 248, 252, 244)
    border = (238, 72, 72, 245) if eerie else (180, 188, 198, 230)
    fg = (255, 108, 108, 255) if eerie else (24, 28, 34, 255)

    draw.rounded_rectangle([x0, y0, x1, y1], radius=11, fill=bg, outline=border, width=2)
    px_tip = max(x0 + 12, min(x1 - 12, cx))
    draw.polygon([(px_tip - 7, y1), (px_tip + 7, y1), (cx, y1 + 10)], fill=bg)
    draw.text((cx_box, (y0 + y1) // 2), text, font=font, fill=fg, anchor="mm")


def draw_outlined_text(draw, pos, text, font, fill, stroke_width=5):
    draw.text(pos, text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=(0, 0, 0), anchor="mm")


# ----------------------------- Audio-Synced Narrative Timeline -----------------------------

def render_story_video():
    cues_file = AUDIO_DIR / "town_rule_cues.json"
    cues = json.loads(cues_file.read_text(encoding="utf-8")) if cues_file.exists() else DEFAULT_CUES
    audio_wav = AUDIO_DIR / "town_rule_master.wav"

    W, H = 540, 960
    FPS = int(cues["fps"])
    DURATION = float(cues["duration"])
    TOTAL_FRAMES = int(round(DURATION * FPS))

    T_S1_END = cues["t_s1_end"]
    T_CALL = cues["t_call_start"]
    T_FREEZE = cues["t_freeze"]
    T_C2A = cues["t_c2a_start"]
    T_S3A = cues["t_s3a_start"]
    T_S3B = cues["t_s3b_start"]
    T_S4A = cues["t_s4a_start"]
    T_S4B = cues["t_s4b_start"]
    T_S4C = cues["t_s4c_start"]
    T_STATIC = cues["t_static_cut"]

    ground_items, solid_items = build_static_town()

    f_big = load_font(35)
    f_med = load_font(29)
    f_tag = load_font(21)
    f_chat = load_font(20)
    f_chat_big = load_font(27)

    OUT_MP4_STAGE.parent.mkdir(parents=True, exist_ok=True)
    OUT_COVER_STAGE.parent.mkdir(parents=True, exist_ok=True)
    OUT_MP4_PUBLIC.parent.mkdir(parents=True, exist_ok=True)

    cmd = ["ffmpeg", "-y", "-f", "rawvideo", "-vcodec", "rawvideo", "-s", f"{W}x{H}", "-pix_fmt", "rgb24", "-r", str(FPS), "-i", "-"]
    if audio_wav.exists():
        cmd += ["-i", str(audio_wav), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "23", "-c:a", "aac", "-b:a", "128k", "-shortest"]
    else:
        cmd += ["-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "23"]
    cmd += ["-movflags", "+faststart", str(OUT_MP4_STAGE)]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)

    PX = 0.55
    cover_saved = False

    for i in range(TOTAL_FRAMES):
        t = i / FPS
        canvas = np.zeros((H, W, 3), dtype=np.uint8)

        lamp_gain = 0.96 + 0.05 * math.sin(t * 19.0) * math.cos(t * 7.0)
        red_shift = 0.0
        glitch_amt = 0
        bubbles = []

        # ---------------- SHOT 1: 0 .. T_S1_END ("在这个小镇上，凌晨三点，绝对不能回头。") ----------------
        if t < T_S1_END:
            p = t / T_S1_END
            pz = 5.2 - 3.6 * p
            w_phase = t * 7.8
            bob_cam = math.sin(w_phase * 2.0) * 0.025
            cam = Camera(
                pos=(PX + 1.15, 2.05 + bob_cam, pz + 3.65),
                target=(PX - 0.35, 1.05, pz - 2.8),
                fov_deg=54.0, w=W, h=H
            )
            char_items = build_r6_character(
                pos=(PX, 0.0, pz), yaw=math.pi, walk_phase=w_phase, walk_amp=1.0
            )

        # ---------------- SHOT 2: T_S1_END .. T_S3A (Shadows behind, distant call, freezes & sweats) ----------------
        elif t < T_S3A:
            if t < T_FREEZE:
                q = (t - T_S1_END) / max(0.1, (T_FREEZE - T_S1_END))
                pz = 1.60 * (1.0 - q)
                decel = max(0.0, (t - (T_FREEZE - 0.30)) / 0.30)
                w_amp = 1.0 - 0.65 * decel
                w_phase = t * 7.8
            else:
                pz = 0.0
                w_amp = 0.0
                w_phase = 0.0

            cam_z = -2.85 + 0.30 * ((t - T_S1_END) / max(0.1, (T_S3A - T_S1_END)))
            cam = Camera(
                pos=(+0.12, 1.56, cam_z),
                target=(-0.18, 1.34, +3.5),
                fov_deg=54.0, w=W, h=H
            )

            turn_pre = max(0.0, (t - (T_S3A - 0.65)) / 0.65)
            eye_sh = +1.0 if t > T_FREEZE else 0.0
            sweat = t > (T_FREEZE + 0.25)
            f_mode = "nervous" if t >= T_FREEZE else "normal"

            char_items = build_r6_character(
                pos=(PX, 0.0, pz),
                yaw=math.pi,
                walk_phase=w_phase,
                walk_amp=w_amp,
                torso_yaw=-0.14 * turn_pre,
                head_yaw=-0.38 * turn_pre,
                face_mode=f_mode,
                eye_shift=eye_sh,
                sweat=sweat,
            )

            sz_off = pz * 1.05
            shadow_coords = [
                (-0.95, 4.4 + sz_off, 1.10),
                (-2.05, 6.0 + sz_off, 1.07),
                (-0.20, 7.5 + sz_off, 1.08),
            ]
            for sx, sz, sc in shadow_coords:
                char_items.extend(build_r6_character(
                    pos=(sx, 0.0, sz),
                    yaw=math.pi,
                    walk_phase=w_phase + 0.4,
                    walk_amp=w_amp * 0.85,
                    head_roll=-0.18 if t > T_FREEZE else 0.0,
                    scale=sc,
                    is_shadow=True,
                ))

            if t >= T_CALL:
                lamp_gain *= (0.65 if (T_CALL <= t <= T_CALL + 0.22) else 0.95)
                bubbles.append(((-1.05, 2.05, 4.4), "同学，你学生证掉了！", True, False))

        # ---------------- SHOT 3: T_S3A .. T_S4A ("他没忍住回头看了一眼——身后明明空无一人") ----------------
        elif t < T_S4A:
            if t < T_S3B:
                u = (t - T_S3A) / max(0.1, (T_S3B - T_S3A))
                u_smooth = u * u * (3.0 - 2.0 * u)
                t_yaw = -0.14 - 0.38 * u_smooth
                h_yaw = -0.38 - 2.15 * u_smooth
                cam = Camera(
                    pos=(PX - 1.25, 1.62, -2.05),
                    target=(PX - 0.15, 1.32, +2.4),
                    fov_deg=52.0, w=W, h=H
                )
            else:
                t_yaw = -0.52
                h_yaw = -2.53
                drift = (t - T_S3B) / max(0.1, (T_S4A - T_S3B))
                cam = Camera(
                    pos=(PX + 0.85, 1.74, -1.55 + 0.16 * drift),
                    target=(-0.35, 1.25, +7.5),
                    fov_deg=54.0, w=W, h=H
                )
                if t >= T_S3B + 0.20:
                    bubbles.append(((PX, 2.02, 0.0), "？", False, True))

            lamp_gain = 0.84 + 0.16 * math.sin(t * 31.0)
            char_items = build_r6_character(
                pos=(PX, 0.0, 0.0),
                yaw=math.pi,
                torso_yaw=t_yaw,
                head_yaw=h_yaw,
            )

        # ---------------- SHOT 4: T_S4A .. DURATION ("因为你回头的时候……它们已经绕到你前面了。") ----------------
        else:
            if t < T_S4B:
                # 4a: Dramatic irony — slowly turning head back forward while smiling black entity stands right behind him!
                u = (t - T_S4A) / max(0.1, (T_S4B - T_S4A))
                u_smooth = u * u * (3.0 - 2.0 * u)
                t_yaw = -0.52 * (1.0 - u_smooth)
                h_yaw = -2.53 * (1.0 - u_smooth)
                cam = Camera(
                    pos=(PX - 1.55, 1.60, +0.65 - 0.12 * u),
                    target=(PX, 1.38, -0.40),
                    fov_deg=50.0, w=W, h=H
                )
                char_items = build_r6_character(
                    pos=(PX, 0.0, 0.0),
                    yaw=math.pi,
                    torso_yaw=t_yaw,
                    head_yaw=h_yaw,
                    face_mode="normal" if u < 0.86 else "shock",
                )
                char_items.extend(build_r6_character(
                    pos=(PX, 0.0, -1.08),
                    yaw=0.0,
                    head_roll=0.25 + 0.05 * math.sin(t * 4.0),
                    scale=1.16,
                    is_shadow=True,
                    face_mode="shadow_eyes",
                ))
            elif t < T_S4C:
                # 4b: Side face-off two-shot right on sub-bass horror hit!
                u = (t - T_S4B) / max(0.1, (T_S4C - T_S4B))
                recoil = min(1.0, u * 2.5)
                shake_z = 0.045 * math.exp(-u * 3.2) * math.sin(t * 92.0)
                shake_y = 0.035 * math.exp(-u * 3.2) * math.cos(t * 80.0)
                red_shift = 0.40 * u
                glitch_amt = 8 if u < 0.18 else 0

                cam = Camera(
                    pos=(PX - 2.35, 1.62 + shake_y, -0.36 + shake_z),
                    target=(PX, 1.44, -0.44),
                    fov_deg=52.0, w=W, h=H,
                    roll=0.03 * recoil,
                )
                char_items = build_r6_character(
                    pos=(PX, 0.0, +0.22 * recoil),
                    yaw=math.pi,
                    torso_pitch=0.20 * recoil,
                    arm_raise_l=0.80 * recoil,
                    arm_raise_r=0.70 * recoil,
                    face_mode="shock",
                    sweat=True,
                )
                char_items.extend(build_r6_character(
                    pos=(PX, 0.0, -0.92 + 0.15 * u),
                    yaw=0.0,
                    head_roll=0.26,
                    arm_raise_l=0.70 * u,
                    arm_raise_r=0.70 * u,
                    scale=1.18,
                    is_shadow=True,
                    face_mode="shadow_eyes",
                ))
                char_items.extend(build_r6_character(
                    pos=(PX - 0.72, 0.0, -1.62), yaw=0.22, head_roll=-0.18, scale=1.10, is_shadow=True, face_mode="shadow_eyes"
                ))
                char_items.extend(build_r6_character(
                    pos=(PX + 0.85, 0.0, -1.55), yaw=-0.20, head_roll=0.16, scale=1.10, is_shadow=True, face_mode="shadow_eyes"
                ))
            else:
                # 4c: Low-angle POV lunge close-up + VHS RGB split & red flicker!
                u = (t - T_S4C) / max(0.1, (DURATION - T_S4C))
                red_shift = min(0.95, 0.45 + 0.55 * u)
                lamp_gain = 1.15 if (int(t * 24) % 2 == 0) else 0.78
                glitch_amt = int(6 + 12 * u)
                shake_x = 0.025 * math.sin(t * 110.0)
                shake_y = 0.025 * math.cos(t * 95.0)

                cam = Camera(
                    pos=(PX + shake_x, 1.74 + shake_y, +0.58 - 0.36 * min(1.0, u * 1.15)),
                    target=(PX, 1.90, -0.82),
                    fov_deg=54.0, w=W, h=H,
                    roll=0.06 * math.sin(t * 24.0),
                )
                char_items = build_r6_character(
                    pos=(PX, 0.0, -0.82 + 0.12 * u),
                    yaw=0.0,
                    head_roll=0.34 + 0.08 * u,
                    arm_raise_l=1.35 * min(1.0, 0.45 + u),
                    arm_raise_r=1.35 * min(1.0, 0.45 + u),
                    scale=1.18,
                    is_shadow=True,
                    face_mode="shadow_eyes",
                )
                char_items.extend(build_r6_character(
                    pos=(PX - 0.82, 0.0, -1.55), yaw=0.18, head_roll=-0.20, scale=1.10, is_shadow=True, face_mode="shadow_eyes"
                ))
                char_items.extend(build_r6_character(
                    pos=(PX + 0.82, 0.0, -1.55), yaw=-0.18, head_roll=0.18, scale=1.10, is_shadow=True, face_mode="shadow_eyes"
                ))

        # ---------------- Rasterize 3D World ----------------
        draw_sky(canvas, red_shift)
        render_mesh_list(canvas, cam, ground_items, lamp_gain, red_shift)
        render_mesh_list(canvas, cam, solid_items + char_items, lamp_gain, red_shift)
        draw_drifting_mist(canvas, t, density=1.05 if t < T_S4B else 0.85, red_shift=red_shift)
        draw_lamp_glows(canvas, cam, lamp_gain, red_shift)

        arr = canvas.astype(np.float32)
        arr[::3, :, :] *= 0.92
        if glitch_amt > 0 or (T_CALL - 0.03 <= t <= T_CALL + 0.15):
            sh = glitch_amt if glitch_amt > 0 else 6
            arr[:, :, 0] = np.roll(arr[:, :, 0], sh, axis=1)
            arr[:, :, 2] = np.roll(arr[:, :, 2], -sh, axis=1)
            band_y = int((t * 900) % (H - 90))
            arr[band_y:band_y + 50, :, :] = np.roll(arr[band_y:band_y + 50, :, :], sh * 2, axis=1)

        if t >= T_STATIC:
            noise = np.random.randint(15, 95, (H, W, 1), dtype=np.uint8)
            arr = arr * 0.18 + noise.astype(np.float32) * 0.72

        canvas = np.clip(arr, 0, 255).astype(np.uint8)

        if not cover_saved and i == int((T_S1_END + 0.8) * FPS):
            cover_im = Image.fromarray(canvas).resize((720, 1280), Image.Resampling.LANCZOS)
            cover_im.save(OUT_COVER_STAGE, "JPEG", quality=86, optimize=True)
            cover_saved = True

        # ---------------- 2D Overlays (Audio-Synced Subtitles & Chat Bubbles) ----------------
        im = Image.fromarray(canvas)
        for wpt, btxt, eerie, is_big in bubbles:
            pr = cam.project_point(wpt)
            if pr is not None:
                draw_roblox_chat_bubble(im, (pr[0], pr[1]), btxt, f_chat_big if is_big else f_chat, eerie=eerie)

        draw = ImageDraw.Draw(im)
        draw.rounded_rectangle([18, 92, 186, 130], radius=9, fill=(0, 0, 0))
        draw_outlined_text(draw, (102, 111), "小镇怪谈 #17", f_tag, (255, 220, 75), stroke_width=2)
        colon = ":" if int(t * 2) % 2 == 0 else " "
        draw_outlined_text(draw, (W - 74, 111), f"03{colon}00 AM", f_tag, (255, 85, 85), stroke_width=3)

        sy = 192
        if t < T_S1_END:
            draw_outlined_text(draw, (W // 2, sy), "在这个小镇上", f_big, (245, 248, 255), stroke_width=5)
            draw_outlined_text(draw, (W // 2, sy + 46), "凌晨三点绝对不能回头", f_med, (255, 225, 70), stroke_width=5)
        elif t < T_CALL:
            draw_outlined_text(draw, (W // 2, sy), "不管身后谁叫你，都别答应", f_med, (255, 255, 255), stroke_width=5)
        elif t < T_C2A:
            draw_outlined_text(draw, (W // 2, sy), "“同学——你学生证掉了！”", f_med, (255, 105, 105), stroke_width=5)
        elif t < T_S3A:
            draw_outlined_text(draw, (W // 2, sy), "可那个声音太像他室友了……", f_med, (255, 215, 120), stroke_width=5)
        elif t < T_S4A:
            draw_outlined_text(draw, (W // 2, sy), "他没忍住回头看了一眼——", f_med, (235, 240, 250), stroke_width=5)
            if t >= T_S3B:
                draw_outlined_text(draw, (W // 2, sy + 45), "身后明明空无一人", f_big, (135, 235, 255), stroke_width=5)
        elif t < T_STATIC:
            draw_outlined_text(draw, (W // 2, sy), "因为你回头的时候", f_med, (255, 255, 255), stroke_width=5)
            if t >= T_S4B:
                draw_outlined_text(draw, (W // 2, sy + 46), "它们已经绕到你前面了。", f_big, (255, 75, 75), stroke_width=6)

        proc.stdin.write(np.array(im).tobytes())

    proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError("ffmpeg encoding/muxing failed for town_rule 3D story video")

    pass
    print(f"Voiced 3D Story Video v4 OK: {OUT_MP4_PUBLIC.resolve()} ({OUT_MP4_PUBLIC.stat().st_size // 1024}KB, {DURATION:.2f}s)")


if __name__ == "__main__":
    render_story_video()
