#!/usr/bin/env python3
"""Generate the IF cast from the existing Rocketbox rigs and Microsoft's MIT textures.

    python3 -B tools/build_glory_residents.py /path/to/Microsoft-Rocketbox

The input directory must contain Assets/Avatars/Adults/<model>/Textures. The
source revision is pinned below. Do not read the flattened face atlases as skin.
"""
import argparse
from io import BytesIO
import json
from pathlib import Path
import struct
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

MODELS = Path(__file__).resolve().parents[1] / "site/models"
REVISION = "0943055db6ec570bcef9f2c8b41c9e5467c808f9"
# Resident id: existing GLB name, Rocketbox avatar, texture prefix, hair tint.
CAST = {
    "cheese": ("cheese", "Male_Adult_06", "m011", (.59, .57, .56)),
    "27": ("27", "Male_Adult_20", "m027", None),
    "xiaoman": ("xiaoman", "Female_Adult_09", "f009", (.69, .66, .67)),
    "night": ("yehang", "Male_Adult_08", "m014", (.53, .51, .50)),
    "runner": (None, "Male_Adult_02", "m003", (.47, .43, .40)),
}


def read_glb(path):
    data = path.read_bytes()
    magic, version, size, n, kind = struct.unpack_from("<4sIII4s", data)
    assert magic == b"glTF" and version == 2 and size == len(data) and kind == b"JSON"
    return json.loads(data[20:20+n]), data[28+n:]


def write_glb(path, doc, binary):
    binary.extend(b"\0" * (-len(binary) % 4))
    doc["buffers"] = [{"byteLength": len(binary)}]
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(text) + len(binary), len(text), b"JSON")
                     + text + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


# Dimensions in millimetres relative to the midpoint of the two eye sockets.
# Distances from a frontal reference are estimates at the rig's 64 mm eye spacing.
# Depth and obscured features are art direction, not measurements.
#          source nose/lip/chin, target, cheek/jaw scale, bridge/tip/lip recess, lid closure, lip width, skin tint
FACES = {
    'cheese': ((55, 77, 135), (38, 65, 113), (1.01, .98), (4, 13, 4), .18, .91, (235, 192, 176)),
    '27': ((54, 78, 130), (44, 65, 109), (1.07, 1.15), (4, 11, 3), .19, .91, (231, 185, 166)),
    'night': ((47, 67, 126), (35, 60, 107), (1.09, .805), (12, 16, 11), .37, 1.04, (218, 164, 135)),
    'xiaoman': ((50, 67, 115), (42, 60, 103), (1.04, 1.03), (3, 8, 3), .04, .95, (232, 182, 162)),
}


def ease(a, b, value):
    t = np.clip((value-a)/(b-a), 0., 1.)
    return t*t*(3-2*t)


def sculpt(doc, buf, person):
    body, head, *_ = doc['meshes'][0]['primitives']
    attrs = head['attributes']

    def attribute(name, size=3, part=head):
        a = doc['accessors'][part['attributes'][name]]
        view = doc['bufferViews'][a['bufferView']]
        assert a['type'] == f'VEC{size}' and a['componentType'] == 5126 and 'byteStride' not in view
        offset = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(buf, dtype='<f4', count=a['count']*size, offset=offset).reshape(-1, size)

    positions, normals = attribute('POSITION'), attribute('NORMAL')
    origin = (0, -.02937, 1.612176) if person == "xiaoman" else (0, -.09401, 1.6860335)
    # Keep both eyeballs rigid in their original sockets, including the iris.
    u, v = attribute('TEXCOORD_0', 2).T
    eyes = (np.abs(u-.26)<.07) & (v>.85) & (np.abs(positions[:, 2]-origin[2])<.023)
    assert eyes.sum() == 146
    # The shirt and head primitives meet at a shared ring in the neck.
    shirt = {tuple(v) for v in attribute('POSITION', part=body).round(5)}
    seam = np.array([tuple(v) in shirt for v in positions.round(5)])
    assert seam.sum() >= 20
    fixed = eyes | seam
    original_normals = normals[fixed].copy()
    source, target, (cheek, jaw), recess, squint, width, _ = FACES[person]
    nose, lip, chin = source

    def deform(points):
        x, y, z = ((points-origin)*[1000, -1000, -1000]).T[[0, 2, 1]]
        side = np.abs(x)
        face = ease(-95, -10, z)*ease(180, chin, y)
        def zone(cx, cy, rx, ry):
            return np.exp(-((side-cx)/rx)**2-((y-cy)/ry)**2)

        # Keep eye centres and neck seam fixed. Blend the lower jaw into the neck.
        h = np.interp(y, (0, nose, lip, chin), (0, *np.subtract(target, source)))
        lid = zone(32, 0, 16, 12)
        mouth = zone(0, lip, 34, 16)
        dy = h*(1-lid) - squint*y*lid
        # Lift the tip and let the septum turn back toward the upper lip.
        dy += 1.0*zone(0, nose-3, 6, 9) - 1.8*zone(0, nose-16, 10, 11)
        if person == '27':
            dy -= 1.4*zone(26, lip, 12, 15)
            dy -= .20*(y-lip)*mouth

        # Cheek fullness peaks below the outer eye. Keep the ears close to the skull.
        scale = (cheek-1)+(jaw-cheek)*ease(38, 119, y)
        dx = x*scale*ease(-34, 32, y)*ease(9, 39, side)*ease(95, 66, side)
        dx += x*(width-1)*mouth + x*(.12 if person == 'night' else .06)*zone(0, nose-9, 22, 16)
        depth = np.interp(y, (-80, 0, nose*.7, lip, chin), (0, *recess, recess[2]*.70))
        centre = ease(64, 6, side)*(1-zone(32, 0, 18, 19))
        dz = -depth*centre*ease(-32, 18, z) + (5 if person == '27' else 2.5)*zone(40, 50, 24, 37)
        # Round the sides of the nose into the cheeks and soften the
        # nasolabial crease. Retain the original nostril topology.
        dz += 3.9*zone(18, nose-7, 12, 18) + 2.6*zone(27, lip-3, 13, 19)
        dz -= 2.8*zone(0, nose-12, 12, 22)*ease(29, 48, z)
        # Male_Adult_06 includes large curls in the head mesh as well as alpha cards.
        cap = np.sign(x)*np.maximum(side-68, 0)*.72*ease(45, -12, y) if person == 'cheese' else 0
        out = np.c_[x+dx*face-cap, z+dz*face, y+dy*face]
        if person == 'cheese':
            nape = ease(-121, -181, z)*ease(0, 106, y)*ease(126, 90, y)
            out[:, 1] += nape*26
            out[:, 2] -= nape*22
        return out/[1000, -1000, -1000]+origin

    # Transport existing split normals through the local inverse transpose.
    # This preserves smooth shading across duplicated UV edges.
    p = positions.astype(float)
    jac = np.stack([(deform(p+d)-deform(p-d))/.0002 for d in np.eye(3)*.0001], axis=2)
    assert np.linalg.det(jac).min() > 0
    n = np.linalg.solve(jac.transpose(0, 2, 1), normals[..., None])[..., 0]
    normals[:] = n/np.linalg.norm(n, axis=1, keepdims=True)
    positions[:] = deform(p)

    # Relax the coarse jaw and cheek rings. Shared UV boundaries are welded
    # for the averaging pass only. Keep the eyes, mouth and neck seam intact.
    indices = doc['accessors'][head['indices']]
    view = doc['bufferViews'][indices['bufferView']]
    assert indices['componentType'] == 5123
    faces = np.frombuffer(buf, dtype='<u2', count=indices['count'],
                          offset=view.get('byteOffset', 0)+indices.get('byteOffset', 0)).reshape(-1, 3)
    _, welded = np.unique(p, axis=0, return_inverse=True)
    i = welded[faces].ravel()
    count = np.maximum(1, np.bincount(i, minlength=len(p)))[:, None]

    def soften(field, weight):
        average = np.zeros_like(p)
        np.add.at(average, i, field[faces[:, [2, 0, 1]].ravel()])
        field[:] += ((average/count)[welded]-field)*weight[:, None]

    x, z, y = ((p-origin)*[1000, -1000, -1000]).T
    side = np.abs(x)
    mask = ease(4, 30, y)*ease(163, chin, y)*ease(23, 41, side)*ease(82, 67, side)*ease(-72, -25, z)
    nose_mask = ease(27, 14, side)*ease(24, 9, np.abs(y-nose+8))*ease(7, 18, z)
    soften(positions, .32*mask+.22*nose_mask)
    for _ in range(2):
        soften(normals, .41*mask+.56*nose_mask)
    normals[:, 1] -= .53*nose_mask
    normals[:] /= np.linalg.norm(normals, axis=1, keepdims=True)
    positions[fixed] = p[fixed]
    normals[fixed] = original_normals
    assert np.isfinite(normals).all() and np.isfinite(positions).all()
    # Compare real vertices to the intended midline landmarks, in mm.
    for height, expected in zip(source, target):
        index = np.argmin(x*x + (y-height)**2 + np.minimum(z, 0)**2)
        actual = (origin[2]-positions[index, 2])*1000
        assert abs(expected-actual) < 5, (person, expected, actual)
    doc['accessors'][attrs['POSITION']].update(min=positions.min(0).tolist(), max=positions.max(0).tolist())


def portrait(tex, person):
    # All four head atlases use the same Rocketbox UV islands.
    pixels = np.asarray(tex.convert("RGB"), dtype=np.float32).copy()
    v, u = np.indices(pixels.shape[:2], dtype=np.float32)
    x = np.abs(u*300/tex.width-150)
    y = v*320/tex.height
    def oval(cx, cy, rx, ry):
        return np.exp(-((x-cx)/rx)**2-((y-cy)/ry)**2)
    def mix(amount, colour):
        pixels[:] += amount[..., None]*(colour-pixels)
    # Blend the cropped hair and nape into the new 3D hairstyles. Leave the
    # ears, eyebrows and forehead alone even when the source atlas is dark.
    line = np.interp(x, [0, 37, 47, 61, 77, 90, 101, 150], [42, 56, 75, 101, 89, 93, 145, 159])
    hair = ease(10, -2, y-line)*ease(195, 119, pixels[..., 0])
    if person == 'xiaoman':
        hair = np.maximum(hair, ((u>tex.width*.39) & (y>264)) | ((u>tex.width*.59) & (y>232)))
    hue = {'cheese': (8, 4, 10), '27': (16, 7, 8), 'night': (5, 3, 9), 'xiaoman': (17, 9, 7)}
    mix(hair, pixels.mean(axis=2, keepdims=True)*.35+hue[person])
    cheeks = oval(30, 110, 18, 13)
    lips = oval(0, 129, 17, 5.4)
    eyes = oval(20, 88, 14, 9)
    under_nose = oval(4, 113, 9, 4)
    skin = ease(67, 48, x)*ease(42, 65, y)*ease(190, 150, y)
    skin *= ease(62, 145, pixels[..., 0])
    keep = np.maximum.reduce([eyes, lips, under_nose, oval(20, 80, 17, 5)])
    tint = np.array(FACES[person][-1], dtype=np.float32)
    mix(ease(63, 116, pixels[..., 0])*ease(232, 154, y)*ease(109, 63, x)*.28, tint)
    mix(skin*(1-keep)*(.50+.28*ease(112, 135, y)), tint)
    mix(cheeks*(.33 if person == 'xiaoman' else .23), tint+[5, -20, -8])
    mix(under_nose*.51, tint-[21, 23, 24])
    mix(oval(0, 113, 3.4, 2.6)*.84, tint)
    mix(eyes*.26, tint)
    mix(oval(19, 79, 14, 3.3)*.40, [74, 47, 38])
    mix(oval(19, 127, 9, 11)*.46, tint)
    mix(oval(0, 182, 43, 26)*.46, tint)
    mix(lips*(.53 if person == '27' else .72), [191, 101, 115])
    mix(oval(0, 132.1, 11, 2.6)*.31, [223, 141, 144])
    # Dark brown irises on the separate eyeball island.
    iris = (x-71)**2 + (y-298.5)**2
    mix(ease(38, 10, iris)*.52, [53, 30, 24])
    mix(oval(72.4, 296.9, .79, .65)*.84, [243, 228, 222])
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def remove_necklace(doc, buf):
    # Female_Adult_09 has an isolated beadwork island on the clothing atlas.
    # Exclude all of its triangles without touching skin weights or the rig.
    body = doc['meshes'][0]['primitives'][0]

    def values(index, dtype):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        offset = view.get('byteOffset', 0)+a.get('byteOffset', 0)
        return np.frombuffer(buf, dtype=dtype, count=view['byteLength']//np.dtype(dtype).itemsize, offset=offset)

    u, v = values(body['attributes']['TEXCOORD_0'], '<f4').reshape(-1, 2).T
    bead = (u*300 > 85) & (u*300 < 110) & (v*320 > 292)
    faces = values(body['indices'], '<u2').reshape(-1, 3)
    remove = bead[faces].all(axis=1)
    assert remove.sum() == 86 and not bead[faces[~remove]].any()
    remaining = faces[~remove]
    faces[:len(remaining)] = remaining
    doc['accessors'][body['indices']]['count'] = remaining.size


def undershirt(tex, body):
    # The collar runs across two UV islands on the chest and neck.
    pixels = np.asarray(tex.convert("RGB"), dtype=np.float32).copy()
    v, u = np.indices(pixels.shape[:2], dtype=np.float32)
    x = np.abs(u*300/tex.width-150)
    y = v*320/tex.height
    if body:
        mask = ease(11, 9, x)*ease(144, 147, y)*ease(175, 171, y)
        shade = -ease(156, 170, y)*14
    else:
        edge = y-234+np.minimum(14, (x/10)**2)
        area = ease(47, 35, x)*ease(269, 266, y+.56*x)
        shadow = area*ease(208, 216, y)*ease(233, 225, y)
        pixels += shadow[..., None]*([219, 161, 133]-pixels)
        mask = area*ease(-.4, .4, edge)
        shade = -24*np.exp(-((edge-3.3)/.78)**2) + 9*np.cos(x*4)*ease(3.3, 1.2, edge)
    cotton = np.array([213, 225, 228]) + (shade+2*np.sin(x*5.2))[..., None]
    pixels += mask[..., None]*(cotton-pixels)
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))


def build(source, out, person, converter):
    base, model, prefix, tint = CAST[person]
    folder = source / "Assets/Avatars/Adults" / model / "Textures"
    if base:
        doc, src = read_glb(MODELS / f"residents/{base}.glb")
        # Existing GLBs keep the skeleton, meshes and inverse bind matrices before images.
        views = doc["bufferViews"]
        first = doc["images"][0]["bufferView"]
        assert [x["bufferView"] for x in doc["images"]] == list(range(first, len(views)))
        body_normal = views[doc["images"][1]["bufferView"]]
        start = body_normal["byteOffset"]
        buf = bytearray(src[:views[first]["byteOffset"]])
        del views[first:]
        sculpt(doc, buf, person)
        if person == "xiaoman":
            remove_necklace(doc, buf)
    else:
        # The Act V writer's original face was removed from the game mesh.
        with TemporaryDirectory() as tmp:
            fbx = folder.parent / "Export" / f"{model}.fbx"
            subprocess.run([converter, "-b", "-i", fbx, "-o", Path(tmp) / model], check=True)
            doc, src = read_glb(Path(tmp) / f"{model}.glb")
        views, buf = doc["bufferViews"], bytearray(src)
        doc["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
        doc["materials"] = [{"name": part, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": .92}}
                            for part in ("body", "head", "opacity")]
    doc["asset"].update(copyright="Copyright (c) 2020 Microsoft, MIT. See LICENSE.md.",
                        extras={"rocketbox": model, "revision": REVISION, "resident": person})
    doc["textures"], doc["images"] = [], []

    def embed(data, mime="image/jpeg"):
        buf.extend(b"\0" * (-len(buf) % 4))
        views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(data)})
        buf.extend(data)
        doc["images"].append({"bufferView": len(views) - 1, "mimeType": mime})
        doc["textures"].append({"source": len(doc["images"]) - 1, "sampler": 0})
        return {"index": len(doc["textures"]) - 1}

    def atlas(part, size=1024):
        stream = BytesIO()
        with Image.open(folder / f"{prefix}_{part}.tga") as tex:
            scaled = tex.resize((size, size), Image.Resampling.LANCZOS)
            if part == "opacity_color":
                scaled.save(stream, "PNG", optimize=True)
                return embed(stream.getvalue(), "image/png")
            if part == "head_color" and base:
                scaled = portrait(scaled, person)
            if person == "xiaoman" and part in ("head_color", "body_color"):
                scaled = undershirt(scaled, part == "body_color")
            scaled.convert("RGB").save(stream, "JPEG", quality=92, subsampling=0, optimize=True)
            return embed(stream.getvalue())

    body, face, *hair = doc["materials"]
    body["pbrMetallicRoughness"]["baseColorTexture"] = atlas("body_color")
    body["normalTexture"] = embed(src[start:start + body_normal["byteLength"]]) if base else atlas("body_normal")
    face["pbrMetallicRoughness"].update(baseColorTexture=atlas("head_color"), roughnessFactor=.65)
    face["normalTexture"] = dict(atlas("head_normal"), scale=.33 if base else .55)
    if hair:
        hair[0].pop("alphaCutoff", None)
        hair[0].update(alphaMode="BLEND", doubleSided=True)
        hair[0]["pbrMetallicRoughness"].update(baseColorTexture=atlas("opacity_color", 512),
                                               baseColorFactor=[*tint, 1])
    write_glb(out / f"{person}.glb", doc, buf)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rocketbox", type=Path)
    parser.add_argument("--out", type=Path, default=MODELS / "glory")
    parser.add_argument("--fbx2gltf", default="FBX2glTF")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    for name in CAST:
        build(args.rocketbox, args.out, name, args.fbx2gltf)
        print(args.out / f"{name}.glb")
