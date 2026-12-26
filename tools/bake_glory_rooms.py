"""Rebuild static contact maps from the browser meshes. Requires embreex, numpy, Pillow and Playwright."""

import argparse
import base64
from functools import partial
from hashlib import sha256
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from time import monotonic

import numpy as np
from PIL import Image, PngImagePlugin
from playwright.sync_api import sync_playwright

from glory_rooms import Local, ROOT, ROOMS

HTML = """<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"@pixiv/three-vrm":"/vendor/three-vrm/three-vrm.module.js","three":"/vendor/three/three.module.js","three/addons/":"/vendor/three/addons/"}}</script>"""

SAMPLE = """async id=>{
  const T=await import('three');
  const {surfaces,kit}=await import('./fixtures/glory/build.js');
  const {envelope}=await import('./fixtures/glory/flat.js');
  const {homes,furnish,historicFrames}=await import('./fixtures/glory/homes.js');
  const {unwrap}=await import('./fixtures/glory/occlusion.js');
  let parent,atlas;
  if(id==='opening'){
    const {cfg}=await import('./scene.js');
    const {openingSet}=await import('./fixtures/glory-opening/room.js');
    ({root:parent,atlas}=openingSet({cfg}));
  }else{
    const cfg=homes[id],tex=await surfaces('/img/games/pbr/');
    const b=kit(new T.Group(),tex);
    envelope(b,cfg);
    furnish(b,cfg,await historicFrames(cfg.style));
    parent=b.parent;
    atlas=unwrap(parent);
  }
  const {charts,size,border}=atlas;
  const tri=[];
  const p=new T.Vector3();
  parent.traverseVisible(o=>{
    if(!o.isMesh||o.material.transparent)return;
    const g=o.geometry;
    const pos=g.attributes.position;
    for(let i=0;i<(g.index?.count??pos.count);i++) {
      p.fromBufferAttribute(pos,g.index?g.index.getX(i):i).applyMatrix4(o.matrixWorld);
      tri.push(p.x,p.y,p.z);
    }
  });
  const bytes=new Uint8Array(new Float32Array(tri).buffer);
  const chunks=[];
  for(let i=0;i<bytes.length;i+=32768)chunks.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
  return {data:btoa(chunks.join('')),charts:charts.map(c=>[c.x,c.y,c.w,c.h,...c.origin,...c.du,...c.dv,...c.normal]),size,border};
}"""


def bake(page, room, args):
    start = monotonic()
    result = page.evaluate(SAMPLE, room)
    tri = np.frombuffer(base64.b64decode(result["data"]), dtype="<f4").reshape(-1, 3, 3)
    # A stale atlas can leave a bookshelf's shadow on an empty wall even when the
    # PNG still loads. Compare mesh and chart positions to a tenth of a millimetre.
    output = args.out / (room + ".png")
    stamp = sha256(np.rint(tri * 10000).astype("<i4").tobytes())
    stamp.update(np.rint(np.asarray(result["charts"]) * 10000).astype("<i4").tobytes())
    if args.check:
        with Image.open(output) as image:
            assert image.info["layout"] == stamp.hexdigest(), f"Rebake {room} after the geometry change"
            assert image.size == (result["size"],) * 2
            print(room, "contact map matches geometry", flush=True)
        return

    from embreex.mesh_construction import TriangleMesh
    from embreex.rtcore_scene import EmbreeScene

    scene = EmbreeScene()
    _mesh = TriangleMesh(scene, tri.copy())
    shape = (result["size"],) * 2
    ao = np.full(shape, 255, np.uint8)
    rects = result["charts"]
    origins = []
    normals = []
    for x, y, w, h, *values in rects:
        p, u, v, n = np.asarray(values, np.float32).reshape(4, 3)
        # Texel centers sit just inside each edge, to avoid light leaks on coplanar corners.
        iu = (np.arange(w, dtype=np.float32) + 0.33) / (w - 0.34)
        iv = (np.arange(h, dtype=np.float32) + 0.33) / (h - 0.34)
        grid = p + u * iu[None, :, None] + v * iv[:, None, None] + n * 0.0015
        origins.append(grid.reshape(-1, 3))
        normals.append(np.broadcast_to(n, (w * h, 3)))
    origins = np.concatenate(origins)
    normals = np.concatenate(normals)
    print(room, len(tri), "triangles", len(origins), "texels", flush=True)
    outputs = []
    k = np.arange(args.samples, dtype=np.float32)
    radius = np.sqrt((k + 0.5) / args.samples)
    angle = np.float32(2.39996323) * k
    rays = np.stack((np.cos(angle) * radius, np.sin(angle) * radius, np.sqrt(1 - radius**2)), axis=1)
    for offset in range(0, len(origins), 8192):
        p = origins[offset : offset + 8192]
        n = normals[offset : offset + len(p)]
        tangent = np.roll(np.eye(3, dtype=np.float32)[np.argmax(np.abs(n), axis=1)], 1, axis=1)
        bitangent = np.cross(n, tangent)
        bitangent /= np.linalg.norm(bitangent, axis=1, keepdims=True)
        basis = np.stack([np.cross(bitangent, n), bitangent, n], axis=1)
        direction = (rays @ basis).reshape(-1, 3)
        d = scene.run(p.repeat(args.samples, axis=0), direction, query="DISTANCE")
        # Two distances: dense short contacts and broader dimming in corners.
        far = np.minimum(d.reshape(len(p), -1), 1.37)
        block = (0.61 * np.exp(-far * 8.9) + 0.39 * np.exp(-far * 2.25)).mean(axis=1)
        visibility = 0.064 + 0.936 * np.power(1 - block, 2.075)
        outputs.append(np.rint(255 * visibility).astype("uint8"))
    cursor = 0
    all_pixels = np.concatenate(outputs)
    b = result["border"]
    for x, y, w, h, *_ in rects:
        pixels = all_pixels[cursor : cursor + w * h].reshape(h, w)
        ao[y - b : y + h + b, x - b : x + w + b] = np.pad(pixels, b, mode="edge")
        cursor += w * h
    info = PngImagePlugin.PngInfo()
    info.add_text("layout", stamp.hexdigest())
    info.add_text("samples", str(args.samples))
    Image.fromarray(ao).save(output, compress_level=8, pnginfo=info)
    print(output, output.stat().st_size, "bytes", round(monotonic() - start, 1), "seconds", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=ROOT / "site" / "models" / "glory" / "ao")
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument(
        "--check", action="store_true", help="Compare the current geometry against the existing PNG files"
    )
    ap.add_argument("--rooms", nargs="+", choices=ROOMS[:-1]+("opening",), default=ROOMS[:-1])
    args = ap.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=ROOT / "site")) as server:
        th = Thread(target=server.serve_forever, daemon=True)
        th.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch()
                page = browser.new_page()
                page.route("**/bake.html", lambda r: r.fulfill(content_type="text/html", body=HTML))
                page.goto(f"http://127.0.0.1:{server.server_port}/bake.html")
                for room in args.rooms:
                    bake(page, room, args)
                browser.close()
        finally:
            server.shutdown()
            th.join()


if __name__ == "__main__":
    main()
