"""Read Poly Molly student-jp-f GLB and print the retargeted arm, hip, heel and shoulder keys for wraith-v2-walk.js."""

import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation


def bake(file):
    b = Path(file).read_bytes()
    length = struct.unpack_from("<I", b, 12)[0]
    gltf = json.loads(b[20:20 + length])
    buf = b[28 + length:]
    nodes = gltf["nodes"]

    def read(idx):
        a = gltf["accessors"][idx]
        view = gltf["bufferViews"][a["bufferView"]]
        assert a["componentType"] == 5126 and "byteStride" not in view
        offset = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        size = {"VEC3": 3, "VEC4": 4}[a["type"]]
        return np.frombuffer(buf, "<f", a["count"] * size, offset).reshape(-1, size)

    for clip in gltf["animations"]:
        run = clip["name"] == "run"
        if not run and clip["name"] != "walk":
            continue
        tracks = {}
        for c in clip["channels"]:
            sampler = clip["samplers"][c["sampler"]]
            tracks[c["target"]["node"], c["target"]["path"]] = read(sampler["output"])
        positions = {}

        def visit(idx, parent, origin):
            node = nodes[idx]
            rotation = parent * Rotation.from_quat(tracks.get((idx, "rotation"), node.get("rotation", [0, 0, 0, 1])))
            pos = origin + parent.apply(tracks.get((idx, "translation"), node.get("translation", [0, 0, 0])))
            positions[node["name"].removeprefix("mixamorig:")] = pos
            for child in node.get("children", []):
                visit(child, rotation, pos)

        visit(next(i for i, n in enumerate(nodes) if n["name"] == "mixamorig:Hips"), Rotation.identity(), 0)

        # Positive angles point forwards. Offset the forearm behind the upper arm.
        def angle(start, end, lag=0):
            vec = positions[end] - positions[start]
            pitch = np.arctan2(vec[:, 2], -vec[:, 1])[:-1]
            return np.interp(np.arange(16) / 16 + .25 - lag, np.arange(len(pitch)) / len(pitch), pitch, period=1)

        left = angle("LeftArm", "LeftForeArm") + (.065 if run else .015)
        upper = angle("RightArm", "RightForeArm") - (.43 if run else .26)
        fore = angle("RightForeArm", "RightHand", .068) - (.36 if run else -.12)
        # A restrained shoulder lead on the injured side. The elbow folds on the return.
        # Match footfall, keeping the girl's own delay from toe-off to heel recovery.
        # Sagittal arm angles and shoulder rotation are in radians. Lift is in metres.
        def cycle(samples):
            values = samples[:-1]
            return np.interp(np.arange(16) / 16 + .25, np.arange(len(values)) / len(values), values, period=1)

        def lift(bone):
            y = cycle(positions[bone][:, 1])
            return y - y.min()

        width = positions["LeftArm"] - positions["RightArm"]
        twist = cycle(np.arctan2(-width[:, 2], width[:, 0]))
        keys = np.column_stack((left, upper, fore, np.roll(upper, -1) - upper.mean(),
                                lift("Hips"), lift("LeftFoot"), twist))
        print("const " + clip["name"] + "Keys=[")
        for row in np.rint(keys * 1000).astype(int):
            print("  [" + ",".join(map(str, row)) + "],")
        print("];")


if __name__ == "__main__":
    bake(sys.argv[1])
