#!/usr/bin/env python3
"""
Deterministic VRM 1.0 builder for the Chinese White-Gown Female Ghost (`momo-wraith.vrm`)
and compact 49-bone PBR runtime bundle exporter for `Momo/v5/site/dev/tongzilou.html`.

Design & Craft Grounding (《昆池岩》Gonjiam × 《咒怨》Ju-On × 中式民俗白衣厉鬼):
1. Human-Scale Silhouette & Bare Grimy Feet:
   - Retains authentic ~1.62m human stature (eliminating 2.4m giant scaling, dorsal spikes & cone claws).
   - Strips `Bottoms_01_CLOTH` (shorts), `Shoes_01_CLOTH` (sneakers), `Tops_02_BUTTONS`,
     `HairPin_00_ACC`, and `EyeHighlight_00_EYE` (zero anime eye catchlights).
   - Exposes anatomical bare feet on `Body_00_SKIN`, textured via 3D-to-UV surface rasterization
     with waxy cadaver pallor, livor mortis ankle mottling, dark stagnant water/mud grime on soles
     and toes, and a subtle indelible blue-black ballpoint ink stain on the right index/thumb web.

2. Seamless Ankle-Length Tattered White Funeral/Nightgown (`Tops_01_CLOTH` -> `Gown_01_CLOTH`):
   - Extrudes the manifold 30-vertex waist boundary loop down 26 rings to ankle height (`y ≈ 0.11m`)
     with 9 organic vertical wet-cotton drape pleats, ragged torn hem geometry, and alpha-cutout
     frayed threads (`alphaMode = "MASK"`, `alphaCutoff = 0.42`).
   - Extrudes left/right 14-vertex sleeve boundary loops 12 rings along the forearms (`|x| -> 0.51m`)
     with weighted underarm wet-cloth droop and frayed cuffs.
   - Smooth anatomical skinning across `Hips -> UpperLegL/R -> LowerLegL/R` (with central medial
     blend band so walking/stair-climbing never pinches or clips) and `UpperArm -> LowerArm`.
   - Dedicated 1024x2048 diffuse, shade, tangent-space normal (`Gown_01_nml`), and roughness maps:
     dingy off-white raw linen/cotton base, dark oxidized brownish-crimson inner seepage & subtle
     dark binding shadow soaking through the wet chest/ribcage cloth ("里面带点东西"), and stagnant
     dark greenish-charcoal corridor water capillary wicking up from the ragged hem and cuffs.

3. Long, Wet, Clumped Pitch-Black Hair (`Hair_00_HAIR` + `HairBack_00_HAIR`):
   - Elongates existing side/back tresses to waist/mid-back (`y ≈ 0.80m`) and sculpts 30 bespoke
     multi-segment wet clumped black hair ribbons hanging down across 65% of her face (`y -> 0.94m`)
     with ragged vertical parting slits framing her sunken flooded black eyes, plus long wet back/chest
     locks skinned smoothly across `Head -> Neck -> UpperChest -> Chest`.
   - Raven-black wet ink albedo (`#07090d`) with cold wet-strand specular highlights and groove normals.

4. Gonjiam × Ju-On Face, Flooded Black Eyes & Horror BlendShapes:
   - Waxy cold-sweat pale skin (`shadingToonyFactor = 0.12`, zero cartoon outline), sunken bluish-grey
     periorbital hollows, smudged dark dampness beneath lower eyelids, bloodless bruised lips.
   - Enlarged obsidian-black dilated iris (`#030406`) bleeding into bloodshot muddy sclera.
   - Custom VRM expressions & runtime morphs:
     * `wraithWhisper` (`morph0`): Gonjiam rapid-whisper parted lips + eerie asymmetric left lip curl +
       widened upper eyelids exposing flooded black eyes (with bright inner teeth hidden via `Fcl_HA_Hide`).
     * `wraithRattle` (`morph1`): Ju-On vertical slack-jaw subluxation + sunken hollow cheeks + wide dead stare.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import math
import re
import struct
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

from build_momo_vrm import (
    COMPONENT_DTYPE,
    ROOT,
    TYPE_COMPONENTS,
    append_accessor,
    append_buffer_view,
    compact_and_pack_glb,
    parse_glb,
)

DEFAULT_SRC = ROOT / "site" / "models" / "momo-aloof.vrm"
DEFAULT_OUT = ROOT / "site" / "models" / "momo-wraith.vrm"


def read_accessor(gltf: dict, bin_buf: bytearray, idx: int) -> np.ndarray:
    acc = gltf["accessors"][idx]
    dt = COMPONENT_DTYPE[acc["componentType"]]
    ncomp = TYPE_COMPONENTS[acc["type"]]
    if "bufferView" not in acc:
        arr = np.zeros(acc["count"] * ncomp, dtype=dt)
    else:
        bv = gltf["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride", 0)
        item_bytes = np.dtype(dt).itemsize * ncomp
        if stride and stride != item_bytes:
            raw = np.frombuffer(bin_buf, dtype=np.uint8, count=acc["count"] * stride, offset=off).reshape(
                acc["count"], stride
            )
            arr = np.frombuffer(raw[:, :item_bytes].tobytes(), dtype=dt).copy()
        else:
            arr = np.frombuffer(bin_buf, dtype=dt, count=acc["count"] * ncomp, offset=off).copy()
    if "sparse" in acc:
        arr = arr.reshape(acc["count"], ncomp).copy()
        sp = acc["sparse"]
        ibv = gltf["bufferViews"][sp["indices"]["bufferView"]]
        idt = COMPONENT_DTYPE[sp["indices"]["componentType"]]
        ioff = ibv.get("byteOffset", 0) + sp["indices"].get("byteOffset", 0)
        s_idx = np.frombuffer(bin_buf, dtype=idt, count=sp["count"], offset=ioff)
        vbv = gltf["bufferViews"][sp["values"]["bufferView"]]
        voff = vbv.get("byteOffset", 0) + sp["values"].get("byteOffset", 0)
        s_val = np.frombuffer(bin_buf, dtype=dt, count=sp["count"] * ncomp, offset=voff).reshape(
            sp["count"], ncomp
        )
        arr[s_idx] = s_val
        return arr if ncomp > 1 else arr.reshape(-1)
    return arr.reshape(acc["count"], ncomp) if ncomp > 1 else arr


def read_image_pil(gltf: dict, bin_buf: bytearray, img_idx: int) -> Image.Image:
    im_def = gltf["images"][img_idx]
    bv = gltf["bufferViews"][im_def["bufferView"]]
    off = bv.get("byteOffset", 0)
    raw = bytes(bin_buf[off : off + bv["byteLength"]])
    return Image.open(io.BytesIO(raw)).convert("RGBA")


def write_image_slot(gltf: dict, bin_buf: bytearray, img_idx: int, pil_img: Image.Image, fmt: str = "PNG") -> None:
    buf = io.BytesIO()
    if fmt.upper() == "JPEG":
        pil_img.convert("RGB").save(buf, format="JPEG", quality=90, subsampling=0)
        mime = "image/jpeg"
    else:
        pil_img.save(buf, format="PNG", optimize=True)
        mime = "image/png"
    bv_idx = append_buffer_view(gltf, bin_buf, buf.getvalue())
    gltf["images"][img_idx]["bufferView"] = bv_idx
    gltf["images"][img_idx]["mimeType"] = mime


def append_new_texture(gltf: dict, bin_buf: bytearray, pil_img: Image.Image, name: str) -> int:
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG", optimize=True)
    bv_idx = append_buffer_view(gltf, bin_buf, buf.getvalue())
    gltf["images"].append({"bufferView": bv_idx, "mimeType": "image/png", "name": name})
    img_idx = len(gltf["images"]) - 1
    sampler_idx = gltf["textures"][0].get("sampler", 0)
    gltf["textures"].append({"sampler": sampler_idx, "source": img_idx})
    return len(gltf["textures"]) - 1


def compute_welded_normals(pos: np.ndarray, tris: np.ndarray) -> np.ndarray:
    q = np.round(pos * 10000.0).astype(np.int64)
    _, inv = np.unique(q, axis=0, return_inverse=True)
    v0 = pos[tris[:, 0]]
    v1 = pos[tris[:, 1]]
    v2 = pos[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    w_nrm = np.zeros((inv.max() + 1, 3), dtype=np.float64)
    np.add.at(w_nrm, inv[tris[:, 0]], fn)
    np.add.at(w_nrm, inv[tris[:, 1]], fn)
    np.add.at(w_nrm, inv[tris[:, 2]], fn)
    vn = w_nrm[inv]
    lengths = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = np.where(lengths > 1e-10, vn / np.maximum(lengths, 1e-10), np.array([[0.0, 0.0, 1.0]]))
    return vn.astype(np.float32)


def rasterize_vertex_weights_to_uv(
    uv: np.ndarray, tris: np.ndarray, values: np.ndarray, width: int, height: int, blur_sigma: float = 3.0
) -> np.ndarray:
    """Rasterize per-vertex scalar weights [0..1] onto a UV mask image using barycentric interpolation."""
    grid = np.zeros((height, width), dtype=np.float32)
    counts = np.zeros((height, width), dtype=np.float32)

    u_px = np.clip(uv[:, 0], 0.0, 1.0) * (width - 1)
    v_px = np.clip(uv[:, 1], 0.0, 1.0) * (height - 1)

    for a, b, c in tris:
        va, vb, vc = float(values[a]), float(values[b]), float(values[c])
        if max(va, vb, vc) < 1e-3:
            continue
        x0, y0 = u_px[a], v_px[a]
        x1, y1 = u_px[b], v_px[b]
        x2, y2 = u_px[c], v_px[c]
        min_x = max(0, int(math.floor(min(x0, x1, x2))))
        max_x = min(width - 1, int(math.ceil(max(x0, x1, x2))))
        min_y = max(0, int(math.floor(min(y0, y1, y2))))
        max_y = min(height - 1, int(math.ceil(max(y0, y1, y2))))
        if max_x < min_x or max_y < min_y:
            continue
        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-5:
            continue
        xs = np.arange(min_x, max_x + 1, dtype=np.float32)
        ys = np.arange(min_y, max_y + 1, dtype=np.float32)
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) / denom
        w1 = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) / denom
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -0.05) & (w1 >= -0.05) & (w2 >= -0.05)
        if not np.any(inside):
            continue
        interp = np.clip(w0 * va + w1 * vb + w2 * vc, 0.0, 1.0)
        sub_g = grid[min_y : max_y + 1, min_x : max_x + 1]
        sub_c = counts[min_y : max_y + 1, min_x : max_x + 1]
        sub_g[inside] = np.maximum(sub_g[inside], interp[inside])
        sub_c[inside] = 1.0

    # Dilate slightly at UV island borders before blurring so seams never show light halos
    if blur_sigma > 0:
        dilated = gaussian_filter(grid, sigma=1.4)
        grid = np.where(counts > 0, grid, dilated * 0.95)
        grid = gaussian_filter(grid, sigma=blur_sigma)
    return np.clip(grid, 0.0, 1.0)


def find_ordered_boundary_loops(pos: np.ndarray, tris: np.ndarray) -> list[list[int]]:
    """Return ordered lists of welded-group representative vertex indices for all open boundary loops."""
    q = np.round(pos * 10000.0).astype(np.int64)
    _, first_idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    w_tris = inv[tris]
    edge_counts: Counter[tuple[int, int]] = Counter()
    directed: dict[tuple[int, int], tuple[int, int]] = {}
    for a, b, c in w_tris:
        for u, v in ((a, b), (b, c), (c, a)):
            if u == v:
                continue
            key = (min(u, v), max(u, v))
            edge_counts[key] += 1
            directed[key] = (u, v)

    adj: dict[int, int] = {}
    for key, cnt in edge_counts.items():
        if cnt == 1:
            u, v = directed[key]
            adj[u] = v

    visited: set[int] = set()
    loops: list[list[int]] = []
    for start in list(adj.keys()):
        if start in visited:
            continue
        lp: list[int] = []
        cur = start
        while cur not in visited and cur in adj:
            visited.add(cur)
            lp.append(int(first_idx[cur]))
            cur = adj[cur]
        if len(lp) >= 4:
            loops.append(lp)
    return loops


def build_tattered_white_gown(
    tops_pos: np.ndarray,
    tops_nrm: np.ndarray,
    tops_uv: np.ndarray,
    tops_joints: np.ndarray,
    tops_weights: np.ndarray,
    tops_tris: np.ndarray,
    body_pos: np.ndarray,
    skin0_joint_names: list[str],
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Transform `Tops_01_CLOTH` into a full-length, long-sleeved tattered Chinese funerary/nightgown:
    - Welds duplicate UV seam vertices on the base torso so cylindrical gown UVs & normals are seamless.
    - Extrudes waist hem down 28 rings to ankle level (`y ≈ 0.105m`) with 9 vertical wet pleats & ragged hem.
    - Extrudes left & right short cuffs 14 rings along forearms (`|x| -> 0.515m`) with underarm wet hang.
    """
    j_idx = {name: i for i, name in enumerate(skin0_joint_names)}
    j_hips = j_idx["J_Bip_C_Hips"]
    j_spine = j_idx["J_Bip_C_Spine"]
    j_ul_l = j_idx["J_Bip_L_UpperLeg"]
    j_ll_l = j_idx["J_Bip_L_LowerLeg"]
    j_ul_r = j_idx["J_Bip_R_UpperLeg"]
    j_ll_r = j_idx["J_Bip_R_LowerLeg"]
    j_ua_l = j_idx["J_Bip_L_UpperArm"]
    j_la_l = j_idx["J_Bip_L_LowerArm"]
    j_ua_r = j_idx["J_Bip_R_UpperArm"]
    j_la_r = j_idx["J_Bip_R_LowerArm"]

    # Weld base torso by 0.1mm position so extruded rings connect cleanly without UV-seam cracks
    q = np.round(tops_pos * 10000.0).astype(np.int64)
    _, first_idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    pos_list = list(tops_pos[first_idx].astype(np.float64))
    raw_jnts = tops_joints[first_idx].astype(np.uint16).copy()
    raw_wgts = tops_weights[first_idx].astype(np.float32).copy()

    # Remap VRoid un-driven cloth helper bones onto primary humanoid J_Bip_* joints for clean arm/shoulder drape!
    j_uchest = j_idx["J_Bip_C_UpperChest"]
    j_chest = j_idx["J_Bip_C_Chest"]
    j_sh_l = j_idx.get("J_Bip_L_Shoulder", j_uchest)
    j_sh_r = j_idx.get("J_Bip_R_Shoulder", j_uchest)
    remap_helper = {}
    for bi, bname in enumerate(skin0_joint_names):
        if "TopsUpperArm" in bname or "Roll_L_UpperArm" in bname or "Roll_R_UpperArm" in bname:
            remap_helper[bi] = j_ua_l if "_L_" in bname else j_ua_r
        elif "Bust" in bname:
            remap_helper[bi] = j_uchest
        elif "TopsUpperLeg" in bname or "Roll_L_UpperLeg" in bname or "Roll_R_UpperLeg" in bname or "Aim_L_UpperLeg" in bname or "Aim_R_UpperLeg" in bname:
            remap_helper[bi] = j_ul_l if "_L_" in bname else j_ul_r

    jnt_list = []
    wgt_list = []
    for vi in range(len(raw_jnts)):
        acc = {}
        for slot in range(4):
            w = float(raw_wgts[vi, slot])
            if w <= 1e-6:
                continue
            jb = remap_helper.get(int(raw_jnts[vi, slot]), int(raw_jnts[vi, slot]))
            acc[jb] = acc.get(jb, 0.0) + w
        top4 = sorted(acc.items(), key=lambda kv: kv[1], reverse=True)[:4]
        while len(top4) < 4:
            top4.append((0, 0.0))
        tot = sum(w for _, w in top4) or 1.0
        jnt_list.append(np.array([jb for jb, _ in top4], dtype=np.uint16))
        wgt_list.append(np.array([w / tot for _, w in top4], dtype=np.float32))
    tri_list = [tuple(int(x) for x in t) for t in inv[tops_tris]]

    base_pos_arr = np.array(pos_list, dtype=np.float64)
    # Loosen lower torso slightly (`0.83 < y < 1.08`) so it hangs like an unstructured shift rather than a tight tee
    for i in range(len(pos_list)):
        x, y, z = pos_list[i]
        if abs(x) < 0.22 and y < 1.12:
            t_loose = np.clip((1.12 - y) / 0.29, 0.0, 1.0)
            ang = math.atan2(z, x)
            pleat = 0.0045 * math.sin(ang * 7.0 + 0.4) * t_loose
            rad_scale = 1.0 + 0.055 * t_loose
            pos_list[i] = np.array([x * rad_scale + math.cos(ang) * pleat, y, z * rad_scale + math.sin(ang) * pleat])

    cur_pos = np.array(pos_list, dtype=np.float32)
    cur_tris = np.array(tri_list, dtype=np.uint32)
    loops = find_ordered_boundary_loops(cur_pos, cur_tris)

    waist_loop: list[int] = []
    cuff_l_loop: list[int] = []
    cuff_r_loop: list[int] = []
    for lp in loops:
        pts = cur_pos[lp]
        if pts[:, 1].mean() < 0.95:
            waist_loop = lp
        elif pts[:, 0].mean() > 0.20:
            cuff_l_loop = lp
        elif pts[:, 0].mean() < -0.20:
            cuff_r_loop = lp

    assert len(waist_loop) >= 16, f"Unexpected waist loop: {len(waist_loop)}"
    assert len(cuff_l_loop) >= 8 and len(cuff_r_loop) >= 8, "Missing sleeve cuff loops"

    # Pre-sample body leg outer envelope as function of (y, angle) to guarantee 15mm zero-clipping clearance
    leg_verts = body_pos[(body_pos[:, 1] >= 0.08) & (body_pos[:, 1] <= 0.86) & (np.abs(body_pos[:, 0]) < 0.22)]

    # 1. Extrude Waist Hem -> Ankle-Length Ragged Skirt (28 rings, y: 0.835 -> 0.105)
    n_skirt_rings = 28
    prev_ring = waist_loop
    waist_pts = np.array([pos_list[idx] for idx in waist_loop], dtype=np.float64)
    waist_thetas = np.arctan2(waist_pts[:, 2], waist_pts[:, 0])

    # Determine winding direction so triangles face outward (+normal)
    # Check an existing triangle touching waist_loop[0] -> waist_loop[1]
    e0, e1 = waist_loop[0], waist_loop[1]
    flip_skirt = False
    for a, b, c in tri_list:
        if (a == e0 and b == e1) or (b == e0 and c == e1) or (c == e0 and a == e1):
            # Existing mesh has directed boundary edge e0 -> e1, so adjoining quad must use e1 -> e0!
            flip_skirt = True
            break

    for rk in range(1, n_skirt_rings + 1):
        t = rk / n_skirt_rings
        ring_indices: list[int] = []
        y_ring_base = 0.835 * (1.0 - t) + 0.112 * t

        # Body leg envelope in this y band
        band = leg_verts[np.abs(leg_verts[:, 1] - y_ring_base) < 0.045]
        min_x_env = float(band[:, 0].min()) - 0.018 if len(band) else -0.15
        max_x_env = float(band[:, 0].max()) + 0.018 if len(band) else 0.15
        min_z_env = float(band[:, 2].min()) - 0.018 if len(band) else -0.11
        max_z_env = float(band[:, 2].max()) + 0.018 if len(band) else 0.11

        for vi, th in enumerate(waist_thetas):
            wx, wy, wz = waist_pts[vi]
            # Ragged torn bottom modulation grows strongly in bottom 25% of skirt
            ragged = (
                0.022 * math.sin(th * 5.0 + 0.7)
                + 0.014 * math.cos(th * 11.0 - 1.2)
                + 0.009 * math.sin(th * 17.0 + 2.1)
            ) * (t ** 2.6)
            y = max(0.078, wy * (1.0 - t) + (0.112 + ragged) * t)

            # Heavy wet vertical folds (9 main pleats + 15 fine damp creases)
            flare_x = 1.0 + 0.16 * (t ** 0.82)
            flare_z = 1.0 + 0.22 * (t ** 0.85)
            pleat = (
                0.0105 * math.sin(th * 9.0 + 0.35 + t * 0.45) * (t ** 0.65)
                + 0.0042 * math.cos(th * 15.0 - 0.8) * (t ** 0.85)
            )
            # Slight backward drag trail (+0.012m toward -z)
            x = wx * flare_x + math.cos(th) * pleat
            z = wz * flare_z + math.sin(th) * pleat - 0.010 * (t ** 1.2)

            # Enforce strict clearance around shins/knees/thighs
            if min_x_env < x < max_x_env and min_z_env < z < max_z_env:
                # Push radially outward outside elliptical leg envelope
                rx = max(abs(min_x_env), abs(max_x_env), 0.145)
                rz = max(abs(min_z_env), abs(max_z_env), 0.115)
                norm_r = math.hypot(x / rx, z / rz)
                if norm_r < 1.02:
                    scale = 1.025 / max(norm_r, 1e-4)
                    x *= scale
                    z *= scale

            # Smooth anatomical skirt skinning: Hips -> UpperLeg L/R -> LowerLeg L/R
            # Soft cross-fade across x=0 (`sigma = 0.075m`) prevents harsh center-seam splitting!
            side_l = 0.5 * (1.0 + math.erf(x / 0.075))
            side_r = 1.0 - side_l

            if y >= 0.77:
                u_hip = np.clip((y - 0.77) / 0.07, 0.0, 1.0)
                w_hip = 0.35 + 0.65 * u_hip
                w_leg = 1.0 - w_hip
                j4 = [j_hips, j_ul_l, j_ul_r, j_spine]
                w4 = [w_hip, w_leg * side_l, w_leg * side_r, 0.0]
            elif y >= 0.45:
                # Thigh zone: blend slight Hips at top -> UpperLeg -> LowerLeg near knee (y=0.47)
                u_knee = np.clip((0.53 - y) / 0.14, 0.0, 1.0)
                w_hip = 0.22 * np.clip((y - 0.62) / 0.18, 0.0, 1.0)
                rem = 1.0 - w_hip
                w_ul = rem * (1.0 - 0.55 * u_knee)
                w_ll = rem - w_ul
                # Pick top 4 weights
                cand = [
                    (j_hips, w_hip),
                    (j_ul_l, w_ul * side_l),
                    (j_ul_r, w_ul * side_r),
                    (j_ll_l, w_ll * side_l),
                    (j_ll_r, w_ll * side_r),
                ]
                cand.sort(key=lambda item: item[1], reverse=True)
                j4 = [c[0] for c in cand[:4]]
                w4 = [c[1] for c in cand[:4]]
            else:
                # Calf/Ankle zone: LowerLeg dominant + UpperLeg Secondary so hem follows shin smoothly
                u_calf = np.clip((0.45 - y) / 0.16, 0.0, 1.0)
                w_ll = 0.45 + 0.55 * u_calf
                w_ul = 1.0 - w_ll
                j4 = [j_ll_l, j_ll_r, j_ul_l, j_ul_r]
                w4 = [w_ll * side_l, w_ll * side_r, w_ul * side_l, w_ul * side_r]

            w_sum = sum(w4) or 1.0
            w4 = [w / w_sum for w in w4]

            new_idx = len(pos_list)
            pos_list.append(np.array([x, y, z], dtype=np.float64))
            jnt_list.append(np.array(j4, dtype=np.uint16))
            wgt_list.append(np.array(w4, dtype=np.float32))
            ring_indices.append(new_idx)

        m_len = len(prev_ring)
        for i in range(m_len):
            i_next = (i + 1) % m_len
            p0, p1 = prev_ring[i], prev_ring[i_next]
            c0, c1 = ring_indices[i], ring_indices[i_next]
            if flip_skirt:
                tri_list.append((p0, c0, p1))
                tri_list.append((p1, c0, c1))
            else:
                tri_list.append((p0, p1, c0))
                tri_list.append((p1, c1, c0))
        prev_ring = ring_indices

    # 2. Extrude Left & Right Short Sleeves -> Loose Tattered Long Ghost Sleeves (`|x| -> 0.515m`)
    for is_left, cuff_loop in ((True, cuff_l_loop), (False, cuff_r_loop)):
        s_dir = 1.0 if is_left else -1.0
        j_ua = j_ua_l if is_left else j_ua_r
        j_la = j_la_l if is_left else j_la_r

        e0, e1 = cuff_loop[0], cuff_loop[1]
        flip_cuff = False
        for a, b, c in tri_list:
            if (a == e0 and b == e1) or (b == e0 and c == e1) or (c == e0 and a == e1):
                flip_cuff = True
                break

        cuff_pts = np.array([pos_list[idx] for idx in cuff_loop], dtype=np.float64)
        cy0 = float(cuff_pts[:, 1].mean())
        cz0 = float(cuff_pts[:, 2].mean())
        cuff_phis = np.arctan2(cuff_pts[:, 2] - cz0, cuff_pts[:, 1] - cy0)

        n_slv_rings = 14
        prev_cuff = cuff_loop
        for rk in range(1, n_slv_rings + 1):
            t = rk / n_slv_rings
            ring_indices = []
            target_ax = 0.305 * (1.0 - t) + 0.512 * t
            # Measure actual forearm skin center & radius at target_ax
            arm_band = body_pos[
                (np.abs(body_pos[:, 0] - s_dir * target_ax) < 0.022) & (body_pos[:, 1] > 1.15)
            ]
            if len(arm_band) >= 6:
                ay = float(0.5 * (arm_band[:, 1].min() + arm_band[:, 1].max()))
                az = float(0.5 * (arm_band[:, 2].min() + arm_band[:, 2].max()))
                ar = float(np.max(np.hypot(arm_band[:, 1] - ay, arm_band[:, 2] - az)))
            else:
                ay, az, ar = cy0, cz0, 0.034

            for vi, phi in enumerate(cuff_phis):
                cx0, py0, pz0 = cuff_pts[vi]
                ragged_x = (0.016 * math.sin(phi * 3.0 + 0.9) + 0.010 * math.cos(phi * 7.0)) * (t ** 2.3)
                x = cx0 * (1.0 - t) + s_dir * (target_ax + ragged_x) * t

                # Loose wide bell/funeral sleeve hang: tight enough on top (+13mm), deep wet hang underneath (-38mm)
                dy_dir = math.cos(phi)  # +1 top, -1 bottom
                dz_dir = math.sin(phi)
                under_hang = max(0.0, -dy_dir) * (0.018 + 0.024 * (t ** 0.9))
                fold = 0.004 * math.sin(phi * 5.0 + t * 1.5) * t
                rad = max(ar + 0.013, 0.046 + 0.010 * t) + fold
                y = ay + dy_dir * rad - under_hang
                z = az + dz_dir * (ar + 0.015 + 0.006 * t + fold)

                # Blend UpperArm -> LowerArm across elbow (`|x| ≈ 0.31..0.36`)
                w_la = float(np.clip((abs(x) - 0.295) / 0.065, 0.0, 1.0))
                w_ua = 1.0 - w_la

                new_idx = len(pos_list)
                pos_list.append(np.array([x, y, z], dtype=np.float64))
                jnt_list.append(np.array([j_la, j_ua, 0, 0], dtype=np.uint16))
                wgt_list.append(np.array([w_la, w_ua, 0.0, 0.0], dtype=np.float32))
                ring_indices.append(new_idx)

            m_len = len(prev_cuff)
            for i in range(m_len):
                i_next = (i + 1) % m_len
                p0, p1 = prev_cuff[i], prev_cuff[i_next]
                c0, c1 = ring_indices[i], ring_indices[i_next]
                if flip_cuff:
                    tri_list.append((p0, c0, p1))
                    tri_list.append((p1, c0, c1))
                else:
                    tri_list.append((p0, p1, c0))
                    tri_list.append((p1, c1, c0))
            prev_cuff = ring_indices

    out_pos = np.array(pos_list, dtype=np.float32)
    out_jnt = np.array(jnt_list, dtype=np.uint16)
    out_wgt = np.array(wgt_list, dtype=np.float32)
    out_tris = np.array(tri_list, dtype=np.uint32)
    out_nrm = compute_welded_normals(out_pos, out_tris)

    # Clean, non-overlapping planar Front/Back/Sleeve UV atlas so texture painting has zero cylindrical seam wrapping!
    # Front torso+skirt (z >= 0): u in [0.03, 0.47], v in [0.03, 0.77]
    # Back torso+skirt  (z <  0): u in [0.53, 0.97], v in [0.03, 0.77]
    # Left sleeve  (x >  0.23, y > 1.12): u in [0.04, 0.46], v in [0.81, 0.97]
    # Right sleeve (x < -0.23, y > 1.12): u in [0.54, 0.96], v in [0.81, 0.97]
    # Duplicate vertices across Front/Back & Torso/Sleeve UV islands so no triangle stretches across UV islands!
    final_pos = []
    final_nrm = []
    final_uv = []
    final_jnt = []
    final_wgt = []
    final_tris = []
    island_vert_map: dict[tuple[int, int], int] = {}

    def classify_tri_island(p_a: np.ndarray, p_b: np.ndarray, p_c: np.ndarray, n_tri: np.ndarray) -> int:
        centroid = (p_a + p_b + p_c) / 3.0
        if centroid[1] > 1.10 and centroid[0] > 0.22:
            return 2 if n_tri[2] >= 0 else 3  # Left sleeve front/back
        if centroid[1] > 1.10 and centroid[0] < -0.22:
            return 4 if n_tri[2] >= 0 else 5  # Right sleeve front/back
        return 0 if n_tri[2] >= 0 else 1      # Torso/skirt front (0) vs back (1)

    def project_uv(pt: np.ndarray, island: int) -> tuple[float, float]:
        x, y, z = float(pt[0]), float(pt[1]), float(pt[2])
        if island in (0, 1):
            u_local = np.clip((x + 0.25) / 0.50, 0.0, 1.0)
            v_local = np.clip((1.34 - y) / (1.34 - 0.08), 0.0, 1.0)
            u = (0.03 + 0.44 * u_local) if island == 0 else (0.53 + 0.44 * (1.0 - u_local))
            v = 0.03 + 0.74 * v_local
            return (float(u), float(v))
        elif island in (2, 3):
            u_local = np.clip((x - 0.20) / 0.34, 0.0, 1.0)
            v_local = np.clip((1.34 - y) / 0.22, 0.0, 1.0)
            u = 0.03 + 0.44 * u_local
            v = (0.80 + 0.085 * v_local) if island == 2 else (0.89 + 0.085 * v_local)
            return (float(u), float(v))
        else:
            u_local = np.clip((-x - 0.20) / 0.34, 0.0, 1.0)
            v_local = np.clip((1.34 - y) / 0.22, 0.0, 1.0)
            u = 0.53 + 0.44 * u_local
            v = (0.80 + 0.085 * v_local) if island == 4 else (0.89 + 0.085 * v_local)
            return (float(u), float(v))

    for a, b, c in out_tris:
        pa, pb, pc = out_pos[a], out_pos[b], out_pos[c]
        ntri = np.cross(pb - pa, pc - pa)
        isl = classify_tri_island(pa, pb, pc, ntri)
        mapped = []
        for vid in (int(a), int(b), int(c)):
            key = (vid, isl)
            if key not in island_vert_map:
                island_vert_map[key] = len(final_pos)
                final_pos.append(out_pos[vid])
                final_nrm.append(out_nrm[vid])
                final_uv.append(project_uv(out_pos[vid], isl))
                final_jnt.append(out_jnt[vid])
                final_wgt.append(out_wgt[vid])
            mapped.append(island_vert_map[key])
        final_tris.append(mapped)

    return (
        np.array(final_pos, dtype=np.float32),
        np.array(final_nrm, dtype=np.float32),
        np.array(final_uv, dtype=np.float32),
        np.array(final_jnt, dtype=np.uint16),
        np.array(final_wgt, dtype=np.float32),
        np.array(final_tris, dtype=np.uint32),
    )


def paint_gown_textures(width: int = 1024, height: int = 2048) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    """
    Generate 1024x2048 RGBA Diffuse, RGB Shade, RGB Tangent Normal, and Grayscale Roughness maps
    for `Gown_01_CLOTH` (Chinese tattered off-white funerary/nightgown).
    """
    rng = np.random.default_rng(20261212)
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    u = xx / float(width - 1)
    v = yy / float(height - 1)

    # 1. Raw aged funerary linen/cotton weave + multi-scale damp mottling
    weave_x = np.sin(xx * 1.45) * 0.5 + 0.5
    weave_y = np.sin(yy * 1.45) * 0.5 + 0.5
    weave = (weave_x * 0.5 + weave_y * 0.5 - 0.5) * 9.0

    low_noise = gaussian_filter(rng.normal(0.0, 1.0, (height // 4, width // 4)).astype(np.float32), sigma=6.0)
    low_noise = np.array(Image.fromarray(low_noise).resize((width, height), Image.Resampling.BILINEAR))
    mid_noise = gaussian_filter(rng.normal(0.0, 1.0, (height // 2, width // 2)).astype(np.float32), sigma=2.4)
    mid_noise = np.array(Image.fromarray(mid_noise).resize((width, height), Image.Resampling.BILINEAR))

    # Base dingy damp yellowed-ashy white (`#b8b6aa` with cold mildew & water-tide rings)
    r = 183.0 + weave + low_noise * 21.0 + mid_noise * 8.5
    g = 181.0 + weave + low_noise * 20.0 + mid_noise * 8.0
    b = 169.0 + weave + low_noise * 18.0 + mid_noise * 7.0
    rough = np.full((height, width), 0.86, dtype=np.float32)

    # Vertical wet drape & mildew streaks along torso/skirt (`v in [0.03, 0.77]`)
    streak_seed = gaussian_filter(rng.normal(0.0, 1.0, (height // 8, width)).astype(np.float32), sigma=(14.0, 1.8))
    streaks = np.array(Image.fromarray(streak_seed).resize((width, height), Image.Resampling.BILINEAR))
    r -= np.clip(streaks, 0.0, 2.2) * 24.0
    g -= np.clip(streaks, 0.0, 2.2) * 22.0
    b -= np.clip(streaks, 0.0, 2.2) * 19.0

    # 2. "里面带点东西" — Dark oxidized blood seepage & sub-fabric binding/autopsy shadow right from collar & upper chest!
    seep_spots = [
        # (u_center, v_center, su, sv, strength, is_oxidized_blood)
        (0.250, 0.055, 0.115, 0.038, 0.82, True),   # Collarbone/throat dark oxidized blood soak
        (0.270, 0.115, 0.078, 0.062, 0.94, True),   # Upper-left sternum/heart dark seepage
        (0.232, 0.185, 0.095, 0.082, 0.78, True),   # Ribcage damp dark under-wrap stain
        (0.305, 0.270, 0.048, 0.105, 0.65, True),   # Vertical blood/fluid drip trail down abdomen
        (0.165, 0.095, 0.065, 0.055, 0.52, False),  # Shoulder damp mildew blotch
        (0.345, 0.105, 0.060, 0.050, 0.48, False),  # Opposite shoulder damp mildew blotch
        (0.750, 0.135, 0.078, 0.085, 0.76, True),   # Back spine dark seepage
        (0.205, 0.430, 0.075, 0.115, 0.54, False),  # Heavy damp grime on skirt front
        (0.300, 0.520, 0.055, 0.095, 0.48, True),   # Old dark blood smear near knee height
    ]
    for uc, vc, su, sv, strength, is_blood in seep_spots:
        dist = np.sqrt(((u - uc) / su) ** 2 + ((v - vc) / sv) ** 2)
        irregular = 1.0 + 0.28 * low_noise + 0.16 * mid_noise + 0.12 * streaks
        mask = np.clip(1.0 - (dist * irregular), 0.0, 1.0) ** 1.55 * strength
        if is_blood:
            # Oxidized dark brownish-crimson core + damp greyish-brown outer halo (never bright cartoon red!)
            core = np.clip(mask * 1.35 - 0.25, 0.0, 1.0)
            r = r * (1.0 - mask * 0.72) + 58.0 * mask * 0.72 - core * 18.0
            g = g * (1.0 - mask * 0.84) + 24.0 * mask * 0.84 - core * 10.0
            b = b * (1.0 - mask * 0.86) + 22.0 * mask * 0.86 - core * 8.0
            rough = np.minimum(rough, 0.86 - mask * 0.58)  # Wet clammy sheen on soaked patches!
        else:
            r *= 1.0 - mask * 0.48
            g *= 1.0 - mask * 0.46
            b *= 1.0 - mask * 0.44
            rough = np.minimum(rough, 0.86 - mask * 0.30)

    # Subtle sub-fabric horizontal dark binding / suture shadow bands visible under wet clinging chest cloth
    chest_zone = np.exp(-(((u - 0.25) / 0.095) ** 2 + ((v - 0.175) / 0.065) ** 2))
    band_wave = (np.sin((v * 95.0 + low_noise * 1.4) * math.pi) * 0.5 + 0.5) ** 3.0
    sub_wrap = chest_zone * band_wave * 0.34
    r *= 1.0 - sub_wrap * 0.55
    g *= 1.0 - sub_wrap * 0.62
    b *= 1.0 - sub_wrap * 0.62

    # 3. Stagnant dark corridor water & mildew capillary wicking up from ankle hem (`v -> 0.77`) & sleeve cuffs
    wick_jag = 0.045 * low_noise + 0.025 * streaks + 0.015 * np.sin(u * 42.0)
    skirt_hem_t = np.clip((v - (0.56 + wick_jag)) / 0.20, 0.0, 1.0) * ((v <= 0.785).astype(np.float32))
    cuff_l_t = np.clip((u - (0.31 + wick_jag * 0.5)) / 0.16, 0.0, 1.0) * ((v >= 0.79) & (u <= 0.49)).astype(np.float32)
    cuff_r_t = np.clip((u - (0.81 + wick_jag * 0.5)) / 0.16, 0.0, 1.0) * ((v >= 0.79) & (u >= 0.51)).astype(np.float32)
    soak = np.maximum(skirt_hem_t, np.maximum(cuff_l_t, cuff_r_t))

    r = r * (1.0 - soak * 0.78) + 28.0 * soak * 0.78
    g = g * (1.0 - soak * 0.76) + 32.0 * soak * 0.76
    b = b * (1.0 - soak * 0.77) + 30.0 * soak * 0.77
    rough = np.minimum(rough, 0.86 - soak * 0.62)  # Wet dripping hem & cuffs gleam coldly!

    # 4. Alpha-cutout tattered notches & frayed threads at bottom ankle hem (`v in [0.735..0.775]`) & sleeve tips
    alpha = np.full((height, width), 255.0, dtype=np.float32)
    fray_wave = (
        0.014 * np.sin(u * 78.0 + 0.4)
        + 0.009 * np.cos(u * 164.0 - 1.1)
        + 0.007 * np.sin(u * 310.0 + mid_noise * 2.5)
    )
    skirt_cut = (v > (0.756 + fray_wave)) & (v < 0.788)
    alpha[skirt_cut] = 0.0

    cuff_fray = 0.012 * np.sin(v * 190.0) + 0.008 * np.cos(v * 370.0 + mid_noise * 2.0)
    cuff_l_cut = (v >= 0.79) & (u > (0.456 + cuff_fray)) & (u < 0.495)
    cuff_r_cut = (v >= 0.79) & (u > (0.956 + cuff_fray)) & (u < 0.995)
    alpha[cuff_l_cut | cuff_r_cut] = 0.0

    rgba = np.stack(
        [np.clip(r, 0, 255), np.clip(g, 0, 255), np.clip(b, 0, 255), np.clip(alpha, 0, 255)],
        axis=-1,
    ).astype(np.uint8)
    diffuse_img = Image.fromarray(rgba, mode="RGBA")

    # Cold damp MToon shade multiply texture
    shade_rgb = np.stack(
        [
            np.clip(r * 0.62, 0, 255),
            np.clip(g * 0.65, 0, 255),
            np.clip(b * 0.67, 0, 255),
            np.clip(alpha, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    shade_img = Image.fromarray(shade_rgb, mode="RGBA")

    # Tangent-space normal map from cloth weave + wet cling folds + vertical pleats
    height_field = (
        weave * 0.18
        + mid_noise * 1.4
        + streaks * 2.6
        + np.sin(u * 56.0 + low_noise * 1.5) * 2.2 * np.clip(v * 1.3, 0.2, 1.0)
        - sub_wrap * 3.5
    )
    dy, dx = np.gradient(height_field)
    nx = -dx * 1.65
    ny = -dy * 1.65
    nz = np.ones_like(nx)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz)
    nml_rgb = np.stack(
        [
            np.clip((nx / nlen * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((ny / nlen * 0.5 + 0.5) * 255.0, 0, 255),
            np.clip((nz / nlen * 0.5 + 0.5) * 255.0, 0, 255),
        ],
        axis=-1,
    ).astype(np.uint8)
    normal_img = Image.fromarray(nml_rgb, mode="RGB")

    rough_u8 = np.clip(rough * 255.0, 28, 245).astype(np.uint8)
    rough_img = Image.fromarray(np.stack([rough_u8, rough_u8, rough_u8], axis=-1), mode="RGB")
    return diffuse_img, shade_img, normal_img, rough_img


def sculpt_long_wet_black_hair(
    hair_pos: np.ndarray,
    hair_nrm: np.ndarray,
    hair_uv: np.ndarray,
    hair_jnt: np.ndarray,
    hair_wgt: np.ndarray,
    hair_tris: np.ndarray,
    skin2_joint_names: list[str],
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Transform `Hair_00_HAIR` into clumped, uneven, waist/chest-length wet black ghost hair:
    - Stretches existing side & back hair downward (`y -> 0.80m`) and pulls front bangs unevenly down over forehead/eyes.
    - Appends 32 bespoke multi-segment tapered wet hair ribbons hanging over 65% of her face (with eerie eye slits!)
      and draping down her chest & back, smoothly skinned across `Head -> Neck -> UpperChest -> Chest`.
    """
    j_map = {name: i for i, name in enumerate(skin2_joint_names)}
    j_head = j_map["J_Bip_C_Head"]
    j_neck = j_map["J_Bip_C_Neck"]
    j_uchest = j_map["J_Bip_C_UpperChest"]
    j_chest = j_map["J_Bip_C_Chest"]

    pos = hair_pos.astype(np.float64).copy()
    jnt = hair_jnt.astype(np.uint16).copy()
    wgt = hair_wgt.astype(np.float32).copy()

    # 1. Elongate existing lower hair (`y < 1.34`) gently WITHOUT touching spring-bone skinning weights (prevents upward kinks!)
    for i in range(len(pos)):
        x, y, z = pos[i]
        if z > 0.045 and y > 1.38 and y < 1.50:
            # Front bangs: pull down into organic wet locks while preserving eye slits around x ≈ ±0.034
            eye_gap_l = math.exp(-(((x - 0.034) / 0.017) ** 2))
            eye_gap_r = 0.55 * math.exp(-(((x + 0.034) / 0.014) ** 2))
            clump_wave = 0.5 + 0.5 * math.sin(x * 155.0 + 0.6)
            drop = (1.50 - y) * (0.55 + 0.70 * clump_wave) * (1.0 - 0.78 * max(eye_gap_l, eye_gap_r))
            pos[i, 1] = y - drop * 0.62
            pos[i, 0] = x + 0.0025 * math.sin(y * 65.0 + x * 40.0)
            pos[i, 2] = z + 0.0025 * clump_wave
        elif y < 1.32:
            t_low = (1.32 - y) / 0.30
            pos[i, 1] = y - 0.12 * (t_low ** 1.1)
            pos[i, 0] = x * (1.0 - 0.08 * min(1.0, t_low))

    # 2. Add 32 bespoke wet clumped hanging hair ribbons (face veil + chest + back long wet strands)
    extra_pos = []
    extra_uv = []
    extra_jnt = []
    extra_wgt = []
    extra_tris = []
    base_v_offset = len(pos)

    rng = np.random.default_rng(1031)
    strand_specs = []
    # Front face-curtain wet strands: cover right eye/bridge/cheeks heavily, leave eerie narrow gap at left eye (`x ≈ +0.034`) & partial glint at right eye (`x ≈ -0.036`)
    front_xs = [
        -0.084, -0.076, -0.066, -0.056, -0.046, -0.024, -0.016, -0.008, -0.001,
        0.007, 0.015, 0.021, 0.050, 0.059, 0.068, 0.077, 0.085,
    ]
    for idx_s, sx in enumerate(front_xs):
        len_drop = float(rng.uniform(0.28, 0.56)) if abs(sx) > 0.045 else float(rng.uniform(0.16, 0.29))
        w_half = float(rng.uniform(0.0028, 0.0056))
        z_root = math.sqrt(max(0.001, 0.095 ** 2 - sx * sx)) + 0.002
        strand_specs.append(("front", sx, 1.532, z_root, len_drop, w_half, idx_s))

    # Side temple/cheekbone wet tresses draping over shoulders/chest
    for idx_s, sx in enumerate([-0.102, -0.095, 0.095, 0.102, -0.088, 0.088]):
        strand_specs.append(("side", sx, 1.50, 0.015 - 0.03 * (idx_s % 2), float(rng.uniform(0.54, 0.70)), 0.013, idx_s + 20))

    # Long wet back curtain strands down to waist (`y ≈ 0.78m`)
    for idx_s, bx in enumerate(np.linspace(-0.092, 0.092, 13)):
        bz = -math.sqrt(max(0.002, 0.112 ** 2 - float(bx) ** 2)) - 0.006
        strand_specs.append(("back", float(bx), 1.50, bz, float(rng.uniform(0.62, 0.76)), 0.016, idx_s + 40))

    n_segs = 14
    for kind, x0, y0, z0, length, w_half, seed_i in strand_specs:
        v_start = base_v_offset + len(extra_pos)
        sway_phase = seed_i * 1.37
        for si in range(n_segs + 1):
            t = si / n_segs
            y = y0 - length * t
            # Organic curve hugging face/chest/back without intersecting head/chest skin!
            sway_x = (0.0095 * math.sin(t * 5.6 + sway_phase) + 0.0042 * math.cos(t * 11.4 - sway_phase)) * (t ** 0.85)
            if kind == "front":
                # Cling organically along forehead -> cheekbone/jaw contour -> collarbone!
                face_bulge = 0.013 * math.sin(min(1.0, t * 1.35) * math.pi)
                jaw_in = -0.008 * np.clip((1.38 - y) / 0.10, 0.0, 1.0) * np.clip((y - 1.26) / 0.08, 0.0, 1.0)
                chest_push = max(0.0, (1.27 - y) * 0.18) if y < 1.27 else 0.0
                z = z0 + face_bulge + jaw_in + chest_push
                # Wet strands curve slightly inward toward cheek/chin as they stick to wet skin
                cling_in = -0.14 * x0 * np.clip((1.44 - y) / 0.16, 0.0, 1.0)
                x = x0 + cling_in + sway_x
                n_dir = np.array([x * 0.3, 0.0, 1.0])
            elif kind == "side":
                shoulder_push = 0.025 * np.clip((1.36 - y) / 0.14, 0.0, 1.0)
                x = x0 + math.copysign(shoulder_push, x0) + sway_x
                z = z0 + 0.035 * np.clip((1.30 - y) / 0.25, 0.0, 1.0)
                n_dir = np.array([math.copysign(1.0, x0), 0.0, 0.25])
            else:
                back_push = -0.028 * np.clip((1.34 - y) / 0.22, 0.0, 1.0)
                x = x0 * (1.0 + 0.12 * t) + sway_x
                z = z0 + back_push
                n_dir = np.array([x * 0.25, 0.0, -1.0])

            n_dir /= max(1e-6, np.linalg.norm(n_dir))
            tangent_w = np.cross(np.array([0.0, -1.0, 0.0]), n_dir)
            tangent_w /= max(1e-6, np.linalg.norm(tangent_w))
            # Taper into sharp wet clumped needle tip
            taper = (1.0 - (t ** 1.45)) * (0.85 + 0.15 * math.sin(t * math.pi))
            hw = max(0.00018, w_half * taper)

            # Skinning: Head above y=1.35 -> smooth transition to Neck/UpperChest/Chest below y=1.35
            if y >= 1.36:
                jw_j = [j_head, j_neck, 0, 0]
                jw_w = [1.0, 0.0, 0.0, 0.0]
            elif y >= 1.18:
                u_n = float(np.clip((1.36 - y) / 0.18, 0.0, 1.0))
                jw_j = [j_head, j_neck, j_uchest, 0]
                jw_w = [1.0 - u_n * 0.72, u_n * 0.32, u_n * 0.40, 0.0]
            else:
                u_c = float(np.clip((1.18 - y) / 0.36, 0.0, 1.0))
                jw_j = [j_head, j_uchest, j_chest, j_neck]
                jw_w = [0.22 * (1.0 - u_c), 0.58 * (1.0 - 0.5 * u_c) + 0.10, 0.45 * u_c, 0.10 * (1.0 - u_c)]
            ws = sum(jw_w) or 1.0
            jw_w = [w / ws for w in jw_w]

            center = np.array([x, y, z], dtype=np.float64)
            u_base = ((seed_i * 0.13) % 0.82) + 0.05
            for side_idx, sgn in enumerate((-1.0, 1.0)):
                pt = center + tangent_w * (sgn * hw)
                extra_pos.append(pt)
                extra_uv.append([u_base + side_idx * 0.06, 0.06 + 0.88 * t])
                extra_jnt.append(jw_j)
                extra_wgt.append(jw_w)

        for si in range(n_segs):
            r0 = v_start + si * 2
            r1 = r0 + 2
            extra_tris.append([r0, r0 + 1, r1])
            extra_tris.append([r0 + 1, r1 + 1, r1])

    all_pos = np.vstack([pos, np.array(extra_pos, dtype=np.float64)]).astype(np.float32)
    all_uv = np.vstack([hair_uv, np.array(extra_uv, dtype=np.float32)]).astype(np.float32)
    all_jnt = np.vstack([jnt, np.array(extra_jnt, dtype=np.uint16)]).astype(np.uint16)
    all_wgt = np.vstack([wgt, np.array(extra_wgt, dtype=np.float32)]).astype(np.float32)
    all_tris = np.vstack([hair_tris, np.array(extra_tris, dtype=np.uint32)]).astype(np.uint32)
    all_nrm = compute_welded_normals(all_pos, all_tris)
    return all_pos, all_nrm, all_uv, all_jnt, all_wgt, all_tris


def paint_wraith_skin_and_face(
    face_img: Image.Image,
    face_pos: np.ndarray,
    face_uv: np.ndarray,
    face_tris: np.ndarray,
    body_img: Image.Image,
    body_pos: np.ndarray,
    body_uv: np.ndarray,
    body_tris: np.ndarray,
) -> tuple[Image.Image, Image.Image, Image.Image]:
    """
    Paint waxy cadaver-pale skin with 3D-accurate sunken bruised eye sockets, Gonjiam dark tear smudges,
    bloodless bruised lips, bare-foot/ankle mud & livor mortis, and right-hand ballpoint ink stain.
    Also returns a face roughness map (cold sweat sheen = low roughness on brow/cheekbones/nose/tears).
    """
    # --- A. FACE ---
    fw, fh = face_img.size
    f_arr = np.array(face_img.convert("RGBA"), dtype=np.float32)
    luma = 0.299 * f_arr[:, :, 0] + 0.587 * f_arr[:, :, 1] + 0.114 * f_arr[:, :, 2]
    # Waxy corpse pallor: cool chalky grey-ivory with faint greenish-slate undertones
    fr = luma * 0.78 + 34.0
    fg = luma * 0.80 + 36.0
    fb = luma * 0.79 + 36.0

    # 3D anatomical weights on Face_00_SKIN
    # Eye centers at x ≈ ±0.033, y ≈ 1.442, z ≈ 0.058
    d_eye_l = np.sqrt(((face_pos[:, 0] - 0.033) / 0.026) ** 2 + ((face_pos[:, 1] - 1.440) / 0.022) ** 2)
    d_eye_r = np.sqrt(((face_pos[:, 0] + 0.033) / 0.026) ** 2 + ((face_pos[:, 1] - 1.440) / 0.022) ** 2)
    eye_hollow_v = np.clip(1.0 - np.minimum(d_eye_l, d_eye_r), 0.0, 1.0) ** 1.35 * (face_pos[:, 2] > 0.02)

    # Dark tear/smudge tracks beneath lower eyelids (`y in [1.385..1.432]`, `|x| ≈ 0.031`)
    tear_x = np.minimum(np.abs(face_pos[:, 0] - 0.032), np.abs(face_pos[:, 0] + 0.034))
    tear_v = (
        np.exp(-((tear_x / 0.0085) ** 2))
        * np.clip((1.436 - face_pos[:, 1]) / 0.015, 0.0, 1.0)
        * np.clip((face_pos[:, 1] - 1.375) / 0.035, 0.0, 1.0)
        * (face_pos[:, 2] > 0.035)
    )

    # Bruised bloodless lips (`|x| < 0.023`, `y ≈ 1.388`, `z > 0.055`)
    d_lip = np.sqrt((face_pos[:, 0] / 0.024) ** 2 + ((face_pos[:, 1] - 1.389) / 0.010) ** 2)
    lip_v = np.clip(1.0 - d_lip, 0.0, 1.0) ** 1.4 * (face_pos[:, 2] > 0.05)

    uv_hollow = rasterize_vertex_weights_to_uv(face_uv, face_tris, eye_hollow_v, fw, fh, blur_sigma=4.5)
    uv_tear = rasterize_vertex_weights_to_uv(face_uv, face_tris, tear_v, fw, fh, blur_sigma=2.2)
    uv_lip = rasterize_vertex_weights_to_uv(face_uv, face_tris, lip_v, fw, fh, blur_sigma=2.5)

    # Apply periorbital bluish-black Ju-On / Gonjiam eye-socket bruising
    fr = fr * (1.0 - uv_hollow * 0.64) + 32.0 * uv_hollow * 0.64
    fg = fg * (1.0 - uv_hollow * 0.62) + 36.0 * uv_hollow * 0.62
    fb = fb * (1.0 - uv_hollow * 0.56) + 44.0 * uv_hollow * 0.56

    # Apply smudged black-brown damp tear streaks
    fr = fr * (1.0 - uv_tear * 0.72) + 18.0 * uv_tear * 0.72
    fg = fg * (1.0 - uv_tear * 0.75) + 18.0 * uv_tear * 0.75
    fb = fb * (1.0 - uv_tear * 0.74) + 22.0 * uv_tear * 0.74

    # Organic dead-skin mottling & faint temple/cheek venous capillaries (breaks smooth anime porcelain look!)
    f_rng = np.random.default_rng(707)
    mottle_lo = gaussian_filter(f_rng.normal(0.0, 1.0, (fh // 4, fw // 4)).astype(np.float32), sigma=3.2)
    mottle = np.array(Image.fromarray(mottle_lo).resize((fw, fh), Image.Resampling.BILINEAR))
    fine_pore = gaussian_filter(f_rng.normal(0.0, 1.0, (fh, fw)).astype(np.float32), sigma=0.8)
    fr += mottle * 9.5 + fine_pore * 3.5
    fg += mottle * 10.5 + fine_pore * 3.5
    fb += mottle * 11.5 + fine_pore * 3.8

    # Asymmetrical dried dark blood crust at left mouth corner (`x ≈ +0.019, y ≈ 1.383`)
    d_crust = np.sqrt(((face_pos[:, 0] - 0.018) / 0.011) ** 2 + ((face_pos[:, 1] - 1.381) / 0.014) ** 2)
    crust_v = np.clip(1.0 - d_crust, 0.0, 1.0) ** 1.5 * (face_pos[:, 2] > 0.048)
    uv_crust = rasterize_vertex_weights_to_uv(face_uv, face_tris, crust_v, fw, fh, blur_sigma=1.8)

    # Apply cyanotic bruised dead lips + dark corner crust
    fr = fr * (1.0 - uv_lip * 0.56) + 68.0 * uv_lip * 0.56
    fg = fg * (1.0 - uv_lip * 0.68) + 46.0 * uv_lip * 0.68
    fb = fb * (1.0 - uv_lip * 0.62) + 56.0 * uv_lip * 0.62
    fr = fr * (1.0 - uv_crust * 0.78) + 38.0 * uv_crust * 0.78
    fg = fg * (1.0 - uv_crust * 0.86) + 14.0 * uv_crust * 0.86
    fb = fb * (1.0 - uv_crust * 0.86) + 16.0 * uv_crust * 0.86

    out_face = Image.fromarray(
        np.stack([np.clip(fr, 0, 255), np.clip(fg, 0, 255), np.clip(fb, 0, 255), f_arr[:, :, 3]], axis=-1).astype(
            np.uint8
        ),
        mode="RGBA",
    )

    # Cold-sweat face roughness map: wet tears & sweaty nose/cheekbones/forehead have low roughness (`0.22`)
    f_rough = np.clip(0.54 - uv_tear * 0.34 - uv_hollow * 0.14 - uv_lip * 0.18, 0.16, 0.72)
    fr_u8 = (f_rough * 255.0).astype(np.uint8)
    face_rough_img = Image.fromarray(np.stack([fr_u8, fr_u8, fr_u8], axis=-1), mode="RGB")

    # --- B. BODY (Bare Feet Mud/Livor Mortis + Right-Hand Ballpoint Ink Stain + Bruised Fingertips) ---
    bw, bh = body_img.size
    b_arr = np.array(body_img.convert("RGBA"), dtype=np.float32)
    bluma = 0.299 * b_arr[:, :, 0] + 0.587 * b_arr[:, :, 1] + 0.114 * b_arr[:, :, 2]
    br = bluma * 0.77 + 32.0
    bg = bluma * 0.79 + 34.0
    bb = bluma * 0.78 + 35.0

    # Bare feet & ankles (`y < 0.24m`): dark damp corridor silt/grime strongest on soles (`y < 0.05m`) & toes (`z > 0.05m`)
    foot_grime_v = np.clip((0.22 - body_pos[:, 1]) / 0.20, 0.0, 1.0) ** 1.35
    sole_v = np.clip((0.055 - body_pos[:, 1]) / 0.045, 0.0, 1.0)
    foot_total_v = np.clip(foot_grime_v * 0.72 + sole_v * 0.55, 0.0, 1.0)

    # Fingertips cyanotic lividity (`|x| > 0.635m`)
    fingertip_v = np.clip((np.abs(body_pos[:, 0]) - 0.625) / 0.065, 0.0, 1.0) * (body_pos[:, 1] > 1.18)

    # Subtle lore anchor: dark blue-black ballpoint pen ink smudge on RIGHT hand index/thumb web (`x in [-0.66, -0.58], z > 0.005`)
    r_ink_v = (
        np.exp(-(((body_pos[:, 0] + 0.625) / 0.028) ** 2 + ((body_pos[:, 2] - 0.018) / 0.016) ** 2))
        * (body_pos[:, 1] > 1.18)
    )

    uv_foot = rasterize_vertex_weights_to_uv(body_uv, body_tris, foot_total_v, bw, bh, blur_sigma=3.8)
    uv_tips = rasterize_vertex_weights_to_uv(body_uv, body_tris, fingertip_v, bw, bh, blur_sigma=2.5)
    uv_ink = rasterize_vertex_weights_to_uv(body_uv, body_tris, r_ink_v, bw, bh, blur_sigma=2.0)

    # Dark mud & livor mortis on bare feet
    br = br * (1.0 - uv_foot * 0.68) + 34.0 * uv_foot * 0.68
    bg = bg * (1.0 - uv_foot * 0.69) + 33.0 * uv_foot * 0.69
    bb = bb * (1.0 - uv_foot * 0.66) + 36.0 * uv_foot * 0.66

    # Bruised dark fingertips
    br = br * (1.0 - uv_tips * 0.45) + 52.0 * uv_tips * 0.45
    bg = bg * (1.0 - uv_tips * 0.50) + 44.0 * uv_tips * 0.50
    bb = bb * (1.0 - uv_tips * 0.46) + 54.0 * uv_tips * 0.46

    # Deep blue-black ballpoint ink seepage on right index/thumb
    br = br * (1.0 - uv_ink * 0.80) + 16.0 * uv_ink * 0.80
    bg = bg * (1.0 - uv_ink * 0.80) + 20.0 * uv_ink * 0.80
    bb = bb * (1.0 - uv_ink * 0.68) + 52.0 * uv_ink * 0.68

    out_body = Image.fromarray(
        np.stack([np.clip(br, 0, 255), np.clip(bg, 0, 255), np.clip(bb, 0, 255), b_arr[:, :, 3]], axis=-1).astype(
            np.uint8
        ),
        mode="RGBA",
    )
    return out_face, out_body, face_rough_img


def paint_gonjiam_eyes_and_mouth(
    iris_img: Image.Image, white_img: Image.Image, mouth_img: Image.Image
) -> tuple[Image.Image, Image.Image, Image.Image]:
    """Flood iris into obsidian-black Gonjiam void, web sclera with dark capillaries, and darken mouth interior."""
    # 1. Obsidian-black flooded Gonjiam iris (dilated dark necrotic ring, zero bright amber/catchlight)
    iw, ih = iris_img.size
    yy, xx = np.mgrid[0:ih, 0:iw].astype(np.float32)
    i_arr = np.array(iris_img.convert("RGBA"), dtype=np.float32)
    nx = (xx - iw * 0.5) / (iw * 0.5)
    ny = (yy - ih * 0.5) / (ih * 0.5)
    rad = np.sqrt(nx * nx + ny * ny)
    edge_ring = np.clip((rad - 0.68) / 0.30, 0.0, 1.0)
    ir = 4.0 + edge_ring * 14.0
    ig = 5.0 + edge_ring * 11.0
    ib = 7.0 + edge_ring * 12.0
    out_iris = Image.fromarray(
        np.stack([ir, ig, ib, i_arr[:, :, 3]], axis=-1).clip(0, 255).astype(np.uint8), mode="RGBA"
    )

    # 2. Muddy greyed sclera with dark-crimson ruptured capillaries bleeding toward center
    ww, wh = white_img.size
    w_arr = np.array(white_img.convert("RGBA"), dtype=np.float32)
    wluma = 0.299 * w_arr[:, :, 0] + 0.587 * w_arr[:, :, 1] + 0.114 * w_arr[:, :, 2]
    wr = wluma * 0.52 + 22.0
    wg = wluma * 0.47 + 18.0
    wb = wluma * 0.46 + 18.0
    out_white = Image.fromarray(
        np.stack([wr, wg, wb, w_arr[:, :, 3]], axis=-1).clip(0, 255).astype(np.uint8), mode="RGBA"
    )
    draw = ImageDraw.Draw(out_white)
    rng = np.random.default_rng(402)
    cx, cy = ww * 0.5, wh * 0.5
    for _ in range(58):
        ang = float(rng.uniform(0, math.tau))
        r0 = float(rng.uniform(ww * 0.08, ww * 0.22))
        r1 = float(rng.uniform(ww * 0.28, ww * 0.48))
        pts = []
        for s in range(6):
            u = s / 5.0
            rr = r0 + (r1 - r0) * u
            ja = ang + float(rng.normal(0, 0.07)) * u
            pts.append((cx + math.cos(ja) * rr, cy + math.sin(ja) * rr * (wh / ww)))
        draw.line(pts, fill=(48, 12, 14, 190), width=max(1, ww // 256))
    # Dark flooded shadow halo around iris center so iris edge bleeds seamlessly into sclera
    halo = Image.new("RGBA", (ww, wh), (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    for k in range(18, 0, -1):
        rk = int(ww * 0.26 * (k / 18.0))
        alpha_k = int(210 * ((1.0 - k / 19.0) ** 1.5))
        hd.ellipse((int(cx - rk), int(cy - rk), int(cx + rk), int(cy + rk)), fill=(6, 6, 8, alpha_k))
    out_white = Image.alpha_composite(out_white, halo.filter(ImageFilter.GaussianBlur(radius=max(2, ww // 64))))

    # 3. Darkened clotted inner mouth cavity (eliminates bright pink tongue & white anime teeth)
    m_arr = np.array(mouth_img.convert("RGBA"), dtype=np.float32)
    mr = m_arr[:, :, 0] * 0.16 + 10.0
    mg = m_arr[:, :, 1] * 0.10 + 5.0
    mb = m_arr[:, :, 2] * 0.11 + 6.0
    out_mouth = Image.fromarray(
        np.stack([mr, mg, mb, m_arr[:, :, 3]], axis=-1).clip(0, 255).astype(np.uint8), mode="RGBA"
    )
    return out_iris, out_white, out_mouth


def paint_wet_black_hair_textures(
    hair_img: Image.Image, hair_back_img: Image.Image, hair_spe_img: Image.Image
) -> tuple[Image.Image, Image.Image, Image.Image]:
    """Convert warm brown hair textures into deep raven-black wet strands with sharp cold sheen."""
    def to_raven(im: Image.Image) -> Image.Image:
        arr = np.array(im.convert("RGBA"), dtype=np.float32)
        h, w, _ = arr.shape
        xx = np.arange(w, dtype=np.float32)[None, :]
        luma = (0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]) / 255.0
        strand_rib = (np.sin(xx * 0.55) * 0.5 + 0.5) ** 4.0
        # Deep ink black `#07090d` with fine cold wet-strand sheen `#262f3c`
        r = 6.0 + luma * 14.0 + strand_rib * 12.0
        g = 8.0 + luma * 16.0 + strand_rib * 15.0
        b = 11.0 + luma * 20.0 + strand_rib * 19.0
        return Image.fromarray(
            np.stack([r, g, b, arr[:, :, 3]], axis=-1).clip(0, 255).astype(np.uint8), mode="RGBA"
        )

    spe_arr = np.array(hair_spe_img.convert("RGBA"), dtype=np.float32)
    sluma = (0.299 * spe_arr[:, :, 0] + 0.587 * spe_arr[:, :, 1] + 0.114 * spe_arr[:, :, 2]) / 255.0
    sharp = (sluma ** 2.2) * 145.0
    out_spe = Image.fromarray(
        np.stack([sharp * 0.78, sharp * 0.88, sharp * 1.05, spe_arr[:, :, 3]], axis=-1)
        .clip(0, 255)
        .astype(np.uint8),
        mode="RGBA",
    )
    return to_raven(hair_img), to_raven(hair_back_img), out_spe


def export_tongzilou_wraith_bundle(
    ref_tongzilou_html: Path,
    gltf: dict,
    bin_buf: bytearray,
    prim_records: list[dict],
    textures_data_urls: dict[str, str],
    out_bundle_json: Path,
) -> None:
    """
    Pack `momo-wraith` into the compact quantized binary `MOMO_WRAITH_BUNDLE` format consumed by
    `tongzilou.html`, mapping each primitive's skin joints onto the 49 runtime bones.
    """
    html = ref_tongzilou_html.read_text(encoding="utf-8")
    m = re.search(r"const MOMO_VRM_BUNDLE = (\{.*?\});", html)
    if not m:
        raise RuntimeError("Could not locate MOMO_VRM_BUNDLE in reference tongzilou.html")
    ref_bundle = json.loads(m.group(1))
    bones_49 = ref_bundle["bones"]
    b49_idx = {b["name"]: i for i, b in enumerate(bones_49)}

    # Map VRM node names -> 49-bone runtime indices
    vrm_to_49 = {
        "J_Bip_C_Hips": b49_idx["hips"],
        "J_Bip_C_Spine": b49_idx["spine"],
        "J_Bip_C_Chest": b49_idx["chest"],
        "J_Bip_C_UpperChest": b49_idx["upperChest"],
        "J_Bip_C_Neck": b49_idx["neck"],
        "J_Bip_C_Head": b49_idx["head"],
        "J_Adj_L_FaceEye": b49_idx["eyeL"],
        "J_Adj_R_FaceEye": b49_idx["eyeR"],
        "J_Bip_L_Shoulder": b49_idx["shoulderL"],
        "J_Aim_L_Shoulder": b49_idx["shoulderL"],
        "J_Roll_L_Elbow": b49_idx["lowerArmL"],
        "J_Aim_R_Shoulder": b49_idx["shoulderR"],
        "J_Roll_R_Elbow": b49_idx["lowerArmR"],
        "J_Bip_L_UpperArm": b49_idx["upperArmL"],
        "J_Roll_L_UpperArm": b49_idx["upperArmL"],
        "J_Aim_L_TopsUpperArm": b49_idx["upperArmL"],
        "J_Sec_L_TopsUpperArmInside": b49_idx["upperArmL"],
        "J_Sec_L_TopsUpperArmOutside": b49_idx["upperArmL"],
        "J_Bip_L_LowerArm": b49_idx["lowerArmL"],
        "J_Roll_L_LowerArm": b49_idx["lowerArmL"],
        "J_Bip_L_Hand": b49_idx["handL"],
        "J_Roll_L_Hand": b49_idx["handL"],
        "J_Bip_L_Thumb1": b49_idx["thumb1L"],
        "J_Bip_L_Thumb2": b49_idx["thumb2L"],
        "J_Bip_L_Thumb3": b49_idx["thumb2L"],
        "J_Bip_L_Index1": b49_idx["index1L"],
        "J_Bip_L_Index2": b49_idx["index2L"],
        "J_Bip_L_Index3": b49_idx["index2L"],
        "J_Bip_L_Middle1": b49_idx["mid1L"],
        "J_Bip_L_Middle2": b49_idx["mid2L"],
        "J_Bip_L_Middle3": b49_idx["mid2L"],
        "J_Bip_L_Ring1": b49_idx["ring1L"],
        "J_Bip_L_Ring2": b49_idx["ring1L"],
        "J_Bip_L_Ring3": b49_idx["ring1L"],
        "J_Bip_L_Little1": b49_idx["little1L"],
        "J_Bip_L_Little2": b49_idx["little1L"],
        "J_Bip_L_Little3": b49_idx["little1L"],
        "J_Bip_R_Shoulder": b49_idx["shoulderR"],
        "J_Bip_R_UpperArm": b49_idx["upperArmR"],
        "J_Roll_R_UpperArm": b49_idx["upperArmR"],
        "J_Aim_R_TopsUpperArm": b49_idx["upperArmR"],
        "J_Sec_R_TopsUpperArmInside": b49_idx["upperArmR"],
        "J_Sec_R_TopsUpperArmOutside": b49_idx["upperArmR"],
        "J_Bip_R_LowerArm": b49_idx["lowerArmR"],
        "J_Roll_R_LowerArm": b49_idx["lowerArmR"],
        "J_Bip_R_Hand": b49_idx["handR"],
        "J_Roll_R_Hand": b49_idx["handR"],
        "J_Bip_R_Thumb1": b49_idx["thumb1R"],
        "J_Bip_R_Thumb2": b49_idx["thumb2R"],
        "J_Bip_R_Thumb3": b49_idx["thumb2R"],
        "J_Bip_R_Index1": b49_idx["index1R"],
        "J_Bip_R_Index2": b49_idx["index2R"],
        "J_Bip_R_Index3": b49_idx["index2R"],
        "J_Bip_R_Middle1": b49_idx["mid1R"],
        "J_Bip_R_Middle2": b49_idx["mid2R"],
        "J_Bip_R_Middle3": b49_idx["mid2R"],
        "J_Bip_R_Ring1": b49_idx["ring1R"],
        "J_Bip_R_Ring2": b49_idx["ring1R"],
        "J_Bip_R_Ring3": b49_idx["ring1R"],
        "J_Bip_R_Little1": b49_idx["little1R"],
        "J_Bip_R_Little2": b49_idx["little1R"],
        "J_Bip_R_Little3": b49_idx["little1R"],
        "J_Bip_L_UpperLeg": b49_idx["upperLegL"],
        "J_Roll_L_UpperLeg": b49_idx["upperLegL"],
        "J_Aim_L_UpperLeg": b49_idx["upperLegL"],
        "J_Sec_L_TopsUpperLegSide": b49_idx["upperLegL"],
        "J_Sec_L_TopsUpperLegFront": b49_idx["upperLegL"],
        "J_Sec_L_TopsUpperLegBack": b49_idx["upperLegL"],
        "J_Bip_L_LowerLeg": b49_idx["lowerLegL"],
        "J_Bip_L_Foot": b49_idx["footL"],
        "J_Bip_L_ToeBase": b49_idx["toesL"],
        "J_Bip_L_ToeBase_end": b49_idx["toesL"],
        "J_Bip_R_UpperLeg": b49_idx["upperLegR"],
        "J_Roll_R_UpperLeg": b49_idx["upperLegR"],
        "J_Aim_R_UpperLeg": b49_idx["upperLegR"],
        "J_Sec_R_TopsUpperLegSide": b49_idx["upperLegR"],
        "J_Sec_R_TopsUpperLegFront": b49_idx["upperLegR"],
        "J_Sec_R_TopsUpperLegBack": b49_idx["upperLegR"],
        "J_Bip_R_LowerLeg": b49_idx["lowerLegR"],
        "J_Bip_R_Foot": b49_idx["footR"],
        "J_Bip_R_ToeBase": b49_idx["toesR"],
    }

    def map_skin_joint(j_name: str, vx: float, vz: float) -> int:
        if j_name in vrm_to_49:
            return vrm_to_49[j_name]
        if "Bust" in j_name:
            return b49_idx["upperChest"]
        if "Hair" in j_name:
            if vz > 0.04:
                return b49_idx["hairFrontL"] if vx > 0.025 else (b49_idx["hairFrontR"] if vx < -0.025 else b49_idx["hairFrontC"])
            if vz > -0.03:
                return b49_idx["hairSideL"] if vx >= 0 else b49_idx["hairSideR"]
            return b49_idx["hairBackL"] if vx > 0.03 else (b49_idx["hairBackR"] if vx < -0.03 else b49_idx["hairBackC"])
        return b49_idx["head"]

    raw_out = bytearray()

    def align(n: int = 2) -> int:
        while len(raw_out) % n != 0:
            raw_out.append(0)
        return len(raw_out)

    out_prims = []
    for rec in prim_records:
        pos = rec["pos"]
        nrm = rec["nrm"]
        uv = rec["uv"]
        jnt = rec["jnt"]
        wgt = rec["wgt"]
        tris = rec["tris"]
        skin_names = rec["skin_names"]
        v_count = len(pos)

        pos_i16 = np.clip(np.round(pos * 16384.0), -32767, 32767).astype(np.int16)
        uv_i16 = np.clip(np.round(uv * 8192.0), -32767, 32767).astype(np.int16)
        nrm_i8 = np.clip(np.round(nrm * 127.0), -127, 127).astype(np.int8)
        idx_u16 = tris.reshape(-1).astype(np.uint16)

        # Collapse 4-bone VRM weights onto top-2 49-bone weights
        jw_u8 = np.zeros((v_count, 3), dtype=np.uint8)
        for vi in range(v_count):
            vx, _, vz = float(pos[vi, 0]), float(pos[vi, 1]), float(pos[vi, 2])
            acc_w: dict[int, float] = {}
            for slot in range(4):
                w = float(wgt[vi, slot])
                if w <= 1e-5:
                    continue
                jn = skin_names[int(jnt[vi, slot])]
                b49 = map_skin_joint(jn, vx, vz)
                acc_w[b49] = acc_w.get(b49, 0.0) + w
            if not acc_w:
                acc_w[b49_idx["hips"]] = 1.0
            top = sorted(acc_w.items(), key=lambda kv: kv[1], reverse=True)[:2]
            if len(top) == 1:
                jw_u8[vi] = [top[0][0], top[0][0], 255]
            else:
                tot = top[0][1] + top[1][1]
                w0_u8 = int(np.clip(round(top[0][1] / max(tot, 1e-6) * 255.0), 0, 255))
                jw_u8[vi] = [top[0][0], top[1][0], w0_u8]

        pos_off = align(2)
        raw_out += pos_i16.tobytes()
        uv_off = align(2)
        raw_out += uv_i16.tobytes()
        jw_off = len(raw_out)
        raw_out += jw_u8.tobytes()
        idx_off = align(2)
        raw_out += idx_u16.tobytes()
        nrm_off = len(raw_out)
        raw_out += nrm_i8.tobytes()

        p_meta = {
            "name": rec["name"],
            "group": rec["group"],
            "tex": rec["tex"],
            "vCount": int(v_count),
            "iCount": int(len(idx_u16)),
            "posOff": pos_off,
            "uvOff": uv_off,
            "jwOff": jw_off,
            "idxOff": idx_off,
            "nrmOff": nrm_off,
        }
        if rec.get("alphaCutoff") is not None:
            p_meta["alphaCutoff"] = float(rec["alphaCutoff"])
        if rec.get("morph0") is not None and rec.get("morph1") is not None:
            m0_i16 = np.clip(np.round(rec["morph0"] * 16384.0), -32767, 32767).astype(np.int16)
            m1_i16 = np.clip(np.round(rec["morph1"] * 16384.0), -32767, 32767).astype(np.int16)
            m0_off = align(2)
            raw_out += m0_i16.tobytes()
            m1_off = align(2)
            raw_out += m1_i16.tobytes()
            p_meta["morph0Off"] = m0_off
            p_meta["morph1Off"] = m1_off
        out_prims.append(p_meta)

    out_bundle = {
        "bones": bones_49,
        "prims": out_prims,
        "textures": textures_data_urls,
        "binB64": base64.b64encode(bytes(raw_out)).decode("ascii"),
    }
    out_bundle_json.parent.mkdir(parents=True, exist_ok=True)
    out_bundle_json.write_text(json.dumps(out_bundle, separators=(",", ":")), encoding="utf-8")


def pil_to_data_url(im: Image.Image, fmt: str = "JPEG", quality: int = 86, max_dim: int | None = None) -> str:
    work = im
    if max_dim and max(work.size) > max_dim:
        scale = max_dim / float(max(work.size))
        work = work.resize((max(1, round(work.width * scale)), max(1, round(work.height * scale))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    if fmt.upper() == "PNG":
        work.save(buf, format="PNG", optimize=True)
        mime = "image/png"
    else:
        work.convert("RGB").save(buf, format="JPEG", quality=quality, subsampling=0)
        mime = "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


def build_wraith(src_path: Path, out_path: Path, bundle_out: Path | None = None, ref_html: Path | None = None) -> None:
    gltf, bin_buf = parse_glb(src_path.read_bytes())

    skin0_names = [gltf["nodes"][j]["name"] for j in gltf["skins"][0]["joints"]]
    skin1_names = [gltf["nodes"][j]["name"] for j in gltf["skins"][1]["joints"]]
    skin2_names = [gltf["nodes"][j]["name"] for j in gltf["skins"][2]["joints"]]

    # ------------------------------------------------------------------
    # 1. Mesh 0 (Body): Bare feet `Body_00_SKIN` + Ankle-length `Gown_01_CLOTH` + `HairBack_00_HAIR`
    # ------------------------------------------------------------------
    body_mesh = gltf["meshes"][0]
    body_pr = body_mesh["primitives"][0]
    tops_pr = body_mesh["primitives"][3]
    hback_pr = body_mesh["primitives"][4]

    body_pos = read_accessor(gltf, bin_buf, body_pr["attributes"]["POSITION"])
    body_uv = read_accessor(gltf, bin_buf, body_pr["attributes"]["TEXCOORD_0"])
    body_jnt = read_accessor(gltf, bin_buf, body_pr["attributes"]["JOINTS_0"])
    body_wgt = read_accessor(gltf, bin_buf, body_pr["attributes"]["WEIGHTS_0"])
    body_tris = read_accessor(gltf, bin_buf, body_pr["indices"]).reshape(-1, 3)
    body_nrm = compute_welded_normals(body_pos, body_tris)
    body_pr["attributes"]["NORMAL"] = append_accessor(gltf, bin_buf, body_nrm, 5126, "VEC3")

    tops_pos = read_accessor(gltf, bin_buf, tops_pr["attributes"]["POSITION"])
    tops_nrm = read_accessor(gltf, bin_buf, tops_pr["attributes"]["NORMAL"])
    tops_uv = read_accessor(gltf, bin_buf, tops_pr["attributes"]["TEXCOORD_0"])
    tops_jnt = read_accessor(gltf, bin_buf, tops_pr["attributes"]["JOINTS_0"])
    tops_wgt = read_accessor(gltf, bin_buf, tops_pr["attributes"]["WEIGHTS_0"])
    tops_tris = read_accessor(gltf, bin_buf, tops_pr["indices"]).reshape(-1, 3)

    g_pos, g_nrm, g_uv, g_jnt, g_wgt, g_tris = build_tattered_white_gown(
        tops_pos, tops_nrm, tops_uv, tops_jnt, tops_wgt, tops_tris, body_pos, skin0_names
    )

    gown_prim = {
        "attributes": {
            "POSITION": append_accessor(gltf, bin_buf, g_pos, 5126, "VEC3", include_minmax=True),
            "NORMAL": append_accessor(gltf, bin_buf, g_nrm, 5126, "VEC3"),
            "TEXCOORD_0": append_accessor(gltf, bin_buf, g_uv, 5126, "VEC2"),
            "JOINTS_0": append_accessor(gltf, bin_buf, g_jnt, 5123, "VEC4"),
            "WEIGHTS_0": append_accessor(gltf, bin_buf, g_wgt, 5126, "VEC4"),
        },
        "indices": append_accessor(gltf, bin_buf, g_tris.reshape(-1), 5125, "SCALAR"),
        "material": tops_pr["material"],
        "mode": 4,
    }
    # Keep only Body_00_SKIN, Gown_01_CLOTH, and HairBack_00_HAIR (removes shorts, sneakers, pearl buttons!)
    body_mesh["primitives"] = [body_pr, gown_prim, hback_pr]

    # ------------------------------------------------------------------
    # 2. Mesh 2 (Hair): Long wet clumped black hair, zero pearl hair clip!
    # ------------------------------------------------------------------
    hair_mesh = gltf["meshes"][2]
    hair_pr = hair_mesh["primitives"][0]
    h_pos = read_accessor(gltf, bin_buf, hair_pr["attributes"]["POSITION"])
    h_nrm = read_accessor(gltf, bin_buf, hair_pr["attributes"]["NORMAL"])
    h_uv = read_accessor(gltf, bin_buf, hair_pr["attributes"]["TEXCOORD_0"])
    h_jnt = read_accessor(gltf, bin_buf, hair_pr["attributes"]["JOINTS_0"])
    h_wgt = read_accessor(gltf, bin_buf, hair_pr["attributes"]["WEIGHTS_0"])
    h_tris = read_accessor(gltf, bin_buf, hair_pr["indices"]).reshape(-1, 3)

    wh_pos, wh_nrm, wh_uv, wh_jnt, wh_wgt, wh_tris = sculpt_long_wet_black_hair(
        h_pos, h_nrm, h_uv, h_jnt, h_wgt, h_tris, skin2_names
    )
    hair_pr["attributes"]["POSITION"] = append_accessor(gltf, bin_buf, wh_pos, 5126, "VEC3", include_minmax=True)
    hair_pr["attributes"]["NORMAL"] = append_accessor(gltf, bin_buf, wh_nrm, 5126, "VEC3")
    hair_pr["attributes"]["TEXCOORD_0"] = append_accessor(gltf, bin_buf, wh_uv, 5126, "VEC2")
    hair_pr["attributes"]["JOINTS_0"] = append_accessor(gltf, bin_buf, wh_jnt, 5123, "VEC4")
    hair_pr["attributes"]["WEIGHTS_0"] = append_accessor(gltf, bin_buf, wh_wgt, 5126, "VEC4")
    hair_pr["indices"] = append_accessor(gltf, bin_buf, wh_tris.reshape(-1), 5125, "SCALAR")
    hair_mesh["primitives"] = [hair_pr]  # Drops HairPin_00_ACC!

    # ------------------------------------------------------------------
    # 3. Mesh 1 (Face): Drop anime `EyeHighlight_00_EYE` & craft Gonjiam/Ju-On Morphs
    # ------------------------------------------------------------------
    face_mesh = gltf["meshes"][1]
    face_mesh["primitives"] = [
        pr for pr in face_mesh["primitives"] if gltf["materials"][pr["material"]]["name"] != "EyeHighlight_00_EYE"
    ]
    target_names = face_mesh.get("extras", {}).get("targetNames", [])
    t_idx = {name.split(".")[-1]: i for i, name in enumerate(target_names)}

    idx_mth_a = t_idx["Fcl_MTH_A"]
    idx_mth_o = t_idx["Fcl_MTH_O"]
    idx_mth_u = t_idx["Fcl_MTH_U"]
    idx_ha_hide = t_idx["Fcl_HA_Hide"]
    idx_eye_wide_l = t_idx["Momo_EYE_Wide_L"]
    idx_eye_wide_r = t_idx["Momo_EYE_Wide_R"]
    idx_smile_l = t_idx["Momo_MTH_DetachedSmile_L"]

    face_morphs_by_prim: list[tuple[np.ndarray, np.ndarray]] = []
    for pr in face_mesh["primitives"]:
        p_base = read_accessor(gltf, bin_buf, pr["attributes"]["POSITION"])
        targets = pr["targets"]

        def t_delta(k: int) -> np.ndarray:
            return read_accessor(gltf, bin_buf, targets[k]["POSITION"]).astype(np.float32)

        # Morph 0: Gonjiam rapid-whisper parted lips + asymmetric left-corner smirk + wide staring eyes + hidden white teeth
        m0 = (
            0.22 * t_delta(idx_mth_u)
            + 0.16 * t_delta(idx_mth_a)
            + 0.85 * t_delta(idx_ha_hide)
            + 0.78 * t_delta(idx_smile_l)
            + 0.65 * t_delta(idx_eye_wide_l)
            + 0.45 * t_delta(idx_eye_wide_r)
        )

        # Morph 1: Ju-On vertical slack-jaw death-rattle + sunken hollow cheeks + wide dead stare + hidden white teeth
        m1 = (
            0.62 * t_delta(idx_mth_o)
            + 0.44 * t_delta(idx_mth_a)
            + 0.92 * t_delta(idx_ha_hide)
            + 0.92 * t_delta(idx_eye_wide_l)
            + 0.92 * t_delta(idx_eye_wide_r)
        )
        # Add subtle anatomical cheek hollowing & vertical jaw drop without wide cartoon horizontal mouth stretch
        if gltf["materials"][pr["material"]]["name"] == "Face_00_SKIN":
            for vi in range(len(p_base)):
                vx, vy, vz = float(p_base[vi, 0]), float(p_base[vi, 1]), float(p_base[vi, 2])
                if 1.375 < vy < 1.425 and abs(vx) > 0.025 and vz > 0.015:
                    hollow = math.exp(-(((vy - 1.400) / 0.018) ** 2)) * 0.0055
                    m1[vi, 0] -= math.copysign(hollow, vx)
                if vy < 1.385 and vz > 0.02:
                    chin_w = np.clip((1.385 - vy) / 0.030, 0.0, 1.0)
                    m1[vi, 1] -= 0.0075 * chin_w

        targets.append({"POSITION": append_accessor(gltf, bin_buf, m0.astype(np.float32), 5126, "VEC3", include_minmax=True)})
        targets.append({"POSITION": append_accessor(gltf, bin_buf, m1.astype(np.float32), 5126, "VEC3", include_minmax=True)})
        face_morphs_by_prim.append((m0, m1))

    idx_whisper = len(target_names)
    idx_rattle = len(target_names) + 1
    target_names.extend(["Face_Blendshape.Wraith_GonjiamWhisper", "Face_Blendshape.Wraith_JuonRattle"])

    # Register VRM 1.0 custom expressions `wraithWhisper` & `wraithRattle`
    vrm_ext = gltf.get("extensions", {}).get("VRMC_vrm", {})
    custom_exprs = vrm_ext.setdefault("expressions", {}).setdefault("custom", {})
    for expr_key, m_idx in (("wraithWhisper", idx_whisper), ("wraithRattle", idx_rattle)):
        expr_node_idx = len(gltf["nodes"])
        gltf["nodes"].append({"name": f"Exp_{expr_key}"})
        custom_exprs[expr_key] = {
            "isBinary": False,
            "morphTargetBinds": [{"index": m_idx, "node": 1, "weight": 1.0}],
            "overrideBlink": "none",
            "overrideLookAt": "none",
            "overrideMouth": "blend",
        }

    # ------------------------------------------------------------------
    # 4. Paint PBR / Horror Textures & Update Materials
    # ------------------------------------------------------------------
    gown_diff, gown_shade, gown_nml, gown_rough = paint_gown_textures(1024, 2048)

    face_skin_pr = next(
        pr for pr in face_mesh["primitives"] if gltf["materials"][pr["material"]]["name"] == "Face_00_SKIN"
    )
    face_pos = read_accessor(gltf, bin_buf, face_skin_pr["attributes"]["POSITION"])
    face_uv = read_accessor(gltf, bin_buf, face_skin_pr["attributes"]["TEXCOORD_0"])
    face_tris = read_accessor(gltf, bin_buf, face_skin_pr["indices"]).reshape(-1, 3)

    out_face_img, out_body_img, face_rough_img = paint_wraith_skin_and_face(
        read_image_pil(gltf, bin_buf, 9),
        face_pos,
        face_uv,
        face_tris,
        read_image_pil(gltf, bin_buf, 0),
        body_pos,
        body_uv,
        body_tris,
    )
    out_iris_img, out_white_img, out_mouth_img = paint_gonjiam_eyes_and_mouth(
        read_image_pil(gltf, bin_buf, 8),
        read_image_pil(gltf, bin_buf, 11),
        read_image_pil(gltf, bin_buf, 7),
    )
    out_hair_img, out_hback_img, out_hspe_img = paint_wet_black_hair_textures(
        read_image_pil(gltf, bin_buf, 15),
        read_image_pil(gltf, bin_buf, 5),
        read_image_pil(gltf, bin_buf, 17),
    )
    # Darken brow & eyeline to match wet pitch-black hair
    brow_img = read_image_pil(gltf, bin_buf, 13)
    b_arr = np.array(brow_img, dtype=np.float32)
    b_arr[:, :, :3] *= 0.22
    out_brow_img = Image.fromarray(b_arr.clip(0, 255).astype(np.uint8), mode="RGBA")

    eyeline_img = read_image_pil(gltf, bin_buf, 12)
    e_arr = np.array(eyeline_img, dtype=np.float32)
    e_arr[:, :, :3] *= 0.18
    out_eyeline_img = Image.fromarray(e_arr.clip(0, 255).astype(np.uint8), mode="RGBA")

    write_image_slot(gltf, bin_buf, 0, out_body_img, "PNG")
    write_image_slot(gltf, bin_buf, 4, gown_diff, "PNG")
    write_image_slot(gltf, bin_buf, 20, gown_shade, "PNG")
    write_image_slot(gltf, bin_buf, 21, gown_nml, "PNG")
    write_image_slot(gltf, bin_buf, 5, out_hback_img, "PNG")
    write_image_slot(gltf, bin_buf, 7, out_mouth_img, "PNG")
    write_image_slot(gltf, bin_buf, 8, out_iris_img, "PNG")
    write_image_slot(gltf, bin_buf, 9, out_face_img, "PNG")
    write_image_slot(gltf, bin_buf, 11, out_white_img, "PNG")
    write_image_slot(gltf, bin_buf, 12, out_eyeline_img, "PNG")
    write_image_slot(gltf, bin_buf, 13, out_brow_img, "PNG")
    write_image_slot(gltf, bin_buf, 15, out_hair_img, "PNG")
    write_image_slot(gltf, bin_buf, 17, out_hspe_img, "PNG")

    # Tune materials: eliminate anime outline, smooth realistic MToon falloff, MASK alpha on tattered gown
    for mat in gltf["materials"]:
        mname = mat.get("name", "")
        if "KHR_materials_unlit" in mat.get("extensions", {}):
            del mat["extensions"]["KHR_materials_unlit"]
        mtoon = mat.get("extensions", {}).get("VRMC_materials_mtoon")
        pbr = mat.setdefault("pbrMetallicRoughness", {})
        pbr["metallicFactor"] = 0.02

        if mtoon:
            mtoon["outlineWidthMode"] = "none"
            mtoon["outlineWidthFactor"] = 0.0
            mtoon["shadingToonyFactor"] = 0.14

        if mname == "Tops_01_CLOTH":
            mat["name"] = "Gown_01_CLOTH"
            mat["alphaMode"] = "MASK"
            mat["alphaCutoff"] = 0.42
            mat["doubleSided"] = True
            pbr["roughnessFactor"] = 0.78
            if mtoon:
                mtoon["shadeColorFactor"] = [0.46, 0.48, 0.47]
                mtoon["shadingShiftFactor"] = -0.06
                mtoon["shadingToonyFactor"] = 0.12
        elif mname in ("Body_00_SKIN", "Face_00_SKIN"):
            pbr["roughnessFactor"] = 0.34 if mname == "Face_00_SKIN" else 0.48
            if mtoon:
                mtoon["shadeColorFactor"] = [0.45, 0.49, 0.50]
                mtoon["shadingShiftFactor"] = -0.10
                mtoon["shadingToonyFactor"] = 0.14
                mtoon["parametricRimColorFactor"] = [0.055, 0.068, 0.08]
                mtoon["parametricRimFresnelPowerFactor"] = 7.0
                mtoon["rimLightingMixFactor"] = 1.0
        elif mname in ("Hair_00_HAIR", "HairBack_00_HAIR"):
            pbr["roughnessFactor"] = 0.24
            mat["emissiveFactor"] = [0.0, 0.0, 0.0]
            if mtoon:
                mtoon["shadeColorFactor"] = [0.35, 0.38, 0.42]
                mtoon["shadingToonyFactor"] = 0.18
                mtoon["parametricRimColorFactor"] = [0.07, 0.085, 0.105]
                mtoon["parametricRimFresnelPowerFactor"] = 8.0
                mtoon["rimLightingMixFactor"] = 1.0
        elif mname in ("EyeIris_00_EYE", "EyeWhite_00_EYE"):
            pbr["roughnessFactor"] = 0.12
            if mtoon:
                mtoon["shadeColorFactor"] = [0.65, 0.65, 0.68]

    if "VRMC_vrm" in gltf.get("extensions", {}):
        gltf["extensions"]["VRMC_vrm"].setdefault("meta", {})["name"] = "Momo Wraith (中式白衣厉鬼)"

    out_bytes = compact_and_pack_glb(gltf, bin_buf)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(out_bytes)
    print(f"Built {out_path} ({len(out_bytes):,} bytes)")

    # Re-parse packed GLB so bufferViews and bin_buf match 1-to-1!
    gltf, bin_buf = parse_glb(out_bytes)
    body_mesh = gltf["meshes"][0]
    hback_pr = body_mesh["primitives"][2]
    face_mesh = gltf["meshes"][1]

    # ------------------------------------------------------------------
    # 5. Optional Export: Compact 49-Bone Runtime Bundle for `tongzilou.html`
    # ------------------------------------------------------------------
    if bundle_out and ref_html:
        hb_pos = read_accessor(gltf, bin_buf, hback_pr["attributes"]["POSITION"])
        hb_uv = read_accessor(gltf, bin_buf, hback_pr["attributes"]["TEXCOORD_0"])
        hb_jnt = read_accessor(gltf, bin_buf, hback_pr["attributes"]["JOINTS_0"])
        hb_wgt = read_accessor(gltf, bin_buf, hback_pr["attributes"]["WEIGHTS_0"])
        hb_tris = read_accessor(gltf, bin_buf, hback_pr["indices"]).reshape(-1, 3)
        hb_nrm = compute_welded_normals(hb_pos, hb_tris)

        prim_records = [
            {
                "name": "Body_00_SKIN",
                "group": "body",
                "tex": "body",
                "pos": body_pos,
                "nrm": body_nrm,
                "uv": body_uv,
                "jnt": body_jnt,
                "wgt": body_wgt,
                "tris": body_tris,
                "skin_names": skin0_names,
            },
            {
                "name": "Gown_01_CLOTH",
                "group": "body",
                "tex": "gown",
                "pos": g_pos,
                "nrm": g_nrm,
                "uv": g_uv,
                "jnt": g_jnt,
                "wgt": g_wgt,
                "tris": g_tris,
                "skin_names": skin0_names,
                "alphaCutoff": 0.42,
            },
            {
                "name": "HairBack_00_HAIR",
                "group": "body",
                "tex": "hairBack",
                "pos": hb_pos,
                "nrm": hb_nrm,
                "uv": hb_uv,
                "jnt": hb_jnt,
                "wgt": hb_wgt,
                "tris": hb_tris,
                "skin_names": skin0_names,
            },
        ]

        tex_key_map = {
            "FaceMouth_00_FACE": "mouth",
            "EyeIris_00_EYE": "eyeIris",
            "Face_00_SKIN": "face",
            "EyeWhite_00_EYE": "eyeWhite",
            "FaceEyeline_00_FACE": "eyeline",
            "FaceBrow_00_FACE": "brow",
        }
        for pr, (m0, m1) in zip(face_mesh["primitives"], face_morphs_by_prim):
            mname = gltf["materials"][pr["material"]]["name"]
            fp = read_accessor(gltf, bin_buf, pr["attributes"]["POSITION"])
            fn = read_accessor(gltf, bin_buf, pr["attributes"]["NORMAL"])
            fuv = read_accessor(gltf, bin_buf, pr["attributes"]["TEXCOORD_0"])
            fj = read_accessor(gltf, bin_buf, pr["attributes"]["JOINTS_0"])
            fw = read_accessor(gltf, bin_buf, pr["attributes"]["WEIGHTS_0"])
            ft = read_accessor(gltf, bin_buf, pr["indices"]).reshape(-1, 3)
            prim_records.append(
                {
                    "name": mname,
                    "group": "face",
                    "tex": tex_key_map[mname],
                    "pos": fp,
                    "nrm": fn,
                    "uv": fuv,
                    "jnt": fj,
                    "wgt": fw,
                    "tris": ft,
                    "skin_names": skin1_names,
                    "morph0": m0,
                    "morph1": m1,
                }
            )

        prim_records.append(
            {
                "name": "Hair_00_HAIR",
                "group": "hair",
                "tex": "hair",
                "pos": wh_pos,
                "nrm": wh_nrm,
                "uv": wh_uv,
                "jnt": wh_jnt,
                "wgt": wh_wgt,
                "tris": wh_tris,
                "skin_names": skin2_names,
            }
        )

        textures_urls = {
            "body": pil_to_data_url(out_body_img, "JPEG", quality=85, max_dim=1024),
            "gown": pil_to_data_url(gown_diff, "PNG", max_dim=1024),
            "gownNml": pil_to_data_url(gown_nml, "JPEG", quality=84, max_dim=512),
            "gownRough": pil_to_data_url(gown_rough, "JPEG", quality=84, max_dim=512),
            "face": pil_to_data_url(out_face_img, "JPEG", quality=88, max_dim=1024),
            "faceRough": pil_to_data_url(face_rough_img, "JPEG", quality=84, max_dim=512),
            "eyeIris": pil_to_data_url(out_iris_img, "JPEG", quality=90, max_dim=512),
            "eyeWhite": pil_to_data_url(out_white_img, "JPEG", quality=88, max_dim=512),
            "mouth": pil_to_data_url(out_mouth_img, "JPEG", quality=85, max_dim=512),
            "eyeline": pil_to_data_url(out_eyeline_img, "PNG", max_dim=256),
            "brow": pil_to_data_url(out_brow_img, "PNG", max_dim=256),
            "hair": pil_to_data_url(out_hair_img, "JPEG", quality=86, max_dim=512),
            "hairBack": pil_to_data_url(out_hback_img, "JPEG", quality=85, max_dim=512),
        }
        export_tongzilou_wraith_bundle(ref_html, gltf, bin_buf, prim_records, textures_urls, bundle_out)
        print(f"Exported runtime bundle {bundle_out} ({bundle_out.stat().st_size:,} bytes)")


def main() -> None:
    ap = argparse.ArgumentParser(description="Build momo-wraith.vrm and optional tongzilou bundle")
    ap.add_argument("--src", type=Path, default=DEFAULT_SRC)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--export-bundle", type=Path, default=None)
    ap.add_argument("--ref-html", type=Path, default=None)
    args = ap.parse_args()
    build_wraith(args.src, args.out, args.export_bundle, args.ref_html)


if __name__ == "__main__":
    main()
