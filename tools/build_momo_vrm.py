#!/usr/bin/env python3
"""
Deterministic, non-destructive VRM 1.0 refinement builder for Momo (寞寞).

Reads the baseline `site/models/placeholder.vrm` (leaving it 100% untouched byte-for-byte)
and optional CC0 hair-strand frequency reference from `assets/momo` (`sendagaya-shino`),
producing `site/models/momo-aloof.vrm`:

1. Eyes (Refined Almond Shape, Moist Upper-Lateral Catchlight & Quiet Aloofness / 疏离感):
   - Calm almond upper eyelid (-0.74 mm), lifted straighter lower lid (+0.85 mm), horizontally
     elongated & gently level/slightly drooped outer canthus (+0.84 mm X, -0.46 mm Y), lowered
     parallel-tapered double-eyelid fold, and snug iris framing.
   - Watertight closed-eye blink seam compensation (`Fcl_EYE_Close*`, `Fcl_EYE_Joy*`, `Fcl_ALL_*`).
   - Supersampled chestnut-to-amber radial-fiber iris (`深栗棕外圈 · 暖棕中层 · 浅琥珀内层`),
     porcelain-ivory shaded sclera, soft-alpha moist upper-lateral catchlight projected +0.55 mm
     onto the convex iris dome, and 9 custom `Momo_*` micro-expression morphs.

2. Softly Rounded Natural Oval Chin (告别锥子尖下巴):
   - Lifts the sharp V-cone chin apex (+3.65 mm at x=0) and gently rounds the flanking chin pad
     (+1.65 mm lateral curve) so the lower jaw silhouette forms a smooth, natural U/oval arc
     (`dy/dx = 0` at center) with recomputed position-welded smooth vertex normals.

3. Tailored, Gravity-Weighted Knit Top & Shorts (告别炮筒袖 · 真实织物法线与垂坠重量感):
   - Re-tailors the rigid 14.5 cm "cannon-barrel" T-pose sleeve cones into softly draped,
     shoulder-hugging combed-cotton sleeves (`r_skin + 8..11 mm` on top/outer deltoid, weighted
     `r_skin + 14..16 mm` underarm hang, organic cuff folds, guaranteed >= 5.5 mm skin clearance).
   - Sculpts subtle 3D torso gravity folds & collar rib thickness with welded smooth normals.
   - Generates a true 1024x2048 tangent-space normal map (`Tops_01_nml`) & `Bottoms_01_nml`
     with cotton-knit micro-weave, 2x2 ribbed collar/cuff grooves, gravity tension/catenary folds,
     contrast dusty-taupe twin collar/cuff piping, a neat Henley short placket with two real-3D
     mother-of-pearl buttons, and an inner-left-chest minimalist crescent-and-olive-sprig satin
     embroidery motif, paired with soft MToon roll-off (`shadingToonyFactor = 0.26`).

4. True 3D Minimalist Temple Hairpin (鬓边简约香槟银双细条珍珠发卡):
   - Sculpted 3D double-bar brushed champagne-silver hairpin with twin satin pearls, projected
     flush onto her open right temple hair surface and inheriting exact interpolated hair-strand
     skinning weights (`JOINTS_0` / `WEIGHTS_0`) for zero lag or clipping during head motion.
"""

from __future__ import annotations

import argparse
import io
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC = ROOT / "site" / "models" / "placeholder.vrm"
DEFAULT_OUT = ROOT / "site" / "models" / "momo-aloof.vrm"


COMPONENT_DTYPE = {
    5120: np.int8,
    5121: np.uint8,
    5122: np.int16,
    5123: np.uint16,
    5125: np.uint32,
    5126: np.float32,
}
TYPE_COMPONENTS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def parse_glb(raw: bytes) -> tuple[dict, bytearray]:
    magic, version, _ = struct.unpack_from("<4sII", raw, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError("Input is not a valid glTF 2.0 / VRM binary")
    j_len, j_type = struct.unpack_from("<II", raw, 12)
    if j_type != 0x4E4F534A:
        raise ValueError("Missing JSON chunk in GLB")
    gltf = json.loads(raw[20 : 20 + j_len].decode("utf-8"))
    b_off = 20 + j_len
    b_len, b_type = struct.unpack_from("<II", raw, b_off)
    if b_type != 0x004E4942:
        raise ValueError("Missing BIN chunk in GLB")
    bin_buf = bytearray(raw[b_off + 8 : b_off + 8 + b_len])
    return gltf, bin_buf


def compact_and_pack_glb(gltf: dict, bin_buf: bytearray) -> bytes:
    used_bvs: set[int] = set()
    for acc in gltf.get("accessors", []):
        if "bufferView" in acc:
            used_bvs.add(acc["bufferView"])
        if "sparse" in acc:
            used_bvs.add(acc["sparse"]["indices"]["bufferView"])
            used_bvs.add(acc["sparse"]["values"]["bufferView"])
    for im in gltf.get("images", []):
        if "bufferView" in im:
            used_bvs.add(im["bufferView"])

    new_bin = bytearray()
    old_to_new: dict[int, int] = {}
    new_bvs: list[dict] = []
    for old_idx in sorted(used_bvs):
        bv = dict(gltf["bufferViews"][old_idx])
        off = bv.get("byteOffset", 0)
        ln = bv["byteLength"]
        chunk = bin_buf[off : off + ln]
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        bv["buffer"] = 0
        bv["byteOffset"] = len(new_bin)
        new_bin += chunk
        old_to_new[old_idx] = len(new_bvs)
        new_bvs.append(bv)

    for acc in gltf.get("accessors", []):
        if "bufferView" in acc:
            acc["bufferView"] = old_to_new[acc["bufferView"]]
        if "sparse" in acc:
            acc["sparse"]["indices"]["bufferView"] = old_to_new[acc["sparse"]["indices"]["bufferView"]]
            acc["sparse"]["values"]["bufferView"] = old_to_new[acc["sparse"]["values"]["bufferView"]]
    for im in gltf.get("images", []):
        if "bufferView" in im:
            im["bufferView"] = old_to_new[im["bufferView"]]
    gltf["bufferViews"] = new_bvs

    while len(new_bin) % 4 != 0:
        new_bin.append(0)
    gltf["buffers"][0]["byteLength"] = len(new_bin)

    j_bytes = json.dumps(gltf, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    pad_j = (4 - (len(j_bytes) % 4)) % 4
    if pad_j:
        j_bytes += b" " * pad_j
    total_len = 12 + 8 + len(j_bytes) + 8 + len(new_bin)
    out = bytearray()
    out += struct.pack("<4sII", b"glTF", 2, total_len)
    out += struct.pack("<II", len(j_bytes), 0x4E4F534A)
    out += j_bytes
    out += struct.pack("<II", len(new_bin), 0x004E4942)
    out += new_bin
    return bytes(out)


def append_buffer_view(gltf: dict, bin_buf: bytearray, payload: bytes, target: int | None = None) -> int:
    while len(bin_buf) % 4 != 0:
        bin_buf.append(0)
    offset = len(bin_buf)
    bin_buf += payload
    bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(payload)}
    if target is not None:
        bv["target"] = target
    gltf["bufferViews"].append(bv)
    return len(gltf["bufferViews"]) - 1


def append_accessor(
    gltf: dict,
    bin_buf: bytearray,
    arr: np.ndarray,
    component_type: int,
    acc_type: str,
    include_minmax: bool = False,
) -> int:
    dtype = COMPONENT_DTYPE[component_type]
    arr_c = np.ascontiguousarray(arr, dtype=dtype)
    bv_idx = append_buffer_view(gltf, bin_buf, arr_c.tobytes())
    acc: dict = {
        "bufferView": bv_idx,
        "byteOffset": 0,
        "componentType": component_type,
        "count": int(arr_c.shape[0]),
        "type": acc_type,
    }
    if include_minmax and len(arr_c) > 0:
        if arr_c.ndim == 1:
            acc["min"] = [int(arr_c.min()) if np.issubdtype(dtype, np.integer) else float(arr_c.min())]
            acc["max"] = [int(arr_c.max()) if np.issubdtype(dtype, np.integer) else float(arr_c.max())]
        else:
            acc["min"] = [float(v) for v in arr_c.min(axis=0)]
            acc["max"] = [float(v) for v in arr_c.max(axis=0)]
    gltf["accessors"].append(acc)
    return len(gltf["accessors"]) - 1


def read_accessor(gltf: dict, bin_buf: bytearray, acc_idx: int) -> np.ndarray:
    acc = gltf["accessors"][acc_idx]
    dtype = COMPONENT_DTYPE[acc["componentType"]]
    num = TYPE_COMPONENTS[acc["type"]]
    cnt = acc["count"]
    arr = np.zeros((cnt, num), dtype=dtype)
    if "bufferView" in acc:
        bv = gltf["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride", 0)
        item_sz = np.dtype(dtype).itemsize * num
        if not stride or stride == item_sz:
            arr = np.frombuffer(bin_buf, dtype=dtype, count=cnt * num, offset=off).reshape((cnt, num)).copy()
        else:
            for i in range(cnt):
                arr[i] = np.frombuffer(bin_buf, dtype=dtype, count=num, offset=off + i * stride)
    if "sparse" in acc:
        sp = acc["sparse"]
        scnt = sp["count"]
        if scnt > 0:
            ibv = gltf["bufferViews"][sp["indices"]["bufferView"]]
            idtype = COMPONENT_DTYPE[sp["indices"]["componentType"]]
            ioff = ibv.get("byteOffset", 0) + sp["indices"].get("byteOffset", 0)
            idxs = np.frombuffer(bin_buf, dtype=idtype, count=scnt, offset=ioff)
            vbv = gltf["bufferViews"][sp["values"]["bufferView"]]
            voff = vbv.get("byteOffset", 0) + sp["values"].get("byteOffset", 0)
            vals = np.frombuffer(bin_buf, dtype=dtype, count=scnt * num, offset=voff).reshape((scnt, num))
            arr[idxs] = vals
    return arr


def write_dense_vec_accessor(gltf: dict, bin_buf: bytearray, acc_idx: int, arr: np.ndarray) -> None:
    acc = gltf["accessors"][acc_idx]
    arr_f = np.asarray(arr, dtype=np.float32)
    bv_idx = append_buffer_view(gltf, bin_buf, arr_f.tobytes())
    acc.pop("sparse", None)
    acc["bufferView"] = bv_idx
    acc["byteOffset"] = 0
    acc["count"] = int(arr_f.shape[0])
    acc["min"] = [float(v) for v in arr_f.min(axis=0)]
    acc["max"] = [float(v) for v in arr_f.max(axis=0)]


def write_sparse_vec3_accessor(gltf: dict, bin_buf: bytearray, arr: np.ndarray, eps: float = 1e-6) -> int:
    arr_f = np.asarray(arr, dtype=np.float32)
    cnt = int(arr_f.shape[0])
    mag = np.linalg.norm(arr_f, axis=1)
    nz = np.flatnonzero(mag > eps).astype(np.uint32)
    acc: dict = {
        "componentType": 5126,
        "count": cnt,
        "type": "VEC3",
        "normalized": False,
        "min": [float(v) for v in arr_f.min(axis=0)] if cnt else [0.0, 0.0, 0.0],
        "max": [float(v) for v in arr_f.max(axis=0)] if cnt else [0.0, 0.0, 0.0],
    }
    if len(nz) > 0:
        idx_bv = append_buffer_view(gltf, bin_buf, nz.tobytes())
        val_bv = append_buffer_view(gltf, bin_buf, arr_f[nz].tobytes())
        acc["sparse"] = {
            "count": int(len(nz)),
            "indices": {"bufferView": idx_bv, "byteOffset": 0, "componentType": 5125},
            "values": {"bufferView": val_bv, "byteOffset": 0},
        }
    gltf["accessors"].append(acc)
    return len(gltf["accessors"]) - 1


def update_sparse_morph(gltf: dict, bin_buf: bytearray, acc_idx: int, arr: np.ndarray) -> None:
    arr_f = np.asarray(arr, dtype=np.float32)
    mag = np.linalg.norm(arr_f, axis=1)
    nz = np.flatnonzero(mag > 1e-6).astype(np.uint32)
    acc = gltf["accessors"][acc_idx]
    acc.pop("bufferView", None)
    acc.pop("byteOffset", None)
    acc.pop("sparse", None)
    acc["min"] = [float(v) for v in arr_f.min(axis=0)]
    acc["max"] = [float(v) for v in arr_f.max(axis=0)]
    if len(nz) > 0:
        idx_bv = append_buffer_view(gltf, bin_buf, nz.tobytes())
        val_bv = append_buffer_view(gltf, bin_buf, arr_f[nz].tobytes())
        acc["sparse"] = {
            "count": int(len(nz)),
            "indices": {"bufferView": idx_bv, "byteOffset": 0, "componentType": 5125},
            "values": {"bufferView": val_bv, "byteOffset": 0},
        }


def get_image_pil(gltf: dict, bin_buf: bytearray, img_idx: int) -> Image.Image:
    img_def = gltf["images"][img_idx]
    bv = gltf["bufferViews"][img_def["bufferView"]]
    off = bv.get("byteOffset", 0)
    raw = bytes(bin_buf[off : off + bv["byteLength"]])
    return Image.open(io.BytesIO(raw))


def replace_image_png(gltf: dict, bin_buf: bytearray, img_idx: int, pil_img: Image.Image) -> None:
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG", optimize=True)
    bv_idx = append_buffer_view(gltf, bin_buf, buf.getvalue())
    gltf["images"][img_idx]["bufferView"] = bv_idx
    gltf["images"][img_idx]["mimeType"] = "image/png"


def add_new_png_texture(gltf: dict, bin_buf: bytearray, name: str, pil_img: Image.Image) -> int:
    buf = io.BytesIO()
    pil_img.save(buf, format="PNG", optimize=True)
    bv_idx = append_buffer_view(gltf, bin_buf, buf.getvalue())
    gltf["images"].append({"name": name, "mimeType": "image/png", "bufferView": bv_idx})
    img_idx = len(gltf["images"]) - 1
    sampler_idx = gltf["textures"][0].get("sampler", 0) if gltf.get("textures") else 0
    gltf["textures"].append({"sampler": sampler_idx, "source": img_idx})
    return len(gltf["textures"]) - 1


def compute_welded_vertex_normals(pos: np.ndarray, tris: np.ndarray) -> np.ndarray:
    """
    Computes smooth area-weighted vertex normals while welding UV-split seam vertices
    (including x=0 symmetry seams) so MToon shading and normal-extruded outlines stay silky smooth.
    """
    v0 = pos[tris[:, 0]]
    v1 = pos[tris[:, 1]]
    v2 = pos[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    nrm = np.zeros_like(pos, dtype=np.float64)
    np.add.at(nrm, tris[:, 0], fn)
    np.add.at(nrm, tris[:, 1], fn)
    np.add.at(nrm, tris[:, 2], fn)

    # Weld normals across coincident 3D positions (within 0.05 mm)
    quant = np.round(pos * 20000.0).astype(np.int64)
    buckets: dict[tuple[int, int, int], list[int]] = {}
    for idx, q in enumerate(quant):
        key = (int(q[0]), int(q[1]), int(q[2]))
        buckets.setdefault(key, []).append(idx)
    for idxs in buckets.values():
        if len(idxs) > 1:
            avg = nrm[idxs].sum(axis=0)
            nrm[idxs] = avg
    # Enforce x=0 horizontal symmetry on midline vertices
    mid = np.abs(pos[:, 0]) < 0.0004
    nrm[mid, 0] = 0.0
    lens = np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = np.where(lens > 1e-10, nrm / np.maximum(lens, 1e-10), np.array([0.0, 0.0, 1.0]))
    return nrm.astype(np.float32)


def connected_components(num_verts: int, tris: np.ndarray) -> list[np.ndarray]:
    adj = [set() for _ in range(num_verts)]
    for a, b, c in tris:
        ia, ib, ic = int(a), int(b), int(c)
        adj[ia].update((ib, ic))
        adj[ib].update((ia, ic))
        adj[ic].update((ia, ib))
    seen = set()
    comps = []
    for i in range(num_verts):
        if i in seen:
            continue
        stack = [i]
        comp = []
        while stack:
            cur = stack.pop()
            if cur in seen:
                continue
            seen.add(cur)
            comp.append(cur)
            stack.extend(adj[cur] - seen)
        comps.append(np.array(sorted(comp), dtype=np.int32))
    return comps


def smooth_bell(val: np.ndarray, center: float, half_width: float) -> np.ndarray:
    u = np.clip((val - center) / max(1e-6, half_width), -1.0, 1.0)
    return 0.5 * (1.0 + np.cos(np.pi * u))


# ---------------------------------------------------------------------------
# 1. Almond Eyes, Softly Rounded Oval Chin & Custom Micro-Expression Morphs
# ---------------------------------------------------------------------------

def eye_almond_displacement_field(pos: np.ndarray, is_upper_only: bool = False, is_crease: bool = False) -> np.ndarray:
    disp = np.zeros_like(pos, dtype=np.float32)
    ax = np.abs(pos[:, 0])
    sgn = np.where(pos[:, 0] >= 0.0, 1.0, -1.0)
    y = pos[:, 1]
    z = pos[:, 2]

    front_mask = smooth_bell(z, 0.056, 0.030) * (z > 0.026)
    eye_x_bell = smooth_bell(ax, 0.0445, 0.032)
    eye_y_bell = smooth_bell(y, 1.4445, 0.025)
    region = front_mask * eye_x_bell * eye_y_bell

    if is_crease:
        outer_t = np.clip((ax - 0.028) / 0.016, 0.0, 1.0)
        disp[:, 0] += sgn * (0.0042 * (outer_t ** 1.25))
        disp[:, 1] += -0.00145 - 0.00055 * outer_t
        disp[:, 2] += -0.00025 * outer_t
        return disp

    upper_w = np.clip((y - 1.4435) / 0.0075, 0.0, 1.0) * smooth_bell(y, 1.4535, 0.0155)
    arch_horiz = smooth_bell(ax, 0.0425, 0.0215)
    dy_upper = -0.00074 * upper_w * arch_horiz

    outer_bell = smooth_bell(ax, 0.0605, 0.0135) * smooth_bell(y, 1.4450, 0.0145) * front_mask
    dx_outer = 0.00084 * sgn * outer_bell
    dy_outer = -0.00046 * outer_bell

    if is_upper_only:
        disp[:, 0] = dx_outer
        disp[:, 1] = dy_upper * front_mask + dy_outer
        return disp

    lower_w = np.clip((1.4425 - y) / 0.0072, 0.0, 1.0) * smooth_bell(y, 1.4340, 0.0130)
    inner_mid = smooth_bell(ax, 0.0415, 0.0205)
    dy_lower = +0.00085 * lower_w * inner_mid * front_mask

    disp[:, 0] = dx_outer
    disp[:, 1] = (dy_upper + dy_lower) * front_mask + dy_outer * 0.92
    disp[region < 1e-5] = 0.0
    return disp


def face_delicacy_and_rounded_chin_field(pos: np.ndarray) -> np.ndarray:
    """
    Reshapes the artificial sharp V-cone chin (`y_min = 1.3522 at x=0`) into a soft,
    natural U-curved oval human chin (`有一点自然圆润弧度的下巴，彻底消除尖锥感`),
    while refining the nasal bridge and neutral lip poise.
    """
    disp = np.zeros_like(pos, dtype=np.float32)
    x = pos[:, 0]
    ax = np.abs(x)
    sgn = np.where(x >= 0.0, 1.0, -1.0)
    y = pos[:, 1]
    z = pos[:, 2]

    # 1. Strictly-Convex Hyperbolic Chin Rounding (eliminates |x| V-kink with zero polygon bumps!):
    # Replaces linear V-cone slope k*|x| with smooth hyperbola k*(sqrt(x^2 + r0^2) - |x|)
    chin_front = np.clip((z - 0.005) / 0.030, 0.0, 1.0)
    # Smooth C^2 vertical falloff from chin tip (y=1.352) up to lower lip hollow (y=1.377)
    u_cy = np.clip((1.377 - y) / 0.025, 0.0, 1.0)
    chin_vert = u_cy * u_cy * (3.0 - 2.0 * u_cy)
    r0 = 0.0115
    hyp_lift = 0.275 * (np.sqrt(x * x + r0 * r0) - ax)  # +3.16 mm at x=0, strictly convex d2y/dx2 > 0!
    disp[:, 1] += hyp_lift * chin_vert * chin_front
    # Gentle profile tip softening (-0.65 mm Z at very bottom tip)
    disp[:, 2] += -0.00065 * smooth_bell(ax, 0.0, 0.013) * (u_cy ** 2) * chin_front

    # 2. Delicate nasal bridge & tip refinement
    nose_y = smooth_bell(y, 1.425, 0.022)
    nose_x = smooth_bell(ax, 0.0, 0.013)
    nose_z = np.clip((z - 0.065) / 0.018, 0.0, 1.0)
    disp[:, 2] += 0.00042 * nose_y * nose_x * nose_z
    disp[:, 0] += -0.00032 * sgn * smooth_bell(ax, 0.0065, 0.0065) * nose_y * nose_z

    # 3. Poised, calm neutral mouth corners & sealed neutral lip slit
    mc_x = smooth_bell(ax, 0.0185, 0.0095)
    mc_y = smooth_bell(y, 1.3885, 0.0095)
    mc_z = np.clip((z - 0.052) / 0.020, 0.0, 1.0)
    disp[:, 1] += -0.00044 * mc_x * mc_y * mc_z

    lip_cx = smooth_bell(ax, 0.0, 0.017) * np.clip((z - 0.062) / 0.014, 0.0, 1.0)
    up_lip_seal = smooth_bell(y, 1.3915, 0.0038) * (y >= 1.3888)
    lo_lip_seal = smooth_bell(y, 1.3860, 0.0038) * (y < 1.3888)
    disp[:, 1] += (-0.00034 * up_lip_seal + 0.00036 * lo_lip_seal) * lip_cx
    return disp


def sculpt_face_and_morphs(gltf: dict, bin_buf: bytearray) -> dict:
    face_mesh = gltf["meshes"][1]
    target_names: list[str] = face_mesh["extras"]["targetNames"]
    name_to_tidx = {n.split(".")[-1]: idx for idx, n in enumerate(target_names)}

    close_morph_keys = [
        "Fcl_EYE_Close",
        "Fcl_EYE_Close_L",
        "Fcl_EYE_Close_R",
        "Fcl_EYE_Joy",
        "Fcl_EYE_Joy_L",
        "Fcl_EYE_Joy_R",
        "Fcl_ALL_Joy",
        "Fcl_ALL_Fun",
    ]
    close_tidxs = [name_to_tidx[k] for k in close_morph_keys if k in name_to_tidx]

    custom_names = [
        "Face_Blendshape.Momo_EYELID_Aloof_L",
        "Face_Blendshape.Momo_EYELID_Aloof_R",
        "Face_Blendshape.Momo_LOWERLID_Tight_L",
        "Face_Blendshape.Momo_LOWERLID_Tight_R",
        "Face_Blendshape.Momo_EYE_Wide_L",
        "Face_Blendshape.Momo_EYE_Wide_R",
        "Face_Blendshape.Momo_MTH_DetachedSmile_L",
        "Face_Blendshape.Momo_MTH_DetachedSmile_R",
        "Face_Blendshape.Momo_BRW_CalmFlat",
    ]
    custom_per_prim: dict[str, list[np.ndarray]] = {cn: [] for cn in custom_names}

    iris_pos0 = read_accessor(gltf, bin_buf, face_mesh["primitives"][1]["attributes"]["POSITION"])
    iris_center_y = float(iris_pos0[:, 1].mean())
    stats = {}

    for prim in face_mesh["primitives"]:
        mat_name = gltf["materials"][prim["material"]]["name"]
        pos_acc_idx = prim["attributes"]["POSITION"]
        pos = read_accessor(gltf, bin_buf, pos_acc_idx)
        tris = read_accessor(gltf, bin_buf, prim["indices"]).reshape((-1, 3))
        d_rest = np.zeros_like(pos, dtype=np.float32)

        if mat_name == "Face_00_SKIN":
            d_rest = eye_almond_displacement_field(pos) + face_delicacy_and_rounded_chin_field(pos)

        elif mat_name == "FaceMouth_00_FACE":
            d_rest = face_delicacy_and_rounded_chin_field(pos)
            d_rest[:, 2] -= 0.00075

        elif mat_name == "FaceEyeline_00_FACE":
            for comp in connected_components(len(pos), tris):
                c_pts = pos[comp]
                if float(c_pts[:, 1].min()) > 1.4575:
                    d_rest[comp] = eye_almond_displacement_field(c_pts, is_crease=True) * 0.78
                else:
                    d_rest[comp] = eye_almond_displacement_field(c_pts, is_upper_only=True)

        elif mat_name == "EyeWhite_00_EYE":
            d_rest = eye_almond_displacement_field(pos) * 0.45

        elif mat_name == "EyeIris_00_EYE":
            for side_sgn in (1.0, -1.0):
                mask = (pos[:, 0] * side_sgn) > 0
                cx = float(pos[mask, 0].mean())
                d_rest[mask, 0] = (pos[mask, 0] - cx) * (0.995 - 1.0)
                d_rest[mask, 1] = (pos[mask, 1] - iris_center_y) * (1.014 - 1.0) - 0.00042

        elif mat_name == "EyeHighlight_00_EYE":
            uv_acc_idx = prim["attributes"]["TEXCOORD_0"]
            uv = read_accessor(gltf, bin_buf, uv_acc_idx)
            comps = connected_components(len(pos), tris)
            for side_sgn in (1.0, -1.0):
                side_iris = iris_pos0[(iris_pos0[:, 0] * side_sgn) > 0]
                side_comps = [c for c in comps if float(pos[c, 0].mean()) * side_sgn > 0]
                side_comps.sort(key=lambda c: float(pos[c, 0].max() - pos[c, 0].min()), reverse=True)
                eye_cx = 0.04134 * side_sgn
                eye_cy = iris_center_y - 0.00042
                specs = [
                    (+0.0035, +0.00110, 0.00110, 0.00092, 0.25, 0.50, 0.19),
                    (+0.0017, +0.00220, 0.00048, 0.00042, 0.25, 0.50, 0.19),
                    (-0.0031, -0.00280, 0.00048, 0.00042, 0.75, 0.50, 0.19),
                ]
                for slot_idx, comp in enumerate(side_comps[:3]):
                    dx_off, dy_off, rx, ry, u0, v0, uv_r = specs[slot_idx]
                    pts = pos[comp]
                    old_cx = float(pts[:, 0].mean())
                    old_cy = float(pts[:, 1].mean())
                    old_rx = max(1e-5, float(pts[:, 0].max() - pts[:, 0].min()) * 0.5)
                    old_ry = max(1e-5, float(pts[:, 1].max() - pts[:, 1].min()) * 0.5)
                    nx = (pts[:, 0] - old_cx) / old_rx
                    ny = (pts[:, 1] - old_cy) / old_ry
                    new_x = eye_cx + dx_off + nx * rx
                    new_y = eye_cy + dy_off + ny * ry
                    new_z = np.zeros_like(new_x)
                    for k_i in range(len(new_x)):
                        d2 = (side_iris[:, 0] - new_x[k_i]) ** 2 + (side_iris[:, 1] - new_y[k_i]) ** 2
                        nn = np.argsort(d2)[:4]
                        w_nn = 1.0 / (d2[nn] + 1e-8)
                        z_surf = float(np.sum(side_iris[nn, 2] * w_nn) / np.sum(w_nn))
                        new_z[k_i] = z_surf + 0.00055
                    d_rest[comp, 0] = new_x - pts[:, 0]
                    d_rest[comp, 1] = new_y - pts[:, 1]
                    d_rest[comp, 2] = new_z - pts[:, 2]
                    uv[comp, 0] = u0 + nx * uv_r
                    uv[comp, 1] = v0 - ny * uv_r
            write_dense_vec_accessor(gltf, bin_buf, uv_acc_idx, uv)

        elif mat_name == "FaceBrow_00_FACE":
            ax = np.abs(pos[:, 0])
            sgn = np.where(pos[:, 0] >= 0.0, 1.0, -1.0)
            arch_peak = smooth_bell(ax, 0.044, 0.022)
            inner_t = smooth_bell(ax, 0.024, 0.012)
            d_rest[:, 1] = -0.00175 * arch_peak - 0.00055 * inner_t - 0.00045
            d_rest[:, 0] = 0.00045 * sgn * np.clip((ax - 0.045) / 0.022, 0.0, 1.0)

        if np.any(np.abs(d_rest) > 1e-7):
            new_pos = pos + d_rest
            write_dense_vec_accessor(gltf, bin_buf, pos_acc_idx, new_pos)
            if mat_name == "Face_00_SKIN" and "NORMAL" in prim["attributes"]:
                smooth_nrm = compute_welded_vertex_normals(new_pos, tris)
                write_dense_vec_accessor(gltf, bin_buf, prim["attributes"]["NORMAL"], smooth_nrm)
            stats[mat_name] = round(float(np.linalg.norm(d_rest, axis=1).max() * 1000.0), 3)

            if mat_name in ("Face_00_SKIN", "FaceEyeline_00_FACE", "EyeWhite_00_EYE", "EyeHighlight_00_EYE"):
                for tidx in close_tidxs:
                    m_acc_idx = prim["targets"][tidx]["POSITION"]
                    m_delta = read_accessor(gltf, bin_buf, m_acc_idx)
                    move_mag = np.linalg.norm(m_delta, axis=1)
                    w_comp = np.clip((move_mag - 0.00015) / 0.0018, 0.0, 1.0)[:, None]
                    if mat_name == "EyeHighlight_00_EYE" and tidx in (
                        name_to_tidx.get("Fcl_EYE_Close"),
                        name_to_tidx.get("Fcl_EYE_Close_L"),
                        name_to_tidx.get("Fcl_EYE_Close_R"),
                    ):
                        t_key = target_names[tidx].split(".")[-1]
                        side_sel = (
                            (pos[:, 0] > 0) if t_key.endswith("_L")
                            else ((pos[:, 0] < 0) if t_key.endswith("_R") else np.ones(len(pos), dtype=bool))
                        )
                        hl_hide = m_delta.copy()
                        hl_hide[side_sel, 2] -= 0.0045
                        update_sparse_morph(gltf, bin_buf, m_acc_idx, hl_hide)
                    elif np.any(w_comp > 0):
                        update_sparse_morph(gltf, bin_buf, m_acc_idx, m_delta - w_comp * d_rest)

        cur_pos = pos + d_rest
        c_deltas = {cn: np.zeros_like(cur_pos, dtype=np.float32) for cn in custom_names}

        if mat_name in ("Face_00_SKIN", "FaceEyeline_00_FACE"):
            is_el = mat_name == "FaceEyeline_00_FACE"
            close_L = read_accessor(gltf, bin_buf, prim["targets"][name_to_tidx["Fcl_EYE_Close_L"]]["POSITION"])
            close_R = read_accessor(gltf, bin_buf, prim["targets"][name_to_tidx["Fcl_EYE_Close_R"]]["POSITION"])
            wide_src = read_accessor(gltf, bin_buf, prim["targets"][name_to_tidx["Fcl_EYE_Surprised"]]["POSITION"])
            fun_mth = read_accessor(gltf, bin_buf, prim["targets"][name_to_tidx["Fcl_MTH_Fun"]]["POSITION"])

            y = cur_pos[:, 1]
            x = cur_pos[:, 0]
            z = cur_pos[:, 2]

            upper_mask = (np.clip((y - 1.4435) / 0.0045, 0.0, 1.0) if not is_el else np.ones_like(y))[:, None]
            c_deltas["Face_Blendshape.Momo_EYELID_Aloof_L"] = close_L * upper_mask * 0.36
            c_deltas["Face_Blendshape.Momo_EYELID_Aloof_R"] = close_R * upper_mask * 0.36

            if not is_el:
                for side_key, sgn_val in (("L", 1.0), ("R", -1.0)):
                    side_m = ((x * sgn_val) > 0.004).astype(np.float32)
                    low_band = smooth_bell(y, 1.4348, 0.0082) * smooth_bell(np.abs(x), 0.0425, 0.021) * (z > 0.032)
                    w_low = side_m * low_band
                    c_deltas[f"Face_Blendshape.Momo_LOWERLID_Tight_{side_key}"][:, 1] = 0.00185 * w_low
                    c_deltas[f"Face_Blendshape.Momo_LOWERLID_Tight_{side_key}"][:, 2] = 0.00025 * w_low

            c_deltas["Face_Blendshape.Momo_EYE_Wide_L"] = wide_src * ((x > 0.0)[:, None].astype(np.float32)) * 0.78
            c_deltas["Face_Blendshape.Momo_EYE_Wide_R"] = wide_src * ((x < 0.0)[:, None].astype(np.float32)) * 0.78

            mouth_zone = np.clip((1.418 - y) / 0.015, 0.0, 1.0)[:, None]
            c_deltas["Face_Blendshape.Momo_MTH_DetachedSmile_L"] = (
                fun_mth * mouth_zone * np.clip((x + 0.003) / 0.006, 0.0, 1.0)[:, None] * 0.72
            )
            c_deltas["Face_Blendshape.Momo_MTH_DetachedSmile_R"] = (
                fun_mth * mouth_zone * np.clip((-x + 0.003) / 0.006, 0.0, 1.0)[:, None] * 0.72
            )

        elif mat_name == "FaceMouth_00_FACE":
            fun_mth = read_accessor(gltf, bin_buf, prim["targets"][name_to_tidx["Fcl_MTH_Fun"]]["POSITION"])
            x = cur_pos[:, 0]
            c_deltas["Face_Blendshape.Momo_MTH_DetachedSmile_L"] = (
                fun_mth * np.clip((x + 0.003) / 0.006, 0.0, 1.0)[:, None] * 0.72
            )
            c_deltas["Face_Blendshape.Momo_MTH_DetachedSmile_R"] = (
                fun_mth * np.clip((-x + 0.003) / 0.006, 0.0, 1.0)[:, None] * 0.72
            )

        elif mat_name == "FaceBrow_00_FACE":
            ax = np.abs(cur_pos[:, 0])
            c_deltas["Face_Blendshape.Momo_BRW_CalmFlat"][:, 1] = -0.0011 * smooth_bell(ax, 0.036, 0.022)

        for cn in custom_names:
            custom_per_prim[cn].append(c_deltas[cn])

    face_node_idx = next((idx for idx, nd in enumerate(gltf["nodes"]) if nd.get("mesh") == 1), 1)
    custom_expr_map = {
        "momoAloofLidL": "Face_Blendshape.Momo_EYELID_Aloof_L",
        "momoAloofLidR": "Face_Blendshape.Momo_EYELID_Aloof_R",
        "momoLowerTightL": "Face_Blendshape.Momo_LOWERLID_Tight_L",
        "momoLowerTightR": "Face_Blendshape.Momo_LOWERLID_Tight_R",
        "momoEyeWideL": "Face_Blendshape.Momo_EYE_Wide_L",
        "momoEyeWideR": "Face_Blendshape.Momo_EYE_Wide_R",
        "momoDetachedSmileL": "Face_Blendshape.Momo_MTH_DetachedSmile_L",
        "momoDetachedSmileR": "Face_Blendshape.Momo_MTH_DetachedSmile_R",
        "momoBrowCalm": "Face_Blendshape.Momo_BRW_CalmFlat",
    }

    for cn in custom_names:
        target_names.append(cn)
        for pidx, prim in enumerate(face_mesh["primitives"]):
            acc_idx = write_sparse_vec3_accessor(gltf, bin_buf, custom_per_prim[cn][pidx])
            prim["targets"].append({"POSITION": acc_idx})

    vrm_custom = gltf["extensions"]["VRMC_vrm"]["expressions"].setdefault("custom", {})
    for expr_name, full_tname in custom_expr_map.items():
        tidx = target_names.index(full_tname)
        vrm_custom[expr_name] = {
            "isBinary": False,
            "morphTargetBinds": [{"index": tidx, "node": face_node_idx, "weight": 1.0}],
            "overrideBlink": "none",
            "overrideLookAt": "none",
            "overrideMouth": "none",
        }

    return stats


# ---------------------------------------------------------------------------
# 2. 3D Sleeve De-Flaring ("告别炮筒袖"), Cloth Gravity Drape & 3D Accessories
# ---------------------------------------------------------------------------


def sculpt_and_stabilize_front_bangs(gltf: dict, bin_buf: bytearray) -> dict:
    """
    Fixes the 'David Tao' overly long drooping diagonal bang curtain:
    1. Forensics: `rig.js` scales all hair spring stiffness by 0.4x and forces `gravityPower=0.32`,
       which made `J_Sec_Hair1_01..04` / `J_Sec_Hair2_01..04` collapse 5.5 cm downward over her left eye.
    2. Geometry trim & airy feathering: lifts and gently sweeps the front forehead bang strands
       (`Comp` tips above y=1.425 with front z > 0.045) so they skim delicately at/above eyebrow
       level (`y ~ 1.473..1.478` over the eye aperture), tapering cleanly past the outer temple
       with subtle strand separation.
    3. Physics stabilization: anchors forehead bang vertices primarily to `J_Bip_C_Head` (100% at
       forehead root -> 82% at tip, keeping 18% subtle tip micro-bounce) and boosts `J_Sec_Hair1_01..04`
       spring stiffness so front bangs stay light and airy instead of sagging over her eye.
    """
    hair_node = next(n for n in gltf["nodes"] if n.get("mesh") == 2)
    hair_skin = gltf["skins"][hair_node["skin"]]
    nodes = gltf["nodes"]

    # Find skin joint index for J_Bip_C_Head inside hair_skin["joints"]
    head_joint_slot = None
    for slot_idx, node_idx in enumerate(hair_skin["joints"]):
        if nodes[node_idx].get("name") == "J_Bip_C_Head":
            head_joint_slot = slot_idx
            break

    h_prim = gltf["meshes"][2]["primitives"][0]
    pos_idx = h_prim["attributes"]["POSITION"]
    nrm_idx = h_prim["attributes"]["NORMAL"]
    jnt_idx = h_prim["attributes"]["JOINTS_0"]
    wgt_idx = h_prim["attributes"]["WEIGHTS_0"]

    h_pos = read_accessor(gltf, bin_buf, pos_idx)
    h_tris = read_accessor(gltf, bin_buf, h_prim["indices"]).reshape((-1, 3))
    h_jnt = read_accessor(gltf, bin_buf, jnt_idx)
    h_wgt = read_accessor(gltf, bin_buf, wgt_idx).astype(np.float32)

    comps = connected_components(len(h_pos), h_tris)
    trimmed_comps = 0
    max_trim_mm = 0.0

    for ci, comp in enumerate(comps):
        pts = h_pos[comp]
        # Identify short front forehead/temple bang strands (do NOT touch long chest locks y_min < 1.38!)
        is_short_front_bang = (pts[:, 2].max() > 0.046) and (pts[:, 1].min() > 1.420)
        if not is_short_front_bang:
            continue

        trimmed_comps += 1
        y_top = float(pts[:, 1].max())
        y_bot = float(pts[:, 1].min())
        span_y = max(0.02, y_top - y_bot)

        for vi in comp:
            vx, vy, vz = float(h_pos[vi, 0]), float(h_pos[vi, 1]), float(h_pos[vi, 2])
            if vz < 0.025:
                continue
            # Normalized distance from crown root (0.0) to bang tip (1.0)
            t_tip = float(np.clip((1.545 - vy) / max(0.035, 1.545 - y_bot), 0.0, 1.0))
            if t_tip <= 0.01:
                continue

            # Stronger trim directly above the left eye aperture (x in [-0.01..+0.062]),
            # tapering smoothly toward the outer temple (x > 0.068) for a natural side-swept arc!
            over_left_eye = float(smooth_bell(np.array([vx]), 0.032, 0.044)[0])
            over_center_wisp = float(smooth_bell(np.array([vx]), -0.026, 0.018)[0])

            # Lift bang length by +9.5 mm over left eye, +5.5 mm on center wisp, +3.5 mm at outer temple
            dy_trim = (0.0098 * over_left_eye + 0.0052 * over_center_wisp + 0.0032) * (t_tip ** 1.35)
            # Gentle side sweep toward +X (+3.2 mm) on the left-sweeping fringe so it frames the brow cleanly
            dx_sweep = (0.0032 * (t_tip ** 1.25) * over_left_eye) if vx > -0.008 else 0.0
            # Keep trimmed bangs hugging the forehead curve slightly (-1.2 mm Z at tip so they don't stick out)
            dz_hug = -0.0014 * (t_tip ** 1.5) * max(over_left_eye, over_center_wisp)

            h_pos[vi, 0] += dx_sweep
            h_pos[vi, 1] += dy_trim
            h_pos[vi, 2] += dz_hug
            max_trim_mm = max(max_trim_mm, math.hypot(dx_sweep, dy_trim) * 1000.0)

            # Stabilize skinning weights: real short bangs sit on the forehead (J_Bip_C_Head),
            # retaining 16% subtle spring-bone bounce at the very tips so they never collapse 5.5 cm!
            if head_joint_slot is not None:
                spring_keep = 0.16 * (t_tip ** 1.8)
                head_w = 1.0 - spring_keep
                cur_j = h_jnt[vi].copy()
                cur_w = h_wgt[vi].copy()
                if head_joint_slot in cur_j:
                    slot_pos = int(np.where(cur_j == head_joint_slot)[0][0])
                    other_mask = np.arange(4) != slot_pos
                    other_sum = float(cur_w[other_mask].sum())
                    if other_sum > 1e-6:
                        cur_w[other_mask] *= spring_keep / other_sum
                        cur_w[slot_pos] = head_w
                    else:
                        cur_w[:] = 0.0
                        cur_w[slot_pos] = 1.0
                else:
                    # Keep top-3 existing spring weights scaled to spring_keep, insert head_joint_slot at smallest slot
                    min_slot = int(np.argmin(cur_w))
                    other_mask = np.arange(4) != min_slot
                    other_sum = float(cur_w[other_mask].sum())
                    if other_sum > 1e-6:
                        cur_j[min_slot] = head_joint_slot
                        cur_w[other_mask] *= spring_keep / other_sum
                        cur_w[min_slot] = head_w
                    else:
                        cur_j[:] = 0
                        cur_w[:] = 0.0
                        cur_j[0] = head_joint_slot
                        cur_w[0] = 1.0
                h_jnt[vi] = cur_j
                h_wgt[vi] = cur_w

    write_dense_vec_accessor(gltf, bin_buf, pos_idx, h_pos)
    smooth_h_nrm = compute_welded_vertex_normals(h_pos, h_tris)
    write_dense_vec_accessor(gltf, bin_buf, nrm_idx, smooth_h_nrm)
    write_dense_vec_accessor(gltf, bin_buf, wgt_idx, h_wgt)
    # Write updated JOINTS_0 preserving original integer componentType
    j_acc = gltf["accessors"][jnt_idx]
    j_dtype = COMPONENT_DTYPE[j_acc["componentType"]]
    j_bv = append_buffer_view(gltf, bin_buf, np.ascontiguousarray(h_jnt, dtype=j_dtype).tobytes())
    j_acc["bufferView"] = j_bv
    j_acc["byteOffset"] = 0

    # Also boost stiffness of short upper-head bang springs (J_Sec_Hair1_01..04) so even after
    # rig.js multiplies stiffness by 0.4x, temple & bang tips stay light and bouncy!
    sb = gltf.get("extensions", {}).get("VRMC_springBone", {})
    boosted_springs = 0
    for sp in sb.get("springs", []):
        jlist = sp.get("joints", [])
        if not jlist:
            continue
        first_name = nodes[jlist[0]["node"]].get("name", "")
        if any(tag in first_name for tag in ("Hair1_01", "Hair1_02", "Hair1_03", "Hair1_04")):
            boosted_springs += 1
            for jt in jlist:
                jt["stiffness"] = 2.35
                jt["gravityPower"] = 0.0
                jt["dragForce"] = 0.65

    return {
        "trimmedBangComponents": trimmed_comps,
        "maxBangTrimMm": round(max_trim_mm, 2),
        "boostedBangSprings": boosted_springs,
    }


def sculpt_sleeves_and_bodice_drape(gltf: dict, bin_buf: bytearray) -> dict:
    """
    Tailors `Tops_01_CLOTH` in 3D:
    - Eliminates the rigid 14.5 cm "cannon-barrel" T-pose sleeve flare (`|x| in [0.155..0.321]`),
      draping the top/outer deltoid wall (`+Y` in T-pose) close to the arm (`r_skin + 8.5 mm`)
      under simulated gravity while preserving a soft, weighted underarm hang (`r_skin + 15 mm`),
      an angled feminine sleeve hem, and organic cloth wave ripples — strictly enforcing
      `>= 5.8 mm` radial clearance over `Body_00_SKIN` at every arm vertex!
    - Sculpts subtle 3D gravity drape folds on the torso bodice and raised collar rib thickness,
      then recomputes position-welded smooth vertex normals.
    """
    body_mesh = gltf["meshes"][0]
    skin_prim = body_mesh["primitives"][0]
    tops_prim = body_mesh["primitives"][3]

    skin_pos = read_accessor(gltf, bin_buf, skin_prim["attributes"]["POSITION"])
    tops_pos = read_accessor(gltf, bin_buf, tops_prim["attributes"]["POSITION"])
    tops_tris = read_accessor(gltf, bin_buf, tops_prim["indices"]).reshape((-1, 3))

    new_pos = tops_pos.copy()
    arm_skin_mask = (np.abs(skin_pos[:, 0]) > 0.125) & (skin_pos[:, 1] > 1.15)
    arm_skin = skin_pos[arm_skin_mask]

    max_sleeve_pull_mm = 0.0
    for i in range(len(new_pos)):
        vx, vy, vz = float(new_pos[i, 0]), float(new_pos[i, 1]), float(new_pos[i, 2])
        ax = abs(vx)
        sgn = 1.0 if vx >= 0.0 else -1.0

        # A. Sleeve tailoring & gravity drape (|x| > 0.152, y > 1.12)
        if ax > 0.152 and vy > 1.12:
            t_sleeve = np.clip((ax - 0.152) / (0.3206 - 0.152), 0.0, 1.0)
            blend = t_sleeve ** 0.85

            # Local arm centerline & directional skin radius from actual Body_00_SKIN vertices
            band = arm_skin[(np.abs(arm_skin[:, 0] - vx) < 0.020) & ((arm_skin[:, 0] * sgn) > 0)]
            if len(band) < 4:
                band = arm_skin[(arm_skin[:, 0] * sgn) > 0]
            cy = float(np.median(band[:, 1]))
            cz = float(np.median(band[:, 2]))

            dy = vy - cy
            dz = vz - cz
            r_cur = math.hypot(dy, dz)
            if r_cur < 1e-5:
                continue
            uy, uz = dy / r_cur, dz / r_cur
            theta = math.atan2(dz, dy)  # theta=0 is +Y (outer-top of arm!), theta=pi is -Y (underarm!)

            # Directional skin radius along (uy, uz)
            b_dy = band[:, 1] - cy
            b_dz = band[:, 2] - cz
            b_r = np.hypot(b_dy, b_dz)
            cos_sim = (b_dy * uy + b_dz * uz) / np.maximum(b_r, 1e-5)
            dir_pts = b_r[cos_sim > 0.65]
            r_skin_dir = float(dir_pts.max()) if len(dir_pts) > 0 else float(np.percentile(b_r, 85))

            # Top/outer wall (uy > 0) hugs shoulder/arm softly (+8.5 mm); underarm (uy < 0) hangs with weight (+15.5 mm)
            topness = 0.5 * (1.0 + uy)  # 1 at +Y outer-top, 0 at -Y underarm
            ease_mm = 0.0085 * topness + 0.0155 * (1.0 - topness)
            # Soft multi-fold cloth ripple around the cuff opening (breaks rigid geometric pipe circle!)
            fold_wave = 0.0016 * math.sin(3.0 * theta + 0.6) * (0.35 + 0.65 * t_sleeve)
            # Slight inward rolled-hem taper right at the cuff lip (t_sleeve > 0.86)
            cuff_roll = -0.0018 * max(0.0, (t_sleeve - 0.84) / 0.16)

            r_target = max(r_skin_dir + 0.0058, r_skin_dir + ease_mm + fold_wave + cuff_roll)
            r_final = r_cur * (1.0 - 0.88 * blend) + min(r_cur, r_target) * (0.88 * blend)
            r_final = max(r_skin_dir + 0.0058, r_final)

            # Angled tailored sleeve hem: shorten the flaring outer-top edge (-11 mm in |x|) so cuff drapes gracefully
            dx_tailor = -0.0115 * sgn * (t_sleeve ** 1.4) * (0.30 + 0.70 * topness)
            # Slight gravity sag (-2.8 mm in Y in T-pose / toward elbow)
            dy_sag = -0.0026 * blend * (1.0 - 0.4 * topness)

            nx = vx + dx_tailor
            ny = cy + uy * r_final + dy_sag
            nz = cz + uz * r_final
            pull = math.hypot(nx - vx, math.hypot(ny - vy, nz - vz)) * 1000.0
            max_sleeve_pull_mm = max(max_sleeve_pull_mm, pull)
            new_pos[i] = (nx, ny, nz)

        # B. Bodice 3D vertical/catenary drape folds & tactile ribbed collar thickness
        elif ax <= 0.152:
            # Collar rib thickness (+1.2 mm outward normal relief around crew neck y > 1.285)
            if vy > 1.282 and ax < 0.095:
                collar_w = float(smooth_bell(np.array([vy]), 1.304, 0.022)[0])
                new_pos[i, 2] += (0.0012 if vz >= 0 else -0.0010) * collar_w
            # Front/back bodice subtle 3D gravity hang waves (y in [0.91..1.21])
            if 0.905 < vy < 1.215:
                hang_env = math.sin(np.clip((1.215 - vy) / 0.31, 0.0, 1.0) * math.pi * 0.88)
                fold_3d = (
                    0.0019 * math.sin(vx * 58.0)
                    + 0.0012 * math.cos(vx * 96.0 + 0.7)
                ) * hang_env
                new_pos[i, 2] += fold_3d * (1.0 if vz >= 0 else -0.8)

    write_dense_vec_accessor(gltf, bin_buf, tops_prim["attributes"]["POSITION"], new_pos)
    smooth_nrm = compute_welded_vertex_normals(new_pos, tops_tris)
    write_dense_vec_accessor(gltf, bin_buf, tops_prim["attributes"]["NORMAL"], smooth_nrm)
    return {"maxSleeveTailorMm": round(max_sleeve_pull_mm, 2)}


def _build_rounded_bar_mesh(
    p0: np.ndarray,
    p1: np.ndarray,
    normal_dir: np.ndarray,
    half_width: float,
    half_thick: float,
    n_len: int = 10,
    n_ring: int = 10,
    uv_box: tuple[float, float, float, float] = (0.05, 0.05, 0.45, 0.95),
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Generates a smooth stadium/capsule-profile 3D bar from p0 to p1 oriented to surface normal."""
    tang = p1 - p0
    L = float(np.linalg.norm(tang))
    tang = tang / max(L, 1e-6)
    nrm = normal_dir / max(float(np.linalg.norm(normal_dir)), 1e-6)
    bitan = np.cross(nrm, tang)
    bitan /= max(float(np.linalg.norm(bitan)), 1e-6)
    nrm = np.cross(tang, bitan)

    verts, norms, uvs, tris = [], [], [], []
    u0, v0, u1, v1 = uv_box

    for i in range(n_len + 1):
        u_t = i / n_len
        # Gently taper width at rounded ends
        end_taper = math.sin(min(1.0, min(u_t, 1.0 - u_t) / 0.14) * math.pi * 0.5) if min(u_t, 1.0 - u_t) < 0.14 else 1.0
        end_taper = max(0.28, end_taper)
        # Slight natural curve hugging the temple curvature (+0.45 mm mid-arch)
        arch = 0.00045 * math.sin(u_t * math.pi)
        center = p0 * (1.0 - u_t) + p1 * u_t + nrm * arch

        for j in range(n_ring):
            ang = (2.0 * math.pi * j) / n_ring
            cb, sn = math.cos(ang), math.sin(ang)
            off = bitan * (cb * half_width * end_taper) + nrm * (sn * half_thick * (0.7 + 0.3 * end_taper))
            vn = bitan * (cb / max(half_width, 1e-5)) + nrm * (sn / max(half_thick, 1e-5))
            vn /= max(float(np.linalg.norm(vn)), 1e-6)
            verts.append(center + off)
            norms.append(vn)
            uvs.append([u0 + (u1 - u0) * u_t, v0 + (v1 - v0) * (j / n_ring)])

    for i in range(n_len):
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            a = i * n_ring + j
            b = i * n_ring + jn
            c = (i + 1) * n_ring + jn
            d = (i + 1) * n_ring + j
            tris.append([a, b, c])
            tris.append([a, c, d])

    # Cap ends
    for end_i, flip in ((0, True), (n_len, False)):
        c_pt = p0 if end_i == 0 else p1
        c_n = -tang if end_i == 0 else tang
        c_idx = len(verts)
        verts.append(c_pt)
        norms.append(c_n)
        uvs.append([(u0 + u1) * 0.5, (v0 + v1) * 0.5])
        base = end_i * n_ring
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            if flip:
                tris.append([c_idx, base + jn, base + j])
            else:
                tris.append([c_idx, base + j, base + jn])

    return (
        np.asarray(verts, dtype=np.float32),
        np.asarray(norms, dtype=np.float32),
        np.asarray(uvs, dtype=np.float32),
        np.asarray(tris, dtype=np.uint16),
    )


def _build_uv_ellipsoid(
    center: np.ndarray,
    normal_dir: np.ndarray,
    r_tangent: float,
    r_normal: float,
    n_lat: int = 8,
    n_lon: int = 12,
    uv_box: tuple[float, float, float, float] = (0.55, 0.05, 0.95, 0.95),
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    nrm = normal_dir / max(float(np.linalg.norm(normal_dir)), 1e-6)
    up = np.array([0.0, 1.0, 0.0], dtype=np.float32)
    if abs(float(np.dot(nrm, up))) > 0.9:
        up = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    t1 = np.cross(up, nrm)
    t1 /= max(float(np.linalg.norm(t1)), 1e-6)
    t2 = np.cross(nrm, t1)

    verts, norms, uvs, tris = [], [], [], []
    u0, v0, u1, v1 = uv_box
    for i in range(n_lat + 1):
        phi = math.pi * i / n_lat
        sp, cp = math.sin(phi), math.cos(phi)
        for j in range(n_lon + 1):
            th = 2.0 * math.pi * j / n_lon
            ct, st = math.cos(th), math.sin(th)
            local = t1 * (sp * ct * r_tangent) + t2 * (sp * st * r_tangent) + nrm * (cp * r_normal)
            ln = t1 * (sp * ct / max(r_tangent, 1e-5)) + t2 * (sp * st / max(r_tangent, 1e-5)) + nrm * (cp / max(r_normal, 1e-5))
            ln /= max(float(np.linalg.norm(ln)), 1e-6)
            verts.append(center + local)
            norms.append(ln)
            uvs.append([u0 + (u1 - u0) * (j / n_lon), v0 + (v1 - v0) * (i / n_lat)])

    stride = n_lon + 1
    for i in range(n_lat):
        for j in range(n_lon):
            a = i * stride + j
            b = a + 1
            c = (i + 1) * stride + j + 1
            d = (i + 1) * stride + j
            tris.append([a, d, c])
            tris.append([a, c, b])

    return (
        np.asarray(verts, dtype=np.float32),
        np.asarray(norms, dtype=np.float32),
        np.asarray(uvs, dtype=np.float32),
        np.asarray(tris, dtype=np.uint16),
    )


def _transfer_nearest_skin_weights(
    query_pts: np.ndarray,
    ref_pts: np.ndarray,
    ref_joints: np.ndarray,
    ref_weights: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Copies exact skinning bone indices & normalized weights from nearest surface vertex."""
    j_out = np.zeros((len(query_pts), 4), dtype=ref_joints.dtype)
    w_out = np.zeros((len(query_pts), 4), dtype=np.float32)
    for idx, pt in enumerate(query_pts):
        d2 = np.sum((ref_pts - pt[None, :]) ** 2, axis=1)
        nearest = int(np.argmin(d2))
        j_out[idx] = ref_joints[nearest]
        w = ref_weights[nearest].astype(np.float32)
        s = float(w.sum())
        w_out[idx] = w / s if s > 1e-6 else np.array([1.0, 0.0, 0.0, 0.0], dtype=np.float32)
    return j_out, w_out


def add_3d_hairpin_and_collar_buttons(gltf: dict, bin_buf: bytearray) -> dict:
    """
    1. Adds a delicate real-3D double-bar brushed champagne-silver & twin-pearl hairpin
       onto Momo's open right temple (`x < 0`, `Hair` mesh), inheriting exact underlying
       hair bone weights so it moves cohesively with hair physics and head turns.
    2. Adds two tiny 5.0 mm real-3D mother-of-pearl buttons onto the front Henley placket
       of `Tops_01_CLOTH` (`Tops_02_BUTTONS` material prefix `Tops_` so `scene.js` desk
       clipping applies automatically!).
    """
    # Build shared satin-metal + mother-of-pearl texture atlas (128x64: left=champagne silver, right=warm pearl)
    W, H = 128, 64
    atlas = np.zeros((H, W, 3), dtype=np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # Left half: brushed muted champagne-silver pewter (#D6D2CC with fine metallic sheen)
    sheen_m = 1.0 + 0.10 * np.sin((xx / 64.0) * math.pi) + 0.03 * np.sin(yy * 0.9)
    atlas[:, :64, 0] = 212.0 * sheen_m[:, :64]
    atlas[:, :64, 1] = 208.0 * sheen_m[:, :64]
    atlas[:, :64, 2] = 203.0 * sheen_m[:, :64]
    # Right half: warm iridescent ivory pearl (#F4EFE8 with soft nacre lustre)
    pearl_g = 1.0 + 0.08 * np.cos(((yy - 24.0) / 32.0) * math.pi)
    atlas[:, 64:, 0] = 242.0 * pearl_g[:, 64:]
    atlas[:, 64:, 1] = 235.0 * pearl_g[:, 64:]
    atlas[:, 64:, 2] = 226.0 * pearl_g[:, 64:]
    acc_tex_idx = add_new_png_texture(
        gltf, bin_buf, "Momo_Accessory_Atlas", Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), mode="RGB")
    )

    def make_mtoon_acc_material(mat_name: str) -> int:
        mat = {
            "name": mat_name,
            "alphaMode": "OPAQUE",
            "doubleSided": True,
            "emissiveFactor": [0.04, 0.04, 0.045],
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "baseColorTexture": {"index": acc_tex_idx, "texCoord": 0},
                "metallicFactor": 0.35,
                "roughnessFactor": 0.45,
            },
            "extensions": {
                "KHR_materials_unlit": {},
                "VRMC_materials_mtoon": {
                    "specVersion": "1.0",
                    "shadeColorFactor": [0.78, 0.77, 0.80],
                    "shadeMultiplyTexture": {"index": acc_tex_idx},
                    "shadingToonyFactor": 0.35,
                    "shadingShiftFactor": -0.08,
                    "giEqualizationFactor": 0.9,
                    "parametricRimColorFactor": [0.18, 0.19, 0.21],
                    "parametricRimFresnelPowerFactor": 4.0,
                    "parametricRimLiftFactor": 0.05,
                    "rimLightingMixFactor": 0.8,
                    "outlineWidthMode": "worldCoordinates",
                    "outlineWidthFactor": 0.00042,
                    "outlineColorFactor": [0.24, 0.21, 0.20],
                    "outlineLightingMixFactor": 1.0,
                    "renderQueueOffsetNumber": 0,
                    "transparentWithZWrite": False,
                    "uvAnimationRotationSpeedFactor": 0,
                    "uvAnimationScrollXSpeedFactor": 0,
                    "uvAnimationScrollYSpeedFactor": 0,
                },
            },
        }
        gltf["materials"].append(mat)
        return len(gltf["materials"]) - 1

    # --- A. 3D Hairpin on Hair Mesh (Mesh[2]) ---
    hair_mesh = gltf["meshes"][2]
    h_prim = hair_mesh["primitives"][0]
    h_pos = read_accessor(gltf, bin_buf, h_prim["attributes"]["POSITION"])
    h_nrm = read_accessor(gltf, bin_buf, h_prim["attributes"]["NORMAL"])
    h_jnt = read_accessor(gltf, bin_buf, h_prim["attributes"]["JOINTS_0"])
    h_wgt = read_accessor(gltf, bin_buf, h_prim["attributes"]["WEIGHTS_0"])
    j_comp_type = gltf["accessors"][h_prim["attributes"]["JOINTS_0"]]["componentType"]

    def project_onto_hair(target_xy: tuple[float, float], lift_m: float = 0.0012) -> tuple[np.ndarray, np.ndarray]:
        tx, ty = target_xy
        cand = np.flatnonzero((h_pos[:, 0] < -0.045) & (h_pos[:, 1] > 1.445) & (h_pos[:, 1] < 1.500) & (h_pos[:, 2] > 0.030))
        d2 = (h_pos[cand, 0] - tx) ** 2 + (h_pos[cand, 1] - ty) ** 2
        # Pick outer surface candidates (larger Z and more negative X)
        top_k = cand[np.argsort(d2)[:6]]
        outer = top_k[int(np.argmax(-h_pos[top_k, 0] * 0.6 + h_pos[top_k, 2] * 0.8))]
        n_dir = h_nrm[outer].copy()
        if float(np.dot(n_dir, np.array([-0.6, 0.0, 0.8]))) < 0:
            n_dir = -n_dir
        n_dir /= max(float(np.linalg.norm(n_dir)), 1e-6)
        surf = np.array([tx, ty, float(h_pos[outer, 2])], dtype=np.float32) + n_dir * lift_m
        return surf, n_dir

    # Right temple side-swept hair clip: inner tip near (-0.060, 1.473) sweeping gently up-outward to (-0.081, 1.479)
    p_in_top, n_in = project_onto_hair((-0.0655, 1.4785), lift_m=0.0012)
    p_out_top, n_out = project_onto_hair((-0.0835, 1.4842), lift_m=0.0013)
    p_in_bot, _ = project_onto_hair((-0.0666, 1.4747), lift_m=0.0012)
    p_out_bot, _ = project_onto_hair((-0.0840, 1.4802), lift_m=0.0013)
    pin_nrm = (n_in + n_out) * 0.5
    pin_nrm /= max(float(np.linalg.norm(pin_nrm)), 1e-6)

    parts_v, parts_n, parts_uv, parts_t = [], [], [], []

    def accum_part(pv, pn, puv, pt):
        base_idx = sum(len(x) for x in parts_v)
        parts_v.append(pv)
        parts_n.append(pn)
        parts_uv.append(puv)
        parts_t.append(pt + base_idx)

    # Twin slender champagne-silver bars + end clasp + two delicate pearls
    accum_part(*_build_rounded_bar_mesh(p_in_top, p_out_top, pin_nrm, 0.00095, 0.00065))
    accum_part(*_build_rounded_bar_mesh(p_in_bot, p_out_bot, pin_nrm, 0.00085, 0.00062))
    accum_part(*_build_rounded_bar_mesh(p_out_bot, p_out_top, pin_nrm, 0.00095, 0.00065, n_len=4))
    pearl1_c = p_in_top * 0.68 + p_out_top * 0.32 + (p_in_bot - p_in_top) * 0.5 + pin_nrm * 0.0009
    pearl2_c = p_in_top * 0.84 + p_out_top * 0.16 + (p_in_bot - p_in_top) * 0.5 + pin_nrm * 0.0007
    accum_part(*_build_uv_ellipsoid(pearl1_c, pin_nrm, 0.00185, 0.00145))
    accum_part(*_build_uv_ellipsoid(pearl2_c, pin_nrm, 0.00130, 0.00105))

    hp_v = np.vstack(parts_v)
    hp_n = np.vstack(parts_n)
    hp_uv = np.vstack(parts_uv)
    hp_t = np.vstack(parts_t).ravel()
    hp_j, hp_w = _transfer_nearest_skin_weights(hp_v, h_pos, h_jnt, h_wgt)

    hp_mat_idx = make_mtoon_acc_material("HairPin_00_ACC")
    hair_mesh["primitives"].append(
        {
            "attributes": {
                "POSITION": append_accessor(gltf, bin_buf, hp_v, 5126, "VEC3", include_minmax=True),
                "NORMAL": append_accessor(gltf, bin_buf, hp_n, 5126, "VEC3"),
                "TEXCOORD_0": append_accessor(gltf, bin_buf, hp_uv, 5126, "VEC2"),
                "JOINTS_0": append_accessor(gltf, bin_buf, hp_j, j_comp_type, "VEC4"),
                "WEIGHTS_0": append_accessor(gltf, bin_buf, hp_w, 5126, "VEC4"),
            },
            "indices": append_accessor(gltf, bin_buf, hp_t, 5123, "SCALAR", include_minmax=True),
            "material": hp_mat_idx,
            "mode": 4,
        }
    )

    # --- B. Two Tiny 3D Mother-of-Pearl Henley Collar Placket Buttons on Body Mesh (Mesh[0]) ---
    body_mesh = gltf["meshes"][0]
    t_prim = body_mesh["primitives"][3]
    t_pos = read_accessor(gltf, bin_buf, t_prim["attributes"]["POSITION"])
    t_nrm = read_accessor(gltf, bin_buf, t_prim["attributes"]["NORMAL"])
    t_jnt = read_accessor(gltf, bin_buf, t_prim["attributes"]["JOINTS_0"])
    t_wgt = read_accessor(gltf, bin_buf, t_prim["attributes"]["WEIGHTS_0"])
    tj_comp_type = gltf["accessors"][t_prim["attributes"]["JOINTS_0"]]["componentType"]

    b_parts_v, b_parts_n, b_parts_uv, b_parts_t = [], [], [], []
    front_t = np.flatnonzero(t_pos[:, 2] > 0.02)
    for by in (1.278, 1.251):
        d2 = (t_pos[front_t, 0] - 0.0) ** 2 + (t_pos[front_t, 1] - by) ** 2
        near = front_t[np.argsort(d2)[:4]]
        w_b = 1.0 / (d2[np.argsort(d2)[:4]] + 1e-7)
        c_surf = (t_pos[near] * w_b[:, None]).sum(axis=0) / w_b.sum()
        n_surf = (t_nrm[near] * w_b[:, None]).sum(axis=0) / w_b.sum()
        n_surf[0] = 0.0
        n_surf /= max(float(np.linalg.norm(n_surf)), 1e-6)
        btn_c = c_surf.astype(np.float32) + n_surf.astype(np.float32) * 0.0011
        bv, bn, buv, bt = _build_uv_ellipsoid(btn_c, n_surf.astype(np.float32), 0.0024, 0.00095)
        off_b = sum(len(x) for x in b_parts_v)
        b_parts_v.append(bv)
        b_parts_n.append(bn)
        b_parts_uv.append(buv)
        b_parts_t.append(bt + off_b)

    bt_v = np.vstack(b_parts_v)
    bt_n = np.vstack(b_parts_n)
    bt_uv = np.vstack(b_parts_uv)
    bt_t = np.vstack(b_parts_t).ravel()
    bt_j, bt_w = _transfer_nearest_skin_weights(bt_v, t_pos, t_jnt, t_wgt)

    # Prefix `Tops_` ensures scene.js wardrobe clipping applies identically to shirt buttons!
    bt_mat_idx = make_mtoon_acc_material("Tops_02_BUTTONS")
    body_mesh["primitives"].append(
        {
            "attributes": {
                "POSITION": append_accessor(gltf, bin_buf, bt_v, 5126, "VEC3", include_minmax=True),
                "NORMAL": append_accessor(gltf, bin_buf, bt_n, 5126, "VEC3"),
                "TEXCOORD_0": append_accessor(gltf, bin_buf, bt_uv, 5126, "VEC2"),
                "JOINTS_0": append_accessor(gltf, bin_buf, bt_j, tj_comp_type, "VEC4"),
                "WEIGHTS_0": append_accessor(gltf, bin_buf, bt_w, 5126, "VEC4"),
            },
            "indices": append_accessor(gltf, bin_buf, bt_t, 5123, "SCALAR", include_minmax=True),
            "material": bt_mat_idx,
            "mode": 4,
        }
    )

    return {"hairpinVerts": int(len(hp_v)), "buttonVerts": int(len(bt_v))}


# ---------------------------------------------------------------------------
# 3. Eye, Face, Hair & Normal-Mapped Weighted Clothing Textures
# ---------------------------------------------------------------------------

def build_iris_texture(size: tuple[int, int] = (1024, 512)) -> Image.Image:
    W, H = size[0] * 2, size[1] * 2
    arr = np.zeros((H, W, 3), dtype=np.float32)
    bg = np.array([18.0, 11.0, 9.0], dtype=np.float32)
    arr[:, :] = bg

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H

    rng = np.random.default_rng(20261211)
    n_angles = 720
    f1 = rng.normal(0.0, 1.0, n_angles)
    f2 = rng.normal(0.0, 1.0, n_angles)
    k1 = np.exp(-np.linspace(-2.2, 2.2, 13) ** 2)
    k1 /= k1.sum()
    k2 = np.exp(-np.linspace(-2.2, 2.2, 31) ** 2)
    k2 /= k2.sum()
    fine_fibers = np.convolve(np.tile(f1, 3), k1, mode="same")[n_angles : 2 * n_angles]
    fine_fibers /= max(1e-6, fine_fibers.std())
    broad_crypts = np.convolve(np.tile(f2, 3), k2, mode="same")[n_angles : 2 * n_angles]
    broad_crypts /= max(1e-6, broad_crypts.std())

    vc = 0.5095
    ru = 0.1115
    rv = 0.2485

    for uc in (0.7482, 0.2518):
        du = (uu - uc) / ru
        dv = (vv - vc) / rv
        r = np.hypot(du, dv)
        mask = r <= 1.02
        if not np.any(mask):
            continue

        rm = r[mask]
        dvm = dv[mask]
        dum = du[mask]
        theta = np.arctan2(dvm, dum)
        aidx = np.clip(((theta + np.pi) / (2.0 * np.pi) * n_angles).astype(np.int32), 0, n_angles - 1)
        fib = fine_fibers[aidx]
        crp = broad_crypts[aidx]

        c_pupil = np.array([17.0, 10.0, 9.0])
        c_amber = np.array([174.0, 116.0, 74.0])
        c_warm = np.array([120.0, 73.0, 48.0])
        c_deep_top = np.array([48.0, 28.0, 20.0])
        c_limbal = np.array([26.0, 15.0, 12.0])

        lower_light = np.clip((dvm + 0.18) / 0.92, 0.0, 1.0) ** 1.35
        w_collarette = np.exp(-((rm - (0.43 + 0.012 * crp)) / 0.115) ** 2) * (0.35 + 0.65 * lower_light)
        stroma = c_deep_top[None, :] * (1.0 - lower_light[:, None]) + c_warm[None, :] * lower_light[:, None]
        stroma = stroma * (1.0 - 0.52 * w_collarette[:, None]) + c_amber[None, :] * (0.62 * w_collarette[:, None])

        fiber_band = np.sin(np.clip((rm - 0.30) / 0.54, 0.0, 1.0) * np.pi) * (0.28 + 0.72 * lower_light)
        stroma *= (1.0 + (0.062 * fib + 0.048 * crp) * fiber_band)[:, None]

        caustic = (
            np.exp(-((dvm - 0.50) / 0.24) ** 2)
            * np.exp(-((dum) / 0.56) ** 2)
            * np.clip(1.0 - np.abs(rm - 0.56) / 0.28, 0.0, 1.0)
        )
        stroma += caustic[:, None] * np.array([32.0, 19.0, 10.0])

        cornea_veil = (
            np.exp(-((dvm + 0.34) / 0.19) ** 2)
            * np.exp(-((dum - 0.18) / 0.42) ** 2)
            * (rm < 0.80)
        )
        stroma += cornea_veil[:, None] * np.array([18.0, 19.0, 23.0])

        r_pup = np.hypot(dum, (dvm + 0.015) * 0.96)
        w_pupil = 1.0 - np.clip((r_pup - 0.295) / 0.048, 0.0, 1.0)
        w_limbal = np.clip((rm - 0.79) / 0.14, 0.0, 1.0) ** 1.45
        w_stroma = np.clip(1.0 - w_pupil, 0.0, 1.0) * (1.0 - 0.88 * w_limbal)

        col = (
            w_pupil[:, None] * c_pupil[None, :]
            + w_stroma[:, None] * stroma
            + (np.clip(1.0 - w_pupil, 0.0, 1.0) * 0.88 * w_limbal)[:, None] * c_limbal[None, :]
        )
        edge_aa = 1.0 - np.clip((rm - 0.985) / 0.032, 0.0, 1.0)
        col = col * edge_aa[:, None] + bg[None, :] * (1.0 - edge_aa[:, None])
        arr[mask] = np.clip(col, 0.0, 255.0)

    im = Image.fromarray(arr.astype(np.uint8), mode="RGB").filter(ImageFilter.GaussianBlur(radius=0.65))
    return im.resize(size, Image.Resampling.LANCZOS)


def build_highlight_texture(size: tuple[int, int] = (512, 256)) -> Image.Image:
    W, H = size
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H
    rgba = np.zeros((H, W, 4), dtype=np.float32)

    r1 = np.hypot((uu - 0.25) / 0.185, (vv - 0.50) / 0.37)
    core1 = np.exp(-(r1 / 0.60) ** 2.6)
    halo1 = 0.26 * np.exp(-(r1 / 0.95) ** 2.0) * (r1 < 1.0)
    a1 = np.clip((core1 + halo1) * 246.0, 0.0, 250.0) * (uu < 0.5)

    r2 = np.hypot((uu - 0.75) / 0.185, (vv - 0.50) / 0.37)
    a2 = np.clip(np.exp(-(r2 / 0.68) ** 2.2) * 168.0, 0.0, 175.0) * (uu >= 0.5)

    rgba[:, :, 0] = 245.0
    rgba[:, :, 1] = 248.0
    rgba[:, :, 2] = 253.0
    rgba[:, :, 3] = a1 + a2
    return Image.fromarray(rgba.astype(np.uint8), mode="RGBA")


def refine_sclera_texture(orig: Image.Image) -> Image.Image:
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H

    base_tint = np.array([0.922, 0.912, 0.918], dtype=np.float32)
    arr = arr * base_tint[None, None, :]

    for uc in (0.25, 0.75):
        du = (uu - uc) / 0.23
        top_ao = np.clip((0.38 - vv) / 0.25, 0.0, 1.0) ** 1.35 * (np.abs(du) < 1.1)
        bot_ao = np.clip((vv - 0.72) / 0.22, 0.0, 1.0) ** 1.5 * (np.abs(du) < 1.1)
        corner_ao = np.clip((np.abs(du) - 0.60) / 0.42, 0.0, 1.0) ** 1.4 * (np.abs(du) < 1.15)
        arr *= (1.0 - 0.22 * top_ao - 0.08 * bot_ao)[:, :, None]
        arr[:, :, 0] *= 1.0 - 0.045 * corner_ao
        arr[:, :, 1] *= 1.0 - 0.085 * corner_ao
        arr[:, :, 2] *= 1.0 - 0.095 * corner_ao

    return Image.fromarray(np.clip(arr, 0.0, 255.0).astype(np.uint8), mode="RGB")


def refine_eyeline_texture(orig: Image.Image) -> Image.Image:
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, _ = np.mgrid[0:H, 0:W].astype(np.float32)
    vv = (yy + 0.5) / H

    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    crease_mask = (vv < 0.27) & (lum > 110.0)
    arr[crease_mask, 0] = 176.0
    arr[crease_mask, 1] = 137.0
    arr[crease_mask, 2] = 125.0

    lash_mask = vv >= 0.27
    arr[lash_mask, 0] = np.clip(arr[lash_mask, 0] * 0.78 + 6.0, 18.0, 115.0)
    arr[lash_mask, 1] = np.clip(arr[lash_mask, 1] * 0.74 + 4.0, 12.0, 88.0)
    arr[lash_mask, 2] = np.clip(arr[lash_mask, 2] * 0.76 + 5.0, 12.0, 82.0)

    out = Image.fromarray(np.clip(arr, 0.0, 255.0).astype(np.uint8), mode="RGB")
    return out.filter(ImageFilter.GaussianBlur(radius=0.45))


def refine_brow_texture(orig: Image.Image) -> Image.Image:
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W

    inner_dist = np.minimum(np.abs(uu - 0.44), np.abs(uu - 0.56))
    inner_soft = 1.0 - 0.22 * np.exp(-((inner_dist / 0.08) ** 2))
    strokes = 1.0 + 0.09 * np.sin((xx * 0.65 + yy * 0.35) * 0.9) * np.cos(xx * 0.23)

    base = np.zeros_like(arr)
    base[:, :, 0] = 84.0
    base[:, :, 1] = 58.0
    base[:, :, 2] = 48.0
    blended = (0.45 * arr + 0.55 * base) * strokes[:, :, None] / inner_soft[:, :, None]
    return Image.fromarray(np.clip(blended, 22.0, 165.0).astype(np.uint8), mode="RGB")


def refine_face_skin_texture(orig: Image.Image) -> Image.Image:
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H

    au = np.abs(uu - 0.50)
    m_blend = np.exp(-((au / 0.070) ** 3.0)) * np.exp(-((np.abs(vv - 0.7568) / 0.012) ** 2.4))
    skin_ref = np.median(arr[(au < 0.06) & (vv > 0.715) & (vv < 0.736)], axis=0)
    arr = arr * (1.0 - 0.58 * m_blend[:, :, None]) + skin_ref[None, None, :] * (0.58 * m_blend[:, :, None])

    lip_w = np.exp(-((au / 0.052) ** 2.1))
    cupid_dip = 1.0 - 0.25 * np.exp(-((au / 0.010) ** 2))
    upper_lip = lip_w * cupid_dip * np.exp(-(((vv - 0.7505) / 0.0078) ** 2))
    lower_lip = lip_w * np.exp(-(((vv - 0.7642) / 0.0096) ** 2))
    seam_line = np.exp(-((au / 0.055) ** 2.4)) * np.exp(-(((vv - 0.7568) / 0.0020) ** 2))

    arr[:, :, 0] -= 3.5 * upper_lip + 2.5 * lower_lip + 16.0 * seam_line
    arr[:, :, 1] -= 13.0 * upper_lip + 11.0 * lower_lip + 27.0 * seam_line
    arr[:, :, 2] -= 12.0 * upper_lip + 10.0 * lower_lip + 25.0 * seam_line

    lip_sheen = np.exp(-((au / 0.018) ** 2)) * np.exp(-(((vv - 0.7645) / 0.0038) ** 2))
    arr += lip_sheen[:, :, None] * np.array([4.8, 3.6, 3.6])

    bridge_hi = np.exp(-((au / 0.009) ** 2)) * np.exp(-(((vv - 0.618) / 0.036) ** 2))
    bridge_side = (
        (np.exp(-(((uu - 0.483) / 0.011) ** 2)) + np.exp(-(((uu - 0.517) / 0.011) ** 2)))
        * np.exp(-(((vv - 0.616) / 0.034) ** 2))
    )
    arr += bridge_hi[:, :, None] * np.array([2.4, 2.2, 2.1])
    arr -= bridge_side[:, :, None] * np.array([1.6, 2.6, 2.8])

    for e_u, out_dir in ((0.3408, -1.0), (0.6592, +1.0)):
        lower_lid_sh = (
            np.exp(-(((uu - (e_u + out_dir * 0.014)) / 0.048) ** 2))
            * np.exp(-(((vv - 0.5785) / 0.0075) ** 2))
        )
        outer_corner_sh = (
            np.exp(-(((uu - (e_u + out_dir * 0.050)) / 0.014) ** 2))
            * np.exp(-(((vv - 0.556) / 0.010) ** 2))
        )
        arr -= lower_lid_sh[:, :, None] * np.array([4.5, 7.8, 8.0])
        arr -= outer_corner_sh[:, :, None] * np.array([5.5, 8.8, 9.0])

    return Image.fromarray(np.clip(arr, 0.0, 255.0).astype(np.uint8), mode="RGB")


def load_cc0_shino_hair_luminance() -> Image.Image | None:
    manifest_path = ROOT / "assets" / "momo" / "manifest.json"
    if not manifest_path.exists():
        return None
    sys.path.insert(0, str(ROOT / "tools"))
    import assemble_momo_assets as ama

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    shino_entry = next((m for m in manifest["models"] if m["id"] == "sendagaya-shino"), None)
    if not shino_entry:
        return None
    raw = ama.assemble(shino_entry, manifest_path.parent)
    gltf, bin_buf = parse_glb(raw)
    for idx, im_def in enumerate(gltf.get("images", [])):
        if "Hair_00_01" in (im_def.get("name") or ""):
            return get_image_pil(gltf, bin_buf, idx).convert("L")
    return None


def refine_hair_texture(orig: Image.Image, donor_gray: Image.Image | None) -> Image.Image:
    im = orig.convert("RGB")
    W, H = im.size
    arr = np.asarray(im, dtype=np.float32)

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = xx / max(1, W)
    vv = yy / max(1, H)
    u_wave = uu + 0.0035 * np.sin(vv * 3.8 * np.pi + uu * 6.0)
    strand_synth = (
        0.036 * np.sin(u_wave * 86.0 * np.pi)
        + 0.022 * np.sin(u_wave * 198.0 * np.pi + 0.9)
    )

    if donor_gray is not None:
        dg = np.asarray(donor_gray.resize((W, H), Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
        dg_hp = dg - float(dg.mean())
        strand_synth = strand_synth + 0.145 * dg_hp

    root_tip = 1.0 - 0.12 * np.exp(-((vv / 0.16) ** 2)) - 0.08 * np.exp(-(((1.0 - vv) / 0.18) ** 2))
    sheen_band = 0.052 * np.exp(-(((vv - 0.34) / 0.11) ** 2))

    mul = np.clip(root_tip + strand_synth + sheen_band, 0.74, 1.22)
    out = arr * mul[:, :, None]
    out[:, :, 0] *= 0.97
    out[:, :, 1] *= 0.96
    out[:, :, 2] *= 0.99
    return Image.fromarray(np.clip(out, 0.0, 255.0).astype(np.uint8), mode="RGB")


def heightfield_to_normal_map(height: np.ndarray, strength: float = 1.0) -> Image.Image:
    """Converts a 2D float heightfield H(y, x) into a glTF tangent-space RGB normal map."""
    dy, dx = np.gradient(height.astype(np.float32))
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(nx)
    inv_len = 1.0 / np.maximum(1e-6, np.sqrt(nx * nx + ny * ny + nz * nz))
    rgb = np.empty((height.shape[0], height.shape[1], 3), dtype=np.uint8)
    rgb[:, :, 0] = np.clip((nx * inv_len * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    rgb[:, :, 1] = np.clip((ny * inv_len * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    rgb[:, :, 2] = np.clip((nz * inv_len * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def build_weighted_clothing_top_maps(orig: Image.Image) -> tuple[Image.Image, Image.Image, Image.Image]:
    """
    Crafts `Tops_01` baseColor, custom darker crease `shadeMultiply`, and tangent-space `normalTexture`:
    - Heavy combed-cotton / fine waffle-jersey knit weave & physical drape fold relief
      (underarm tension lines, collar collarbone hollows, bust-to-hem gravity catenary folds, sleeve folds)
    - Contrast dusty-slate / mocha-charcoal twin knit tipping stripes along ribbed crew collar & sleeve cuffs
    - Neat narrow front Henley placket (u=0.50, v=0.126..0.176) with raised seam borders
    - Delicate inner-left-chest tailored patch pocket (u=0.580, v=0.194) + minimalist embroidered
      crescent moon & olive-leaf sprig motif (clear between front hair locks in livestream view!)
    """
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H

    # 1. Warm heavy oat-cream combed cotton base (#F1EAE0)
    arr[:, :, 0] *= 0.962
    arr[:, :, 1] *= 0.938
    arr[:, :, 2] *= 0.900

    # Detect existing VRoid collar/cuff ribbing shading from original texture luminance
    orig_lum = orig.convert("L")
    lum_np = np.asarray(orig_lum, dtype=np.float32)
    med_lum = float(np.median(lum_np))
    orig_relief = (lum_np - med_lum) / 255.0

    # 2. Construct physical cloth heightfield H(y, x)
    # Fine heavy-cotton interlock knit micro-rib (vertical wale + horizontal course)
    knit_micro = (
        0.10 * np.sin(xx * 2.15) * (0.7 + 0.3 * np.cos(yy * 2.35))
        + 0.05 * np.cos(yy * 3.10)
    )

    fold_h = np.zeros((H, W), dtype=np.float32)

    # Sculpt isolated, organic, non-periodic heavy-cotton drape ridges & soft form AO (ZERO zebra stripes!)
    form_ao = np.zeros((H, W), dtype=np.float32)
    for v_off, amp_k in ((0.0, 1.0), (0.50, 0.75)):
        vl = vv - v_off
        in_bodice = (uu > 0.22) & (uu < 0.78) & (vl > 0.10) & (vl < 0.415)
        in_sleeves = ((uu <= 0.24) | (uu >= 0.76)) & (vl > 0.09) & (vl < 0.25)

        # a) Two discrete soft diagonal tension creases tucked strictly near each armpit hollow
        for s_u, s_dir in ((0.258, +1.0), (0.742, -1.0)):
            dx_u = (uu - s_u) * s_dir
            dy_v = vl - 0.205
            # Armpit ambient shadow (gives natural torso-to-sleeve separation & weight)
            armpit_ao = np.exp(-((dx_u / 0.048) ** 2)) * np.exp(-(((dy_v - 0.012) / 0.045) ** 2))
            form_ao -= amp_k * 0.052 * armpit_ao * in_bodice
            # Two isolated subtle Gaussian tension ridges radiating short distance from armpit
            for ang_k, c_off, wid, h_amp in ((0.48, 0.004, 0.0085, 0.85), (0.68, -0.014, 0.0095, 0.62)):
                ridge_d = dy_v - (c_off - ang_k * dx_u)
                ridge = np.exp(-((ridge_d / wid) ** 2)) * np.exp(-(((dx_u - 0.032) / 0.046) ** 2)) * (dx_u > -0.01)
                fold_h += amp_k * h_amp * ridge * in_bodice

        # b) Soft under-bust / mid-torso gravity drape & 3 broad asymmetric vertical hang folds near lower waist
        under_bust_ao = (
            np.exp(-(((vl - 0.235) / 0.045) ** 2))
            * np.exp(-(((uu - 0.50) / 0.19) ** 2))
            * (v_off == 0.0)
        )
        form_ao -= 0.032 * under_bust_ao * in_bodice

        for f_u, f_w, f_v0, f_amp in (
            (0.395, 0.022, 0.255, 0.90),
            (0.478, 0.026, 0.285, 0.72),
            (0.612, 0.024, 0.250, 0.85),
        ):
            v_span = np.clip((vl - f_v0) / (0.395 - f_v0), 0.0, 1.0)
            u_curve = f_u + 0.006 * np.sin(v_span * np.pi) * (1.0 if f_u > 0.5 else -1.0)
            crease = np.exp(-(((uu - u_curve) / f_w) ** 2)) * np.sin(v_span * np.pi)
            fold_h += amp_k * f_amp * crease * ((vl > f_v0) & (vl < 0.398)) * in_bodice

        # c) Collar under-rib subtle shadow & shoulder-top slight highlight
        collar_ao = np.exp(-(((uu - 0.50) / 0.118) ** 2)) * np.exp(-(((vl - 0.130) / 0.012) ** 2))
        form_ao -= amp_k * 0.038 * collar_ao

        # d) Two soft natural crease folds near the lower inner sleeve (gives sleeve real cloth weight!)
        for sl_c, sl_dir in ((0.145, +1.0), (0.855, -1.0)):
            for v_c, w_v, h_s in ((0.188, 0.010, 0.85), (0.208, 0.012, 0.65)):
                sl_line = (vl - v_c) - 0.22 * (uu - sl_c) * sl_dir
                sl_ridge = np.exp(-((sl_line / w_v) ** 2)) * np.exp(-(((uu - sl_c) / 0.058) ** 2))
                fold_h += amp_k * h_s * sl_ridge * in_sleeves
            # Soft inner-cuff & under-sleeve weight shadow
            cuff_ao = np.exp(-(((vl - 0.212) / 0.024) ** 2)) * np.exp(-(((uu - sl_c) / 0.075) ** 2))
            form_ao -= amp_k * 0.042 * cuff_ao * in_sleeves

    # Subtle directional sheen + soft form AO + fine yarn weave in albedo (clean cream cotton, zero stripes!)
    fold_dy, fold_dx = np.gradient(fold_h)
    fold_light = np.clip(-fold_dy * 5.2 - fold_dx * 2.0, -0.048, 0.036)
    weave_albedo = 0.011 * knit_micro
    shade_mod = 1.0 + fold_light + form_ao + weave_albedo + 0.80 * orig_relief
    arr *= shade_mod[:, :, None]

    # 3. Drawn High-Resolution Garment Trims, Placket, Pocket & Embroidery Overlay (on 1024x2048 canvas)
    overlay = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
    dr = ImageDraw.Draw(overlay, "RGBA")
    emb_h = np.zeros((H, W), dtype=np.float32)

    # a) Contrast Dusty-Slate / Mocha-Charcoal Twin Tipping Stripes on Front Crew Collar
    # Measured front collar center is (u=0.50, v=0.1228); collar arc spans u in [0.395..0.605]
    # Trace the collar rib curve cleanly using original collar seam band + geometric ellipse!
    collar_cx, collar_cy = 0.50 * W, 0.068 * H
    collar_rx, collar_ry = 0.106 * W, 0.056 * H
    for r_off, col_rgba, h_boost in [
        (0.0, (92, 86, 88, 175), 0.8),
        (5.5, (112, 104, 104, 145), 0.7),
    ]:
        bbox = [
            collar_cx - collar_rx - r_off,
            collar_cy - collar_ry - r_off,
            collar_cx + collar_rx + r_off,
            collar_cy + collar_ry + r_off,
        ]
        dr.arc(bbox, start=18, end=162, fill=col_rgba, width=2)

    # Back collar twin tipping arc (around u=0.50, v=0.596)
    b_cx, b_cy, b_rx, b_ry = 0.50 * W, 0.568 * H, 0.098 * W, 0.030 * H
    for r_off, col_rgba in [(0.0, (96, 90, 92, 155)), (5.0, (114, 106, 106, 125))]:
        dr.arc([b_cx - b_rx - r_off, b_cy - b_ry - r_off, b_cx + b_rx + r_off, b_cy + b_ry + r_off], start=15, end=165, fill=col_rgba, width=2)

    # b) Sleeve Cuff Twin Contrast Tipping Stripes & Ribbed Cuff Seam (both front & back sleeve islands!)
    # Left/right cuff slanted edges run along the grey inner-cuff border in Tops_01.png:
    # Front left-side island: (46, 266) -> (112, 434); Front right-side island: (978, 266) -> (912, 434)
    # Back left-side island:  (46, 1290) -> (112, 1458); Back right-side island: (978, 1290) -> (912, 1458)
    cuff_segments = [
        ((57, 268), (121, 432), (+1, 0)),
        ((967, 268), (903, 432), (-1, 0)),
        ((57, 1292), (121, 1456), (+1, 0)),
        ((967, 1292), (903, 1456), (-1, 0)),
    ]
    for (x1, y1), (x2, y2), (in_dx, _) in cuff_segments:
        for shift, col_rgba in [(6, (88, 83, 86, 185)), (13, (108, 101, 103, 150)), (22, (185, 176, 166, 130))]:
            dr.line([(x1 + in_dx * shift, y1), (x2 + in_dx * shift, y2)], fill=col_rgba, width=2)

    # Bottom hem subtle twin stitch & fine slate hairline (front y~798, back y~1822)
    for hy in (796, 1820):
        dr.line([(236, hy), (788, hy)], fill=(104, 98, 100, 140), width=2)
        dr.line([(236, hy - 6), (788, hy - 6)], fill=(182, 173, 164, 120), width=2)

    # c) Neat Tailored Front Henley Half-Placket below Collar (x=512, y=254..358)
    px0, px1, py0, py1 = 502, 522, 255, 358
    dr.rectangle([px0 - 2, py0, px1 + 2, py1 + 2], fill=(214, 205, 194, 125))
    dr.rectangle([px0, py0, px1, py1], fill=(244, 238, 229, 235), outline=(176, 166, 156, 195), width=1)
    # Cross-box X-stitch at bottom of Henley placket
    dr.rectangle([px0 + 2, py1 - 12, px1 - 2, py1 - 2], outline=(168, 158, 148, 170), width=1)
    dr.line([(px0 + 2, py1 - 12), (px1 - 2, py1 - 2)], fill=(168, 158, 148, 150), width=1)
    dr.line([(px1 - 2, py1 - 12), (px0 + 2, py1 - 2)], fill=(168, 158, 148, 150), width=1)
    emb_h[py0:py1, px0:px1] += 0.85

    # d) Tailored Inner-Left-Chest Patch Pocket + Minimalist Embroidered Crescent & Olive Sprig
    # Positioned at u=0.568 (px=582), v=0.186 (py=381) -> sits cleanly inside her left front hair lock!
    pk_cx, pk_cy = 576, 386
    pk_w, pk_h = 54, 60
    xL, xR = pk_cx - pk_w // 2, pk_cx + pk_w // 2
    yT, yB = pk_cy - pk_h // 2, pk_cy + pk_h // 2
    pk_poly = [
        (xL, yT),
        (xR, yT),
        (xR, yB - 10),
        (pk_cx, yB),
        (xL, yB - 10),
    ]
    # Soft drop shadow under pocket edges
    sh_poly = [(x + 2, y + 3) for (x, y) in pk_poly]
    dr.polygon(sh_poly, fill=(188, 178, 168, 135))
    dr.polygon(pk_poly, fill=(241, 234, 224, 245), outline=(168, 158, 148, 210))
    # Pocket top welt hem & subtle slate piping hairline
    dr.line([(xL + 2, yT + 9), (xR - 2, yT + 9)], fill=(110, 104, 108, 155), width=2)
    dr.line([(xL + 3, yT + 13), (xR - 3, yT + 13)], fill=(182, 172, 162, 150), width=1)
    # Tiny dark-charcoal woven side label tab on outer pocket edge
    dr.rectangle([xR, yT + 16, xR + 5, yT + 27], fill=(64, 66, 72, 225))
    emb_h[yT:yB, xL:xR] += 0.70

    # Minimalist fine-thread embroidery on pocket center: muted slate-indigo crescent moon + warm-gold star & sprig
    em_cx, em_cy = pk_cx, pk_cy + 5
    dr.arc([em_cx - 11, em_cy - 11, em_cx + 11, em_cy + 11], start=42, end=305, fill=(74, 86, 106, 230), width=3)
    # Small 4-point star glint inside crescent
    dr.line([(em_cx + 5, em_cy - 7), (em_cx + 5, em_cy + 1)], fill=(166, 134, 86, 225), width=2)
    dr.line([(em_cx + 1, em_cy - 3), (em_cx + 9, em_cy - 3)], fill=(166, 134, 86, 225), width=2)
    # Delicate diagonal botanical stem & two tiny leaves
    dr.line([(em_cx - 12, em_cy + 11), (em_cx + 10, em_cy - 9)], fill=(96, 108, 98, 200), width=1)
    dr.ellipse([em_cx - 9, em_cy + 2, em_cx - 3, em_cy + 6], fill=(96, 108, 98, 205))
    dr.ellipse([em_cx - 2, em_cy - 4, em_cx + 4, em_cy], fill=(96, 108, 98, 205))
    emb_h[em_cy - 13 : em_cy + 14, em_cx - 14 : em_cx + 14] += 1.15

    final_base = overlay.convert("RGB")
    base_np = np.asarray(final_base, dtype=np.float32)

    # Custom shadeMultiplyTexture: slightly deeper warm-taupe in fold valleys so MToon shadows feel weighted & soft
    valley = np.clip(-fold_h * 0.055, -0.04, 0.09)
    shade_np = np.clip(base_np * (0.94 - valley[:, :, None]) * np.array([0.99, 0.97, 0.96]), 0, 255).astype(np.uint8)
    shade_im = Image.fromarray(shade_np, mode="RGB")

    # Tangent-space normal map combining micro-knit weave, original rib grooves, macro folds, and embroidery relief!
    total_h = knit_micro * 0.42 + fold_h * 1.15 + orig_relief * 4.5 + emb_h
    nml_im = heightfield_to_normal_map(total_h, strength=1.55)
    return final_base, shade_im, nml_im


def build_weighted_bottoms_maps(orig: Image.Image) -> tuple[Image.Image, Image.Image]:
    """Refines `Bottoms_01` (`炭灰短裤`) with heavy brushed-twill weave, cuff/pocket seams & normal map."""
    im = orig.convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uu = (xx + 0.5) / W
    vv = (yy + 0.5) / H

    twill_h = 0.18 * np.sin((xx + yy) * 1.45) + 0.06 * np.cos((xx - yy) * 0.8)
    # Subtle thigh & seat cloth creases
    crease_h = 0.75 * np.sin(uu * 48.0) * np.exp(-(((vv - 0.45) / 0.22) ** 2))
    lum = arr.mean(axis=2)
    orig_rel = (lum - float(np.median(lum))) / 255.0

    dy, _ = np.gradient(crease_h)
    out = arr * (1.0 + 0.015 * twill_h - dy * 5.0 + 0.45 * orig_rel)[:, :, None]
    nml = heightfield_to_normal_map(twill_h + crease_h + orig_rel * 4.0, strength=1.35)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGB"), nml


# ---------------------------------------------------------------------------
# 4. MToon Material Calibration (Normal Maps + Soft Weighted Cloth Roll-off)
# ---------------------------------------------------------------------------

def refine_materials(
    gltf: dict,
    tops_shade_tex_idx: int,
    tops_nml_tex_idx: int,
    bottoms_nml_tex_idx: int,
) -> None:
    for mat in gltf.get("materials", []):
        name = mat.get("name", "")
        mt = mat.get("extensions", {}).get("VRMC_materials_mtoon", {})

        if name in ("Face_00_SKIN", "Body_00_SKIN", "FaceMouth_00_FACE"):
            if mt:
                mt["shadeColorFactor"] = [0.872, 0.772, 0.758]
                mt["shadingToonyFactor"] = 0.50 if name == "Face_00_SKIN" else 0.70
                mt["shadingShiftFactor"] = -0.22 if name == "Face_00_SKIN" else -0.08
                if mt.get("outlineWidthMode") == "worldCoordinates":
                    mt["outlineWidthFactor"] = 0.00054 if name == "Face_00_SKIN" else 0.00068
                    mt["outlineColorFactor"] = [0.24, 0.17, 0.16]

        elif name == "Tops_01_CLOTH":
            # Attach tangent-space normal map + soft gradient roll-off so fabric folds have real weight!
            mat["normalTexture"] = {"index": tops_nml_tex_idx, "scale": 1.15, "texCoord": 0}
            if mt:
                mt["shadeMultiplyTexture"] = {"index": tops_shade_tex_idx}
                mt["shadeColorFactor"] = [0.815, 0.798, 0.800]
                mt["shadingToonyFactor"] = 0.24
                mt["shadingShiftFactor"] = -0.10
                mt["outlineWidthFactor"] = 0.00062
                mt["outlineColorFactor"] = [0.27, 0.25, 0.26]

        elif name == "Bottoms_01_CLOTH":
            mat["normalTexture"] = {"index": bottoms_nml_tex_idx, "scale": 1.0, "texCoord": 0}
            if mt:
                mt["shadeColorFactor"] = [0.735, 0.748, 0.785]
                mt["shadingToonyFactor"] = 0.35
                mt["shadingShiftFactor"] = -0.08

        elif name == "Shoes_01_CLOTH":
            if mt:
                mt["shadeColorFactor"] = [0.725, 0.742, 0.785]
                mt["shadingToonyFactor"] = 0.68

        elif name in ("Hair_00_HAIR", "HairBack_00_HAIR"):
            mat["emissiveFactor"] = [0.025, 0.014, 0.008]
            if mt:
                mt["shadeColorFactor"] = [0.76, 0.71, 0.70]
                mt["shadingToonyFactor"] = 0.72
                mt["outlineWidthFactor"] = 0.00060
                mt["outlineColorFactor"] = [0.19, 0.13, 0.11]

        elif name == "EyeHighlight_00_EYE":
            mat["alphaMode"] = "BLEND"
            mat.pop("alphaCutoff", None)
            mat["emissiveFactor"] = [0.76, 0.79, 0.84]
            if mt:
                mt["shadeColorFactor"] = [0.92, 0.94, 0.98]


def build_momo_vrm(src_path: Path = DEFAULT_SRC, out_path: Path = DEFAULT_OUT) -> dict:
    raw = src_path.read_bytes()
    gltf, bin_buf = parse_glb(raw)

    # 1. Sculpt eyes, softly rounded oval chin, calm brows & custom morphs
    sculpt_stats = sculpt_face_and_morphs(gltf, bin_buf)

    # Trim & stabilize front bangs so they skim lightly above the eyes instead of drooping over her left eye
    bang_stats = sculpt_and_stabilize_front_bangs(gltf, bin_buf)
    sculpt_stats.update(bang_stats)

    # 2. Tailor cannon-barrel sleeves & sculpt 3D cloth drape + add 3D hairpin & placket buttons
    cloth_stats = sculpt_sleeves_and_bodice_drape(gltf, bin_buf)
    acc_stats = add_3d_hairpin_and_collar_buttons(gltf, bin_buf)

    # 3. Upgrade textures & add tangent-space cloth normal maps
    name_to_img = {im.get("name"): idx for idx, im in enumerate(gltf.get("images", []))}
    donor_hair_gray = load_cc0_shino_hair_luminance()

    replace_image_png(gltf, bin_buf, name_to_img["EyeIris_00"], build_iris_texture((1024, 512)))
    replace_image_png(gltf, bin_buf, name_to_img["EyeHighlight_00"], build_highlight_texture((512, 256)))
    replace_image_png(
        gltf, bin_buf, name_to_img["EyeWhite_00"], refine_sclera_texture(get_image_pil(gltf, bin_buf, name_to_img["EyeWhite_00"]))
    )
    replace_image_png(
        gltf, bin_buf, name_to_img["FaceEyeline_00"], refine_eyeline_texture(get_image_pil(gltf, bin_buf, name_to_img["FaceEyeline_00"]))
    )
    replace_image_png(
        gltf, bin_buf, name_to_img["FaceBrow_00"], refine_brow_texture(get_image_pil(gltf, bin_buf, name_to_img["FaceBrow_00"]))
    )
    replace_image_png(
        gltf, bin_buf, name_to_img["Face_00"], refine_face_skin_texture(get_image_pil(gltf, bin_buf, name_to_img["Face_00"]))
    )
    replace_image_png(
        gltf, bin_buf, name_to_img["Hair_00"], refine_hair_texture(get_image_pil(gltf, bin_buf, name_to_img["Hair_00"]), donor_hair_gray)
    )
    replace_image_png(
        gltf, bin_buf, name_to_img["HairBack_00"], refine_hair_texture(get_image_pil(gltf, bin_buf, name_to_img["HairBack_00"]), donor_hair_gray)
    )
    spe_im = get_image_pil(gltf, bin_buf, name_to_img["Hair_00_spe"]).convert("RGB")
    spe_arr = (np.asarray(spe_im, dtype=np.float32) * np.array([0.44, 0.46, 0.50])).clip(0, 255).astype(np.uint8)
    replace_image_png(gltf, bin_buf, name_to_img["Hair_00_spe"], Image.fromarray(spe_arr, mode="RGB"))

    tops_base, tops_shade, tops_nml = build_weighted_clothing_top_maps(
        get_image_pil(gltf, bin_buf, name_to_img["Tops_01"])
    )
    replace_image_png(gltf, bin_buf, name_to_img["Tops_01"], tops_base)
    tops_shade_tex_idx = add_new_png_texture(gltf, bin_buf, "Tops_01_shade", tops_shade)
    tops_nml_tex_idx = add_new_png_texture(gltf, bin_buf, "Tops_01_nml", tops_nml)

    bot_base, bot_nml = build_weighted_bottoms_maps(
        get_image_pil(gltf, bin_buf, name_to_img["Bottoms_01"])
    )
    replace_image_png(gltf, bin_buf, name_to_img["Bottoms_01"], bot_base)
    bottoms_nml_tex_idx = add_new_png_texture(gltf, bin_buf, "Bottoms_01_nml", bot_nml)

    # 4. Calibrate MToon materials
    refine_materials(gltf, tops_shade_tex_idx, tops_nml_tex_idx, bottoms_nml_tex_idx)

    out_bytes = compact_and_pack_glb(gltf, bin_buf)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(out_bytes)
    return {
        "source": str(src_path),
        "output": str(out_path),
        "bytes": len(out_bytes),
        "donorHairCC0Loaded": donor_hair_gray is not None,
        "maxDisplacementMm": sculpt_stats,
        "clothingTailor": cloth_stats,
        "accessories3D": acc_stats,
        "morphCount": len(gltf["meshes"][1]["extras"]["targetNames"]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SRC)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    summary = build_momo_vrm(args.source, args.output)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
