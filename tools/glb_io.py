#!/usr/bin/env python3
"""Minimal GLB (glTF binary) read/write helpers, used by tools/build_momo_wraith.py.

Split out of the removed tools/build_momo_vrm.py (see git history for the full Momo model builder)."""
from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np


ROOT = Path(__file__).resolve().parents[1]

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
