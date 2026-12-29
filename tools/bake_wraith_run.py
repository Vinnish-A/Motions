"""Bake ACCAD Female 1 C05 into a phase-indexed stride. See models/pursuer/SOURCES.md."""

from hashlib import sha256
from pathlib import Path
import json
import sys
from zipfile import ZipFile

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation


def read_bvh(path):
    assert sha256(path.read_bytes()).hexdigest() == "84543297a24fe9900449675837b5b7758c5208d0f56b699d10a3eb362a46530a"
    with ZipFile(path) as archive:
        lines = archive.read("Female1_C05_WalkToRun.bvh").decode().splitlines()
    start = lines.index("MOTION")
    data = np.loadtxt(lines[start + 3:])
    rotations = Rotation.from_euler("ZXY", data[:, 3:].reshape(-1, 3), degrees=True)
    local = rotations.as_matrix().reshape(len(data), -1, 3, 3)
    points, world, stack = {}, {}, []
    for line in lines[:start]:
        tokens = line.split()
        match tokens[0]:
            case "ROOT" | "JOINT" | "End":
                name = tokens[1]
            case "{":
                stack.append(name)
            case "}":
                stack.pop()
            case "OFFSET":
                offset = np.array(tokens[1:], dtype=float)
            case "CHANNELS":
                assert tokens[-3:] == ["Zrotation", "Xrotation", "Yrotation"]
                q = local[:, len(points)]
                if len(stack) == 1:
                    points[name], world[name] = data[:, :3], q
                else:
                    parent = stack[-2]
                    points[name] = points[parent] + world[parent] @ offset
                    world[name] = world[parent] @ q
    return points


def stride(points):
    # 左着地 127，右着地 140，下一次左着地 152。去掉走廊位移和绝对朝向。
    p = points["Hips"]
    dx, _, dz = p[152] - p[127]
    basis = Rotation.from_euler("y", -np.arctan2(dx, dz)).as_matrix()
    frames = np.r_[np.linspace(127, 140, 16, endpoint=False), np.linspace(140, 152, 16, endpoint=False)]
    def resample(x):
        return np.interp(frames, np.arange(len(p)), x)
    def joint(name):
        return np.array([resample(channel) for channel in ((points[name] - p) @ basis.T).T]) / 100
    def angles(name):
        x, y, z = joint("Left" + name) - joint("Right" + name)
        return np.arctan2(-z, x), np.arctan2(y, np.hypot(x, z))
    hip, roll = angles("UpLeg")
    shoulders, bank = angles("Arm")
    x, y, z = joint("Neck")
    elbow = joint("RightForeArm") - joint("RightArm")
    wrist = joint("RightHand") - joint("RightArm")
    height = resample(p[:, 1]) / 100
    def center(x):
        return x - np.mean(x)
    # 保留左右腿各自的腾空轨迹和脚尖俯仰。触地后的位移由运行时的世界锁点接管。
    def ankle(side):
        foot = joint(side + "Foot")
        u, v, w = joint(side + "ToeBase") - foot
        return foot[2], foot[1] + height, np.arctan2(-v, np.hypot(u, w)) - .36
    channels = [center(height), center(hip), center(roll), center(shoulders), center(bank),
                center(x / y), np.arctan2(z, y), *elbow, *wrist,
                *(joint("LeftForeArm") - joint("LeftArm"))[2:],
                *ankle("Left"), *ankle("Right")]
    # 在环接处一起滤波，避免最后一帧和第一帧的速度突变。
    return gaussian_filter1d(np.array(channels).T, 1.17, axis=0, mode="wrap")


if __name__ == "__main__":
    rows = stride(read_bvh(Path(sys.argv[1])))
    target = Path(__file__).resolve().parents[1] / "site/motions/wraith-run-data.js"
    header = """// Open Motion Project, ACCAD/The Ohio State University, CC BY 3.0.
// https://accad.osu.edu/research/motion-lab/mocap-system-and-data
// https://creativecommons.org/licenses/by/3.0/
// Female1 C05, retimed and filtered by tools/bake_wraith_run.py. Metres, radians.
// hips Y/yaw/roll, shoulders yaw/roll, trunk lean/pitch, right elbow XYZ,
// right wrist XYZ, left elbow Z, left and right ankle Z/Y/pitch.
export const stride = [
"""
    target.write_text(header + "".join("  " + json.dumps(row) + ",\n" for row in rows.round(5).tolist()) + "];\n")
