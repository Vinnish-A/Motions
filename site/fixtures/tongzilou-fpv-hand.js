import * as DEFAULT_THREE from 'three';
// ============================================================================
// ANATOMICAL CATMULL-CLARK MANIFOLD HAND + 3D SEAMLESS DERMAL SHADER
// + TREE-BRANCH PEN CLASP + ENVIRONMENT-COUPLED LIGHTING
// ============================================================================
function createAnatomicalFpvSystem(THREE, renderer, maxAniso, rustMetalTex) {
  'use strict';

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function clamp01(x) { return x < 0 ? 0 : (x > 1 ? 1 : x); }
  function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / ((e1 - e0) || 1e-6));
    return t * t * (3 - 2 * t);
  }
  function gauss(x, mu, sig) {
    const d = (x - mu) / sig;
    return Math.exp(-0.5 * d * d);
  }
  function gauss2(x, y, mx, my, sx, sy) {
    const dx = (x - mx) / sx, dy = (y - my) / sy;
    return Math.exp(-0.5 * (dx * dx + dy * dy));
  }
  function segDistSq2D(px, pz, ax, az, bx, bz) {
    const vx = bx - ax, vz = bz - az;
    const wx = px - ax, wz = pz - az;
    const L2 = vx * vx + vz * vz || 1e-9;
    const t = clamp01((wx * vx + wz * vz) / L2);
    const dx = px - (ax + t * vx), dz = pz - (az + t * vz);
    return { d2: dx * dx + dz * dz, t: t };
  }

  const NUM_BONES = 17;

  const FINGER_SPECS = [
    { name: 'index',  col: 0, mcp: [-0.0295, 0.0012, -0.0820], yaw: -0.028, lengths: [0.0420, 0.0250, 0.0182], radii: [0.0095, 0.0082, 0.0070, 0.0055], bones: [5, 6, 7] },
    { name: 'middle', col: 2, mcp: [-0.0098, 0.0034, -0.0865], yaw:  0.000, lengths: [0.0460, 0.0278, 0.0192], radii: [0.0100, 0.0086, 0.0073, 0.0057], bones: [8, 9, 10] },
    { name: 'ring',   col: 4, mcp: [ 0.0098, 0.0015, -0.0815], yaw:  0.036, lengths: [0.0425, 0.0255, 0.0182], radii: [0.0092, 0.0080, 0.0068, 0.0053], bones: [11, 12, 13] },
    { name: 'pinky',  col: 6, mcp: [ 0.0280,-0.0028, -0.0730], yaw:  0.086, lengths: [0.0340, 0.0206, 0.0158], radii: [0.0081, 0.0069, 0.0059, 0.0047], bones: [14, 15, 16] }
  ];

  const THUMB_SPEC = {
    cmc: [-0.0275, -0.0108, -0.0195],
    dir: [-0.675, -0.220, -0.704],
    lengths: [0.0360, 0.0300, 0.0240],
    radii: [0.0150, 0.0112, 0.0096, 0.0082],
    bones: [2, 3, 4]
  };

  const REST_LANDMARKS = (function () {
    const fingers = FINGER_SPECS.map((fs) => {
      const sY = Math.sin(fs.yaw), cY = Math.cos(fs.yaw);
      const [L1, L2, L3] = fs.lengths;
      const mcp = fs.mcp.slice();
      const pip = [mcp[0] - sY * L1, mcp[1] - 0.0006, mcp[2] - cY * L1];
      const dip = [pip[0] - sY * L2, pip[1] - 0.0005, pip[2] - cY * L2];
      const tip = [dip[0] - sY * L3, dip[1] - 0.0004, dip[2] - cY * L3];
      return { spec: fs, mcp, pip, dip, tip, dirX: -sY, dirZ: -cY };
    });
    const td = new THREE.Vector3(THUMB_SPEC.dir[0], THUMB_SPEC.dir[1], THUMB_SPEC.dir[2]).normalize();
    const [tL1, tL2, tL3] = THUMB_SPEC.lengths;
    const cmc = THUMB_SPEC.cmc.slice();
    const tmcp = [cmc[0] + td.x * tL1, cmc[1] + td.y * tL1, cmc[2] + td.z * tL1];
    const tipJ = [tmcp[0] + td.x * tL2, tmcp[1] + td.y * tL2, tmcp[2] + td.z * tL2];
    const ttip = [tipJ[0] + td.x * tL3, tipJ[1] + td.y * tL3, tipJ[2] + td.z * tL3];
    return { fingers, thumb: { cmc, mcp: tmcp, ip: tipJ, tip: ttip, dir: td } };
  })();

  // --------------------------------------------------------------------------
  // 1. CATMULL-CLARK SUBDIVISION
  // --------------------------------------------------------------------------
  function catmullClarkSubdivide(cage, levels) {
    let verts = cage.verts;
    let quads = cage.quads;
    const numBones = verts[0].w.length;

    function avgAttrs(indices, weights) {
      let px = 0, py = 0, pz = 0, ao = 0;
      const bw = new Float32Array(numBones);
      let wSum = 0;
      for (let i = 0; i < indices.length; i++) {
        const vt = verts[indices[i]];
        const wt = weights ? weights[i] : 1.0;
        wSum += wt;
        px += vt.p[0] * wt; py += vt.p[1] * wt; pz += vt.p[2] * wt;
        ao += vt.ao * wt;
        for (let b = 0; b < numBones; b++) bw[b] += vt.w[b] * wt;
      }
      const inv = 1.0 / (wSum || 1);
      let bwSum = 0;
      for (let b = 0; b < numBones; b++) { bw[b] *= inv; bwSum += bw[b]; }
      if (bwSum > 1e-6) for (let b = 0; b < numBones; b++) bw[b] /= bwSum;
      return { p: [px * inv, py * inv, pz * inv], ao: ao * inv, w: bw };
    }

    for (let lv = 0; lv < levels; lv++) {
      const V = verts.length, F = quads.length;
      const facePts = new Array(F);
      for (let f = 0; f < F; f++) facePts[f] = avgAttrs(quads[f], null);

      const edgeMap = new Map();
      const edges = [];
      const vertFaces = Array.from({ length: V }, () => []);
      const vertEdges = Array.from({ length: V }, () => []);

      function getEdgeId(a, b) {
        const lo = a < b ? a : b, hi = a < b ? b : a;
        const key = lo * 131072 + hi;
        let eid = edgeMap.get(key);
        if (eid === undefined) {
          eid = edges.length;
          edgeMap.set(key, eid);
          edges.push({ a: lo, b: hi, faces: [] });
          vertEdges[lo].push(eid);
          vertEdges[hi].push(eid);
        }
        return eid;
      }

      const quadEdges = new Array(F);
      for (let f = 0; f < F; f++) {
        const q = quads[f];
        const qe = new Array(4);
        for (let k = 0; k < 4; k++) {
          vertFaces[q[k]].push(f);
          const eid = getEdgeId(q[k], q[(k + 1) & 3]);
          edges[eid].faces.push(f);
          qe[k] = eid;
        }
        quadEdges[f] = qe;
      }

      const newVerts = new Array(V + F + edges.length);
      for (let i = 0; i < V; i++) {
        const vf = vertFaces[i], ve = vertEdges[i];
        const n = vf.length;
        const orig = verts[i];
        if (n < 3 || ve.length !== n) {
          newVerts[i] = { p: orig.p.slice(), ao: orig.ao, w: new Float32Array(orig.w) };
          continue;
        }
        let fx = 0, fy = 0, fz = 0;
        for (let k = 0; k < n; k++) {
          const fp = facePts[vf[k]].p;
          fx += fp[0]; fy += fp[1]; fz += fp[2];
        }
        fx /= n; fy /= n; fz /= n;

        let ex = 0, ey = 0, ez = 0;
        const nIdx = [i], nW = [n * 1.5];
        for (let k = 0; k < ve.length; k++) {
          const e = edges[ve[k]];
          const pa = verts[e.a].p, pb = verts[e.b].p;
          ex += 0.5 * (pa[0] + pb[0]);
          ey += 0.5 * (pa[1] + pb[1]);
          ez += 0.5 * (pa[2] + pb[2]);
          nIdx.push(e.a === i ? e.b : e.a);
          nW.push(0.25);
        }
        ex /= n; ey /= n; ez /= n;

        const c1 = 1.0 / n, c2 = 2.0 / n, c3 = (n - 3.0) / n;
        const blended = avgAttrs(nIdx, nW);
        blended.p = [
          c1 * fx + c2 * ex + c3 * orig.p[0],
          c1 * fy + c2 * ey + c3 * orig.p[1],
          c1 * fz + c2 * ez + c3 * orig.p[2]
        ];
        newVerts[i] = blended;
      }

      for (let f = 0; f < F; f++) newVerts[V + f] = facePts[f];

      const edgeOffset = V + F;
      for (let eIdx = 0; eIdx < edges.length; eIdx++) {
        const e = edges[eIdx];
        const midAttr = avgAttrs([e.a, e.b], [1, 1]);
        if (e.faces.length === 2) {
          const fp0 = facePts[e.faces[0]].p, fp1 = facePts[e.faces[1]].p;
          const pa = verts[e.a].p, pb = verts[e.b].p;
          midAttr.p = [
            0.25 * (pa[0] + pb[0] + fp0[0] + fp1[0]),
            0.25 * (pa[1] + pb[1] + fp0[1] + fp1[1]),
            0.25 * (pa[2] + pb[2] + fp0[2] + fp1[2])
          ];
        }
        newVerts[edgeOffset + eIdx] = midAttr;
      }

      const newQuads = new Array(F * 4);
      let qi = 0;
      for (let f = 0; f < F; f++) {
        const q = quads[f], qe = quadEdges[f], fpIdx = V + f;
        const e0 = edgeOffset + qe[0], e1 = edgeOffset + qe[1], e2 = edgeOffset + qe[2], e3 = edgeOffset + qe[3];
        newQuads[qi++] = [q[0], e0, fpIdx, e3];
        newQuads[qi++] = [e0, q[1], e1, fpIdx];
        newQuads[qi++] = [fpIdx, e1, q[2], e2];
        newQuads[qi++] = [e3, fpIdx, e2, q[3]];
      }
      verts = newVerts;
      quads = newQuads;
    }
    return { verts, quads };
  }

  // --------------------------------------------------------------------------
  // 2. BUILD MANIFOLD QUAD CAGE & ANATOMICAL SCULPTING
  // --------------------------------------------------------------------------
  function makeWeights(pairs) {
    const w = new Float32Array(NUM_BONES);
    let s = 0;
    for (let i = 0; i < pairs.length; i++) { w[pairs[i][0]] += pairs[i][1]; s += pairs[i][1]; }
    if (s > 1e-6) for (let b = 0; b < NUM_BONES; b++) w[b] /= s;
    return w;
  }

  function buildRightHandManifoldCage() {
    const verts = [], quads = [];
    function addVert(p, ao, wPairs) {
      const idx = verts.length;
      verts.push({ p, ao, w: makeWeights(wPairs) });
      return idx;
    }
    function addQuad(a, b, c, d) { quads.push([a, b, c, d]); }

    const NX = 7, NY = 2, NZ = 6;
    const grid = [];
    const xKnuckle = [-0.0398, -0.0202, -0.0182, -0.0009, 0.0009, 0.0182, 0.0202, 0.0372];
    const xWrist   = [-0.0265, -0.0130, -0.0110, -0.0006, 0.0006, 0.0110, 0.0130, 0.0275];
    const xForearm = [-0.0312, -0.0150, -0.0128, -0.0007, 0.0007, 0.0128, 0.0150, 0.0322];
    const zSlices  = [0.095, 0.034, 0.004, -0.019, -0.047, -0.067, -0.0835];

    for (let iz = 0; iz <= NZ; iz++) {
      grid[iz] = [];
      for (let iy = 0; iy <= NY; iy++) {
        grid[iz][iy] = [];
        for (let ix = 0; ix <= NX; ix++) {
          const ux = ix / NX;
          let x;
          if (iz === 0) x = xForearm[ix];
          else if (iz === 1) x = xForearm[ix] * 0.42 + xWrist[ix] * 0.58;
          else if (iz === 2) x = xWrist[ix] * 0.95;
          else {
            const fp = smoothstep(2, 6, iz);
            x = xWrist[ix] * (1 - fp) + xKnuckle[ix] * fp;
          }

          if (ix <= 2 && (iz === 3 || iz === 4)) {
            const radW = 1.0 - ix / 2.5;
            x -= (iz === 3 ? 0.0080 : 0.0086) * radW * (iy === 0 ? 1.15 : (iy === 1 ? 1.0 : 0.62));
          }
          if (ix >= 6 && iz >= 3 && iz <= 5) x += 0.0025 * ((ix - 5) / 2);
          if (ix === 7 && (iz === 1 || iz === 2) && iy >= 1) x += (iz === 1 ? 0.0032 : 0.0020);

          let z = zSlices[iz];
          const archStagger = (ix <= 1 ? -0.0005 : (ix <= 3 ? -0.0032 : (ix <= 5 ? +0.0014 : +0.0096)));
          if (iz >= 4) z += archStagger * ((iz - 3) / 3);
          if (iz === 6 && ix >= 1 && ix <= 6) {
            if (iy === 2) z += 0.0036;
            if (iy === 0) z -= 0.0044;
          }

          const halfThick = [0.0248, 0.0196, 0.0166, 0.0174, 0.0160, 0.0142, 0.0122][iz];
          const edgeRound = (ix === 0 || ix === NX) ? 0.54 : ((ix === 1 || ix === NX - 1) ? 0.85 : 1.0);
          let y = (iy - 1) * halfThick * edgeRound;

          if (iz >= 2) {
            const pAmt = smoothstep(1.5, 5.5, iz);
            y -= Math.pow(Math.max(0, ux - 0.26), 1.65) * 0.0090 * pAmt;
            if (iy === 0 && iz >= 3 && iz <= 5) {
              y += Math.sin(ux * Math.PI) * (iz === 4 ? 0.0064 : 0.0038);
            }
            if (iy === 0 && (iz === 3 || iz === 4) && ix <= 2) {
              y -= (1 - ix / 2.4) * (iz === 3 ? 0.0076 : 0.0062);
            }
            if (iy === 0 && iz >= 3 && iz <= 5 && ix >= 5) {
              y -= ((ix - 4.5) / 2.5) * 0.0045;
            }
          }

          let ao = 1.0;
          if (iz === 0) ao = 0.30;
          else if (iz === 1) ao = 0.68;
          if (iy === 0 && iz >= 3 && iz <= 5 && ix >= 1 && ix <= 6) {
            // Deep palmar pocket AO where branch/pen & curled fingers nestle!
            ao *= 0.64;
          }
          if (iz === 6 && ix >= 1 && ix <= 6 && iy <= 1) ao *= 0.58;

          let wPairs;
          if (iz === 0) wPairs = [[0, 1.0]];
          else if (iz === 1) wPairs = [[0, 0.76], [1, 0.24]];
          else if (iz === 2) wPairs = [[0, 0.30], [1, 0.70]];
          else {
            const thInf = (ix <= 2 && iy <= 1 && (iz === 3 || iz === 4))
              ? (1.0 - ix / 2.5) * (iy === 0 ? 0.52 : 0.36)
              : 0.0;
            wPairs = thInf > 0.01 ? [[1, 1.0 - thInf], [2, thInf]] : [[1, 1.0]];
          }
          grid[iz][iy][ix] = addVert([x, y, z], ao, wPairs);
        }
      }
    }

    for (let iz = 0; iz < NZ; iz++) {
      for (let ix = 0; ix < NX; ix++) {
        addQuad(grid[iz][2][ix], grid[iz][2][ix + 1], grid[iz + 1][2][ix + 1], grid[iz + 1][2][ix]);
        addQuad(grid[iz][0][ix], grid[iz + 1][0][ix], grid[iz + 1][0][ix + 1], grid[iz][0][ix + 1]);
      }
    }
    for (let iz = 0; iz < NZ; iz++) {
      for (let iy = 0; iy < NY; iy++) {
        addQuad(grid[iz][iy][NX], grid[iz + 1][iy][NX], grid[iz + 1][iy + 1][NX], grid[iz][iy + 1][NX]);
      }
    }
    for (let iz = 0; iz < NZ; iz++) {
      if (iz === 3) continue;
      for (let iy = 0; iy < NY; iy++) {
        addQuad(grid[iz][iy][0], grid[iz][iy + 1][0], grid[iz + 1][iy + 1][0], grid[iz + 1][iy][0]);
      }
    }
    for (let iy = 0; iy < NY; iy++) {
      for (let ix = 0; ix < NX; ix++) {
        addQuad(grid[0][iy][ix], grid[0][iy][ix + 1], grid[0][iy + 1][ix + 1], grid[0][iy + 1][ix]);
      }
    }
    for (let ix = 0; ix < NX; ix++) {
      if (ix === 0 || ix === 2 || ix === 4 || ix === 6) continue;
      for (let iy = 0; iy < NY; iy++) {
        addQuad(grid[NZ][iy][ix], grid[NZ][iy + 1][ix], grid[NZ][iy + 1][ix + 1], grid[NZ][iy][ix + 1]);
      }
    }

    // Extrude 4 Fingers
    for (let fIdx = 0; fIdx < FINGER_SPECS.length; fIdx++) {
      const fs = FINGER_SPECS[fIdx];
      const c = fs.col;
      let prevLoop = [
        grid[NZ][0][c], grid[NZ][1][c], grid[NZ][2][c],
        grid[NZ][2][c + 1], grid[NZ][1][c + 1], grid[NZ][0][c + 1]
      ];
      const [L1, L2, L3] = fs.lengths;
      const totL = L1 + L2 + L3;
      const uPip = L1 / totL, uDip = (L1 + L2) / totL;
      const [bMcp, bPip, bDip] = fs.bones;
      const sFracs = [0.09, 0.24, 0.40, 0.47, 0.61, 0.72, 0.78, 0.90, 1.00];
      const sinY = Math.sin(fs.yaw), cosY = Math.cos(fs.yaw);

      for (let r = 0; r < sFracs.length; r++) {
        const u = sFracs[r];
        const dist = u * totL;
        const cx = fs.mcp[0] - sinY * dist;
        const cy = fs.mcp[1] - 0.0014 * u;
        const cz = fs.mcp[2] - cosY * dist;

        let baseR;
        if (u < uPip) baseR = fs.radii[0] + (fs.radii[1] - fs.radii[0]) * (u / uPip);
        else if (u < uDip) baseR = fs.radii[1] + (fs.radii[2] - fs.radii[1]) * ((u - uPip) / (uDip - uPip));
        else baseR = fs.radii[2] + (fs.radii[3] - fs.radii[2]) * ((u - uDip) / (1 - uDip));

        const pipW = 1.0 + 0.082 * gauss(u, uPip, 0.052);
        const dipW = 1.0 + 0.058 * gauss(u, uDip, 0.045);
        const tipDome = (r === sFracs.length - 1) ? 0.56 : ((r === sFracs.length - 2) ? 0.88 : 1.0);

        const rx = baseR * pipW * dipW * tipDome;
        const ryDorsal = baseR * 0.82 * (1.0 + 0.055 * gauss(u, uPip, 0.05)) * tipDome;
        const padBelly = 1.0 + 0.13 * gauss(u, uPip * 0.52, 0.09)
                       + 0.11 * gauss(u, (uPip + uDip) * 0.50, 0.07)
                       + 0.14 * gauss(u, uDip + 0.11, 0.06)
                       - 0.09 * gauss(u, uPip, 0.032) - 0.08 * gauss(u, uDip, 0.028);
        const ryPalmar = baseR * 0.88 * padBelly * tipDome;

        function fWeights(isDorsal) {
          const shift = isDorsal ? 0.036 : -0.016;
          const uEff = u - shift;
          if (uEff < 0.02) return [[1, 0.30], [bMcp, 0.70]];
          if (uEff < uPip - 0.048) return [[bMcp, 1.0]];
          if (uEff < uPip + 0.048) {
            const t = smoothstep(uPip - 0.048, uPip + 0.048, uEff);
            return [[bMcp, 1 - t], [bPip, t]];
          }
          if (uEff < uDip - 0.042) return [[bPip, 1.0]];
          if (uEff < uDip + 0.042) {
            const t = smoothstep(uDip - 0.042, uDip + 0.042, uEff);
            return [[bPip, 1 - t], [bDip, t]];
          }
          return [[bDip, 1.0]];
        }

        const localPts = [
          [-rx * 0.74, -ryPalmar],
          [-rx * 1.04, -ryPalmar * 0.05],
          [-rx * 0.76, +ryDorsal],
          [+rx * 0.76, +ryDorsal],
          [+rx * 1.04, -ryPalmar * 0.05],
          [+rx * 0.74, -ryPalmar]
        ];
        const nextLoop = new Array(6);
        for (let k = 0; k < 6; k++) {
          const lx = localPts[k][0], ly = localPts[k][1];
          const wx = cx + cosY * lx, wy = cy + ly, wz = cz + sinY * lx;
          const isDorsal = (k === 2 || k === 3);
          const isPalmar = (k === 0 || k === 5);
          const innerSide = (k === 1 && fIdx > 0) || (k === 4 && fIdx < 3);
          let ao = innerSide ? (0.60 + 0.16 * u) : 0.96;
          if (isPalmar) {
            ao *= 0.68; // palmar contact shadow against gripped pen & palm!
            if (Math.abs(u - uPip) < 0.055 || Math.abs(u - uDip) < 0.05) ao *= 0.74;
          }
          nextLoop[k] = addVert([wx, wy, wz], ao, fWeights(isDorsal));
        }
        for (let k = 0; k < 6; k++) {
          addQuad(prevLoop[k], prevLoop[(k + 1) % 6], nextLoop[(k + 1) % 6], nextLoop[k]);
        }
        prevLoop = nextLoop;
      }
      addQuad(prevLoop[0], prevLoop[1], prevLoop[4], prevLoop[5]);
      addQuad(prevLoop[1], prevLoop[2], prevLoop[3], prevLoop[4]);
    }

    // Extrude Thumb
    {
      let prevThumb = [
        grid[3][0][0], grid[3][1][0], grid[3][2][0],
        grid[4][2][0], grid[4][1][0], grid[4][0][0]
      ];
      const dir = REST_LANDMARKS.thumb.dir;
      const dorsalRef = new THREE.Vector3(-0.34, 0.90, 0.27).normalize();
      const sideAxis = new THREE.Vector3().crossVectors(dorsalRef, dir).normalize();
      const upAxis = new THREE.Vector3().crossVectors(dir, sideAxis).normalize();

      const [tL1, tL2, tL3] = THUMB_SPEC.lengths;
      const totTL = tL1 + tL2 + tL3;
      const uMcp = tL1 / totTL, uIp = (tL1 + tL2) / totTL;
      const [bCmc, bTmcp, bTip] = THUMB_SPEC.bones;
      const tFracs = [0.14, 0.33, 0.45, 0.61, 0.73, 0.88, 1.00];

      for (let r = 0; r < tFracs.length; r++) {
        const u = tFracs[r];
        const dist = u * totTL;
        const cx = THUMB_SPEC.cmc[0] + dir.x * dist;
        const cy = THUMB_SPEC.cmc[1] + dir.y * dist;
        const cz = THUMB_SPEC.cmc[2] + dir.z * dist;

        let baseR;
        if (u < uMcp) baseR = THUMB_SPEC.radii[0] + (THUMB_SPEC.radii[1] - THUMB_SPEC.radii[0]) * (u / uMcp);
        else if (u < uIp) baseR = THUMB_SPEC.radii[1] + (THUMB_SPEC.radii[2] - THUMB_SPEC.radii[1]) * ((u - uMcp) / (uIp - uMcp));
        else baseR = THUMB_SPEC.radii[2] + (THUMB_SPEC.radii[3] - THUMB_SPEC.radii[2]) * ((u - uIp) / (1 - uIp));

        const cond = 1.0 + 0.085 * gauss(u, uMcp, 0.06) + 0.085 * gauss(u, uIp, 0.055);
        const dome = (r === tFracs.length - 1) ? 0.58 : ((r === tFracs.length - 2) ? 0.90 : 1.0);
        const rs = baseR * cond * dome;
        const rUp = baseR * 0.82 * dome;
        const rPad = baseR * (0.90 + 0.15 * gauss(u, 0.85, 0.08)) * dome;

        function tWeights(isDorsal) {
          const uEff = u - (isDorsal ? 0.032 : -0.015);
          if (uEff < uMcp - 0.055) return [[bCmc, 1.0]];
          if (uEff < uMcp + 0.055) {
            const t = smoothstep(uMcp - 0.055, uMcp + 0.055, uEff);
            return [[bCmc, 1 - t], [bTmcp, t]];
          }
          if (uEff < uIp - 0.050) return [[bTmcp, 1.0]];
          if (uEff < uIp + 0.050) {
            const t = smoothstep(uIp - 0.050, uIp + 0.050, uEff);
            return [[bTmcp, 1 - t], [bTip, t]];
          }
          return [[bTip, 1.0]];
        }

        const ringOffsets = [
          [+rs * 0.76, -rPad],
          [+rs * 1.05, -rPad * 0.05],
          [+rs * 0.76, +rUp],
          [-rs * 0.76, +rUp],
          [-rs * 1.05, -rPad * 0.05],
          [-rs * 0.76, -rPad]
        ];
        const nextLoop = new Array(6);
        for (let k = 0; k < 6; k++) {
          const sOff = ringOffsets[k][0], uOff = ringOffsets[k][1];
          const wx = cx + sideAxis.x * sOff + upAxis.x * uOff;
          const wy = cy + sideAxis.y * sOff + upAxis.y * uOff;
          const wz = cz + sideAxis.z * sOff + upAxis.z * uOff;
          const isDorsal = (k === 2 || k === 3);
          const isPalmar = (k === 0 || k === 5);
          let ao = (k === 4 || k === 5) ? (u < 0.42 ? 0.64 : 0.78) : 0.98;
          if (isPalmar) ao *= 0.80;
          nextLoop[k] = addVert([wx, wy, wz], ao, tWeights(isDorsal));
        }
        for (let k = 0; k < 6; k++) {
          addQuad(prevThumb[k], prevThumb[(k + 1) % 6], nextLoop[(k + 1) % 6], nextLoop[k]);
        }
        prevThumb = nextLoop;
      }
      addQuad(prevThumb[0], prevThumb[1], prevThumb[4], prevThumb[5]);
      addQuad(prevThumb[1], prevThumb[2], prevThumb[3], prevThumb[4]);
    }

    return { verts, quads };
  }

  function sculptSubdividedHand(sub) {
    const V = sub.verts.length;
    const normals = Array.from({ length: V }, () => [0, 0, 0]);
    for (let f = 0; f < sub.quads.length; f++) {
      const [a, b, c, d] = sub.quads[f];
      const pa = sub.verts[a].p, pb = sub.verts[b].p, pc = sub.verts[c].p, pd = sub.verts[d].p;
      const ux = pc[0] - pa[0], uy = pc[1] - pa[1], uz = pc[2] - pa[2];
      const vx = pd[0] - pb[0], vy = pd[1] - pb[1], vz = pd[2] - pb[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      normals[a][0] += nx; normals[a][1] += ny; normals[a][2] += nz;
      normals[b][0] += nx; normals[b][1] += ny; normals[b][2] += nz;
      normals[c][0] += nx; normals[c][1] += ny; normals[c][2] += nz;
      normals[d][0] += nx; normals[d][1] += ny; normals[d][2] += nz;
    }

    for (let i = 0; i < V; i++) {
      const vt = sub.verts[i];
      const p = vt.p;
      const nl = Math.hypot(normals[i][0], normals[i][1], normals[i][2]) || 1;
      const nx = normals[i][0] / nl, ny = normals[i][1] / nl, nz = normals[i][2] / nl;
      vt.n = [nx, ny, nz];

      let disp = 0.0;
      const dorsalMask = clamp01((ny - 0.12) / 0.65);
      const palmarMask = clamp01((-ny - 0.12) / 0.65);

      if (dorsalMask > 0.001) {
        for (let f = 0; f < REST_LANDMARKS.fingers.length; f++) {
          const fl = REST_LANDMARKS.fingers[f];
          const kPeak = gauss2(p[0], p[2], fl.mcp[0], fl.mcp[2] + 0.0045, 0.0066, 0.0082);
          disp += kPeak * 0.0024 * dorsalMask;

          const wx0 = fl.mcp[0] * 0.24, wz0 = 0.008;
          const sd = segDistSq2D(p[0], p[2], wx0, wz0, fl.mcp[0], fl.mcp[2] + 0.003);
          const tendonBell = Math.exp(-sd.d2 / (0.0022 * 0.0022)) * smoothstep(0.05, 0.30, sd.t) * (1.0 - 0.15 * sd.t);
          disp += tendonBell * 0.00085 * dorsalMask;

          const pipPeak = gauss2(p[0], p[2], fl.pip[0], fl.pip[2], 0.0052, 0.0048);
          const dipPeak = gauss2(p[0], p[2], fl.dip[0], fl.dip[2], 0.0044, 0.0040);
          disp += (pipPeak * 0.00095 + dipPeak * 0.00060) * dorsalMask;

          const nailCx = (fl.dip[0] * 0.30 + fl.tip[0] * 0.70);
          const nailCz = (fl.dip[2] * 0.30 + fl.tip[2] * 0.70);
          const nailW = fl.spec.radii[3] * 0.74;
          const nailL = fl.spec.lengths[2] * 0.34;
          const rN = Math.hypot((p[0] - nailCx) / nailW, (p[2] - nailCz) / nailL);
          if (rN < 1.35) {
            const bed = smoothstep(1.05, 0.72, rN);
            const fold = gauss(rN, 1.04, 0.14) * clamp01((p[2] - nailCz + nailL * 0.4) / nailL);
            disp += (-0.00055 * bed + 0.00032 * fold) * dorsalMask;
            if (fold > 0.25) vt.ao *= (1.0 - 0.16 * fold);
          }
        }

        for (let f = 0; f < 3; f++) {
          const mA = REST_LANDMARKS.fingers[f].mcp, mB = REST_LANDMARKS.fingers[f + 1].mcp;
          const vx = 0.5 * (mA[0] + mB[0]), vz = 0.5 * (mA[2] + mB[2]) + 0.003;
          const val = gauss2(p[0], p[2], vx, vz, 0.0042, 0.012);
          disp -= val * 0.0014 * dorsalMask;
          vt.ao *= (1.0 - val * 0.18 * dorsalMask);
        }

        // First Dorsal Interosseous (虎口肌肉饱满鼓起)
        const fdi = gauss2(p[0], p[2], -0.0355, -0.049, 0.0105, 0.0165);
        disp += fdi * 0.0026 * clamp01((ny + 0.25) / 0.8);

        // Ulnar Styloid Process (尺骨茎突)
        const styloid = gauss2(p[0], p[2], 0.0255, 0.020, 0.0060, 0.0075);
        disp += styloid * 0.0022 * dorsalMask;

        // Dorsal veins subtle 3D relief
        const v1 = segDistSq2D(p[0], p[2], -0.011, 0.018, -0.019, -0.056);
        const v2 = segDistSq2D(p[0], p[2],  0.009, 0.022,  0.001, -0.058);
        const v3 = segDistSq2D(p[0], p[2],  0.009, 0.015,  0.017, -0.052);
        const veinH = Math.exp(-v1.d2 / (0.0014 * 0.0014)) + Math.exp(-v2.d2 / (0.0015 * 0.0015)) + Math.exp(-v3.d2 / (0.0013 * 0.0013));
        disp += Math.min(1.0, veinH) * 0.00038 * dorsalMask;
      }

      if (palmarMask > 0.001) {
        for (let f = 0; f < REST_LANDMARKS.fingers.length; f++) {
          const fl = REST_LANDMARKS.fingers[f];
          const gMcp = gauss2(p[0], p[2], fl.mcp[0], fl.mcp[2] - 0.004, 0.0085, 0.0022);
          const gPip = gauss2(p[0], p[2], fl.pip[0], fl.pip[2], 0.0075, 0.0018);
          const gDip = gauss2(p[0], p[2], fl.dip[0], fl.dip[2], 0.0065, 0.0016);
          const groove = (gMcp + gPip + gDip) * palmarMask;
          disp -= groove * 0.00075;
          vt.ao *= (1.0 - Math.min(0.32, groove * 0.26));
        }
      }

      p[0] += nx * disp;
      p[1] += ny * disp;
      p[2] += nz * disp;
    }

    // Recompute crisp post-sculpt rest-pose normals!
    const n2 = Array.from({ length: V }, () => [0, 0, 0]);
    for (let f = 0; f < sub.quads.length; f++) {
      const [a, b, c, d] = sub.quads[f];
      const pa = sub.verts[a].p, pb = sub.verts[b].p, pc = sub.verts[c].p, pd = sub.verts[d].p;
      const ux = pc[0] - pa[0], uy = pc[1] - pa[1], uz = pc[2] - pa[2];
      const vx = pd[0] - pb[0], vy = pd[1] - pb[1], vz = pd[2] - pb[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      n2[a][0] += nx; n2[a][1] += ny; n2[a][2] += nz;
      n2[b][0] += nx; n2[b][1] += ny; n2[b][2] += nz;
      n2[c][0] += nx; n2[c][1] += ny; n2[c][2] += nz;
      n2[d][0] += nx; n2[d][1] += ny; n2[d][2] += nz;
    }
    for (let i = 0; i < V; i++) {
      const nl = Math.hypot(n2[i][0], n2[i][1], n2[i][2]) || 1;
      sub.verts[i].n = [n2[i][0] / nl, n2[i][1] / nl, n2[i][2] / nl];
    }
  }

  // Build BufferGeometry with `aRestPos` & `aRestNrm` attributes (Always in canonical right-hand rest space so 3D shader landmarks match both hands 100% seamlessly!)
  function buildHandBufferGeometry(sub, isRight) {
    const sgn = isRight ? 1 : -1;
    const V = sub.verts.length;
    const positions = new Float32Array(V * 3);
    const restPos   = new Float32Array(V * 3);
    const restNrm   = new Float32Array(V * 3);
    const colors    = new Float32Array(V * 3);
    const skinIdx   = new Uint16Array(V * 4);
    const skinWgt   = new Float32Array(V * 4);

    for (let i = 0; i < V; i++) {
      const vt = sub.verts[i];
      positions[i * 3]     = vt.p[0] * sgn;
      positions[i * 3 + 1] = vt.p[1];
      positions[i * 3 + 2] = vt.p[2];

      // Canonical right-hand rest coordinates for 3D procedural dermal shader (zero UV seams anywhere!)
      restPos[i * 3]     = vt.p[0];
      restPos[i * 3 + 1] = vt.p[1];
      restPos[i * 3 + 2] = vt.p[2];

      restNrm[i * 3]     = vt.n[0];
      restNrm[i * 3 + 1] = vt.n[1];
      restNrm[i * 3 + 2] = vt.n[2];

      const ao = clamp(vt.ao, 0.22, 1.0);
      colors[i * 3]     = Math.pow(ao, 0.78);
      colors[i * 3 + 1] = Math.pow(ao, 0.96);
      colors[i * 3 + 2] = Math.pow(ao, 1.06);

      const pairs = [];
      for (let b = 0; b < NUM_BONES; b++) {
        if (vt.w[b] > 0.0005) pairs.push([b, vt.w[b]]);
      }
      pairs.sort((a, b) => b[1] - a[1]);
      while (pairs.length < 4) pairs.push([0, 0]);
      const sum4 = (pairs[0][1] + pairs[1][1] + pairs[2][1] + pairs[3][1]) || 1;
      skinIdx[i * 4]     = pairs[0][0];
      skinIdx[i * 4 + 1] = pairs[1][0];
      skinIdx[i * 4 + 2] = pairs[2][0];
      skinIdx[i * 4 + 3] = pairs[3][0];
      skinWgt[i * 4]     = pairs[0][1] / sum4;
      skinWgt[i * 4 + 1] = pairs[1][1] / sum4;
      skinWgt[i * 4 + 2] = pairs[2][1] / sum4;
      skinWgt[i * 4 + 3] = pairs[3][1] / sum4;
    }

    const indices = [];
    for (let f = 0; f < sub.quads.length; f++) {
      const [i0, i1, i2, i3] = sub.quads[f];
      if (isRight) indices.push(i0, i1, i2, i0, i2, i3);
      else indices.push(i0, i2, i1, i0, i3, i2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aRestPos', new THREE.BufferAttribute(restPos, 3));
    geo.setAttribute('aRestNrm', new THREE.BufferAttribute(restNrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWgt, 4));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildSkinnedFingernailsGeometry(isRight) {
    const sgn = isRight ? 1 : -1;
    const positions = [], uvs = [], skinIndices = [], skinWeights = [], indices = [];
    const rows = 7, cols = 7;

    function addNailPlate(pStart, pEnd, upVec, sideVec, width, length, boneId) {
      const baseV = positions.length / 3;
      const fwd = new THREE.Vector3().subVectors(pEnd, pStart).normalize();
      for (let r = 0; r < rows; r++) {
        const vr = r / (rows - 1);
        const taperW = width * (0.82 + 0.22 * Math.sin(vr * Math.PI * 0.78));
        const zAlong = (vr - 0.5) * length;
        for (let c = 0; c < cols; c++) {
          const uc = (c / (cols - 1)) * 2.0 - 1.0;
          const archH = (1.0 - uc * uc * 0.82) * width * 0.26 + Math.sin(vr * Math.PI) * 0.00022;
          const cx = 0.5 * (pStart.x + pEnd.x) + fwd.x * zAlong + sideVec.x * (uc * taperW) + upVec.x * archH;
          const cy = 0.5 * (pStart.y + pEnd.y) + fwd.y * zAlong + sideVec.y * (uc * taperW) + upVec.y * archH;
          const cz = 0.5 * (pStart.z + pEnd.z) + fwd.z * zAlong + sideVec.z * (uc * taperW) + upVec.z * archH;
          positions.push(cx * sgn, cy, cz);
          uvs.push(c / (cols - 1), vr);
          skinIndices.push(boneId, 0, 0, 0);
          skinWeights.push(1, 0, 0, 0);
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = baseV + r * cols + c, b = a + 1, d = a + cols, e = d + 1;
          if (isRight) indices.push(a, e, b, a, d, e);
          else indices.push(a, b, e, a, e, d);
        }
      }
    }

    for (let f = 0; f < REST_LANDMARKS.fingers.length; f++) {
      const fl = REST_LANDMARKS.fingers[f];
      const fs = fl.spec;
      const up = new THREE.Vector3(0, 1, 0);
      const fwd = new THREE.Vector3(fl.dirX, -0.02, fl.dirZ).normalize();
      const side = new THREE.Vector3().crossVectors(fwd, up).normalize();
      const pDip = new THREE.Vector3(fl.dip[0], fl.dip[1] + fs.radii[2] * 0.54, fl.dip[2]);
      const pTip = new THREE.Vector3(fl.tip[0], fl.tip[1] + fs.radii[3] * 0.44, fl.tip[2]);
      addNailPlate(
        new THREE.Vector3().lerpVectors(pDip, pTip, 0.18),
        new THREE.Vector3().lerpVectors(pDip, pTip, 0.78),
        up, side, fs.radii[3] * 0.68, fs.lengths[2] * 0.56, fs.bones[2]
      );
    }

    {
      const th = REST_LANDMARKS.thumb;
      const dorsalRef = new THREE.Vector3(-0.34, 0.90, 0.27).normalize();
      const sideAxis = new THREE.Vector3().crossVectors(dorsalRef, th.dir).normalize();
      const upAxis = new THREE.Vector3().crossVectors(th.dir, sideAxis).normalize();
      const pIp = new THREE.Vector3(th.ip[0], th.ip[1], th.ip[2]).addScaledVector(upAxis, THUMB_SPEC.radii[2] * 0.52);
      const pTp = new THREE.Vector3(th.tip[0], th.tip[1], th.tip[2]).addScaledVector(upAxis, THUMB_SPEC.radii[3] * 0.42);
      addNailPlate(
        new THREE.Vector3().lerpVectors(pIp, pTp, 0.18),
        new THREE.Vector3().lerpVectors(pIp, pTp, 0.77),
        upAxis, sideAxis.clone().negate(), THUMB_SPEC.radii[3] * 0.70, THUMB_SPEC.lengths[2] * 0.54, THUMB_SPEC.bones[2]
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createHandSkeleton(isRight) {
    const sgn = isRight ? 1 : -1;
    const bones = new Array(NUM_BONES);
    for (let i = 0; i < NUM_BONES; i++) bones[i] = new THREE.Bone();

    const restPos = new Array(NUM_BONES);
    restPos[0] = [0, 0, 0.034];
    restPos[1] = [0, 0, 0.004];

    const th = REST_LANDMARKS.thumb;
    restPos[2] = [th.cmc[0] * sgn, th.cmc[1], th.cmc[2]];
    restPos[3] = [th.mcp[0] * sgn, th.mcp[1], th.mcp[2]];
    restPos[4] = [th.ip[0] * sgn, th.ip[1], th.ip[2]];

    for (let f = 0; f < 4; f++) {
      const fl = REST_LANDMARKS.fingers[f];
      const [b0, b1, b2] = fl.spec.bones;
      restPos[b0] = [fl.mcp[0] * sgn, fl.mcp[1] - 0.0022, fl.mcp[2] + 0.0025];
      restPos[b1] = [fl.pip[0] * sgn, fl.pip[1] - 0.0008, fl.pip[2]];
      restPos[b2] = [fl.dip[0] * sgn, fl.dip[1] - 0.0005, fl.dip[2]];
    }

    const parents = [-1, 0,  1, 2, 3,  1, 5, 6,  1, 8, 9,  1, 11, 12,  1, 14, 15];
    for (let i = 0; i < NUM_BONES; i++) {
      const p = parents[i];
      if (p === -1) {
        bones[i].position.set(restPos[i][0], restPos[i][1], restPos[i][2]);
      } else {
        bones[i].position.set(
          restPos[i][0] - restPos[p][0],
          restPos[i][1] - restPos[p][1],
          restPos[i][2] - restPos[p][2]
        );
        bones[p].add(bones[i]);
      }
    }
    bones[0].updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    return { bones, skeleton };
  }

  function makeKeratinNailTextures() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 128, 0, 0);
    g.addColorStop(0.00, '#8d726b');
    g.addColorStop(0.18, '#a68880');
    g.addColorStop(0.76, '#9f827a');
    g.addColorStop(0.85, '#bfb1a6');
    g.addColorStop(1.00, '#b7a99e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(216, 206, 200, 0.38)';
    ctx.beginPath();
    ctx.ellipse(64, 118, 30, 15, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    const sg = ctx.createLinearGradient(0, 0, 128, 0);
    sg.addColorStop(0.00, 'rgba(42, 24, 20, 0.42)');
    sg.addColorStop(0.18, 'rgba(0,0,0,0)');
    sg.addColorStop(0.82, 'rgba(0,0,0,0)');
    sg.addColorStop(1.00, 'rgba(42, 24, 20, 0.42)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 128, 128);
    const map = new THREE.CanvasTexture(c);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = maxAniso;
    return map;
  }

  // --------------------------------------------------------------------------
  // 3. SEAMLESS 3D PROCEDURAL HUMAN DERMAL SHADER (`skinning: true`!)
  //    Evaluates sub-millimeter skin pores, subtle Langer micro-mesh, fine joint
  //    knuckle folds, palmar lines, dorsal veins, and dermal subsurface wrap
  //    directly in 3D rest-pose coordinates `vRestPos` — ZERO UV SEAMS!
  // --------------------------------------------------------------------------
  const rawCage = buildRightHandManifoldCage();
  const subHand = catmullClarkSubdivide(rawCage, 2);
  sculptSubdividedHand(subHand);

  // Format exact joint vec3 table for GLSL shader
  function glslVec2(x, z) { return `vec2(${x.toFixed(5)}, ${z.toFixed(5)})`; }
  const fL = REST_LANDMARKS.fingers;
  const thL = REST_LANDMARKS.thumb;

  const skinBaseColor = new THREE.Color(0xb2907e);
  if (skinBaseColor.convertSRGBToLinear) skinBaseColor.convertSRGBToLinear();
  else skinBaseColor.setRGB(Math.pow(0.698, 2.2), Math.pow(0.565, 2.2), Math.pow(0.494, 2.2));

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinBaseColor,
    roughness: 0.60,
    metalness: 0.01,
    vertexColors: true,
    skinning: true,
    envMapIntensity: 0.08
  });
  skinMat.extensions = { derivatives: true };

  skinMat.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec3 aRestPos;
         attribute vec3 aRestNrm;
         varying vec3 vRestPos;
         varying vec3 vRestNrm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vRestPos = aRestPos;
         vRestNrm = aRestNrm;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vRestPos;
         varying vec3 vRestNrm;

         float skinHash3(vec3 p) {
           p = fract(p * vec3(443.8975, 397.2973, 491.1871));
           p += dot(p.zxy, p.yxz + 19.19);
           return fract(p.x * p.y * p.z);
         }
         // Quintic C2-continuous 3D gradient-smooth value noise (zero derivative jumps across cell boundaries!)
         float skinNoise3(vec3 p) {
           vec3 i = floor(p);
           vec3 f = fract(p);
           vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
           float n000 = skinHash3(i);
           float n100 = skinHash3(i + vec3(1.0, 0.0, 0.0));
           float n010 = skinHash3(i + vec3(0.0, 1.0, 0.0));
           float n110 = skinHash3(i + vec3(1.0, 1.0, 0.0));
           float n001 = skinHash3(i + vec3(0.0, 0.0, 1.0));
           float n101 = skinHash3(i + vec3(1.0, 0.0, 1.0));
           float n011 = skinHash3(i + vec3(0.0, 1.0, 1.0));
           float n111 = skinHash3(i + vec3(1.0, 1.0, 1.0));
           return mix(
             mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
             mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
             u.z
           );
         }
         // Smooth band-limited Langer rhomboid skin micro-furrows (C2 smooth, zero Voronoi cusp aliasing!)
         float skinDermalMicro(vec3 rp, float microFade) {
           if (microFade <= 0.001) return 0.0;
           float n1 = skinNoise3(rp * 620.0);
           float n2 = skinNoise3(rp * 1180.0 + vec3(13.7, 29.1, 7.4));
           // Crossed soft dermal Langer lines in 3D
           float lA = sin(rp.x * 1150.0 + rp.z * 880.0 + n1 * 2.4);
           float lB = sin(rp.x * 1150.0 - rp.z * 880.0 + rp.y * 650.0 + n2 * 2.4);
           float sulci = (1.0 - abs(lA)) * 0.45 + (1.0 - abs(lB)) * 0.45;
           return (n1 * 0.35 + n2 * 0.25 - sulci * 0.42) * microFade;
         }
         float segDist2(vec2 p, vec2 a, vec2 b) {
           vec2 v = b - a, w = p - a;
           float t = clamp(dot(w, v) / max(1e-8, dot(v, v)), 0.0, 1.0);
           vec2 d = p - (a + v * t);
           return dot(d, d);
         }
         float knuckleEllipticalFolds(vec2 p, vec2 c, vec2 radii, float freq, float foldFade) {
           vec2 d = (p - c) / radii;
           float r2 = dot(d, d);
           if (r2 > 2.4) return 0.0;
           float env = exp(-0.95 * r2) * foldFade;
           float arcZ = (p.y - c.y) + 8.5 * (p.x - c.x) * (p.x - c.x);
           float w1 = sin(arcZ * freq + sin(p.x * 460.0) * 0.55);
           float w2 = sin(sqrt(max(1e-6, d.x * d.x * 0.32 + d.y * d.y)) * (freq * 0.0095));
           float fold = pow(clamp(-(0.70 * w1 + 0.30 * w2), 0.0, 1.0), 2.0);
           return fold * env;
         }

         void evalAnatomicalSkin(vec3 rp, vec3 rn, out float hOut, out vec3 tintMul, out float roughDelta) {
           vec2 xz = rp.xz;
           float dorsal = smoothstep(-0.10, 0.36, rn.y);
           float palmar = smoothstep(-0.10, 0.36, -rn.y);

           // Automatic Nyquist pixel-footprint anti-aliasing filter!
           float fw = length(fwidth(rp));
           float microFade = 1.0 - smoothstep(0.00035, 0.00125, fw);
           float foldFade  = 1.0 - smoothstep(0.00090, 0.00260, fw);

           float micro = skinDermalMicro(rp, microFade);
           float mottle = (skinNoise3(rp * 85.0) - 0.5) * 0.085 + (skinNoise3(rp * 230.0) - 0.5) * 0.045;

           float h = micro * 0.000095;
           vec3 col = vec3(1.0 + mottle, 1.0 + mottle * 0.78, 1.0 + mottle * 0.68);
           col = mix(col, col * vec3(1.06, 0.97, 0.95), palmar);
           float rDelta = -micro * 0.09;

           // Wrist transverse flexion folds (腕横纹)
           float wristEnv = exp(-pow((rp.z - 0.006) / 0.011, 2.0)) * foldFade;
           if (wristEnv > 0.01) {
             float wf = pow(clamp(-sin((rp.z - 0.006) * 1280.0 + sin(rp.x * 190.0) * 0.8), 0.0, 1.0), 2.2) * wristEnv;
             float ampW = mix(0.16, 0.92, palmar);
             h -= wf * 0.00022 * ampW;
             col *= (1.0 - wf * 0.14 * ampW);
             rDelta += wf * 0.16 * ampW;
           }

           if (dorsal > 0.01) {
             float kFold = 0.0;
             float kFlush = 0.0;
             float kBoneCrown = 0.0;

             vec2 mcp0 = ${glslVec2(fL[0].mcp[0], fL[0].mcp[2] + 0.002)};
             vec2 mcp1 = ${glslVec2(fL[1].mcp[0], fL[1].mcp[2] + 0.002)};
             vec2 mcp2 = ${glslVec2(fL[2].mcp[0], fL[2].mcp[2] + 0.002)};
             vec2 mcp3 = ${glslVec2(fL[3].mcp[0], fL[3].mcp[2] + 0.002)};
             kFold += knuckleEllipticalFolds(xz, mcp0, vec2(0.0085, 0.0090), 1550.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, mcp1, vec2(0.0088, 0.0092), 1550.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, mcp2, vec2(0.0084, 0.0090), 1550.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, mcp3, vec2(0.0078, 0.0084), 1550.0, foldFade) * 0.85;

             kBoneCrown += exp(-dot((xz - mcp0)/0.0068, (xz - mcp0)/0.0068))
                         + exp(-dot((xz - mcp1)/0.0072, (xz - mcp1)/0.0072))
                         + exp(-dot((xz - mcp2)/0.0066, (xz - mcp2)/0.0066))
                         + exp(-dot((xz - mcp3)/0.0060, (xz - mcp3)/0.0060));

             vec2 pip0 = ${glslVec2(fL[0].pip[0], fL[0].pip[2])};
             vec2 pip1 = ${glslVec2(fL[1].pip[0], fL[1].pip[2])};
             vec2 pip2 = ${glslVec2(fL[2].pip[0], fL[2].pip[2])};
             vec2 pip3 = ${glslVec2(fL[3].pip[0], fL[3].pip[2])};
             kFold += knuckleEllipticalFolds(xz, pip0, vec2(0.0072, 0.0074), 1850.0, foldFade) * 1.10;
             kFold += knuckleEllipticalFolds(xz, pip1, vec2(0.0076, 0.0076), 1850.0, foldFade) * 1.10;
             kFold += knuckleEllipticalFolds(xz, pip2, vec2(0.0070, 0.0072), 1850.0, foldFade) * 1.10;
             kFold += knuckleEllipticalFolds(xz, pip3, vec2(0.0062, 0.0065), 1850.0, foldFade) * 1.10;

             kFlush += exp(-dot((xz - pip0)/0.0095, (xz - pip0)/0.0095))
                     + exp(-dot((xz - pip1)/0.0098, (xz - pip1)/0.0098))
                     + exp(-dot((xz - pip2)/0.0092, (xz - pip2)/0.0092))
                     + exp(-dot((xz - pip3)/0.0084, (xz - pip3)/0.0084));

             vec2 dip0 = ${glslVec2(fL[0].dip[0], fL[0].dip[2])};
             vec2 dip1 = ${glslVec2(fL[1].dip[0], fL[1].dip[2])};
             vec2 dip2 = ${glslVec2(fL[2].dip[0], fL[2].dip[2])};
             vec2 dip3 = ${glslVec2(fL[3].dip[0], fL[3].dip[2])};
             kFold += knuckleEllipticalFolds(xz, dip0, vec2(0.0058, 0.0052), 2050.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, dip1, vec2(0.0060, 0.0054), 2050.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, dip2, vec2(0.0056, 0.0052), 2050.0, foldFade) * 0.85;
             kFold += knuckleEllipticalFolds(xz, dip3, vec2(0.0050, 0.0048), 2050.0, foldFade) * 0.85;

             vec2 tDir = normalize(vec2(${thL.dir.x.toFixed(5)}, ${thL.dir.z.toFixed(5)}));
             vec2 tPerp = vec2(-tDir.y, tDir.x);
             vec2 tmcpC = ${glslVec2(thL.mcp[0], thL.mcp[2])};
             vec2 tipC  = ${glslVec2(thL.ip[0],  thL.ip[2])};
             vec2 dtM = vec2(dot(xz - tmcpC, tPerp), dot(xz - tmcpC, tDir));
             vec2 dtI = vec2(dot(xz - tipC,  tPerp), dot(xz - tipC,  tDir));
             kFold += knuckleEllipticalFolds(dtM, vec2(0.0), vec2(0.0092, 0.0080), 1750.0, foldFade) * 0.95;
             kFold += knuckleEllipticalFolds(dtI, vec2(0.0), vec2(0.0082, 0.0074), 1950.0, foldFade) * 1.15;
             kFlush += exp(-dot(dtI / 0.010, dtI / 0.010));

             // 虎口 parallel compression skin creases (parallel to thumb-index web edge)
             float hkEnv = exp(-pow((xz.x - (-0.035)) / 0.012, 2.0) - pow((xz.y - (-0.055)) / 0.016, 2.0)) * foldFade;
             if (hkEnv > 0.01) {
               float hkCoord = (xz.x * 0.76 - xz.y * 0.65);
               float hkFold = pow(clamp(-sin(hkCoord * 1350.0 + sin(xz.y * 260.0) * 0.6), 0.0, 1.0), 2.1) * hkEnv;
               kFold += hkFold * 0.80;
             }

             kFold = clamp(kFold, 0.0, 1.3) * dorsal;
             h -= kFold * 0.00026;
             col *= mix(vec3(1.0), vec3(0.76, 0.67, 0.65), clamp(kFold * 0.85, 0.0, 1.0));
             rDelta += kFold * 0.20;

             // Taut pale skin stretched over clenched MCP knuckle bone crowns + cold-night reddish capillary flush around joints
             float crown = clamp(kBoneCrown, 0.0, 1.0) * dorsal;
             col = mix(col, col * vec3(1.07, 1.05, 1.02), crown * 0.55);
             rDelta -= crown * 0.14;

             float fls = clamp(kFlush, 0.0, 1.0) * dorsal;
             col *= vec3(1.0 + fls * 0.11, 1.0 - fls * 0.055, 1.0 - fls * 0.050);

             // Subcutaneous bluish-teal dorsal veins
             float vd1 = segDist2(xz, vec2(-0.011, 0.018), vec2(-0.019, -0.056));
             float vd2 = segDist2(xz, vec2( 0.009, 0.022), vec2( 0.001, -0.058));
             float vd3 = segDist2(xz, vec2( 0.009, 0.015), vec2( 0.017, -0.052));
             float vTint = clamp(exp(-vd1 / 0.000010) + exp(-vd2 / 0.000011) + exp(-vd3 / 0.000009), 0.0, 1.0) * dorsal;
             col *= vec3(1.0 - vTint * 0.11, 1.0 - vTint * 0.035, 1.0 + vTint * 0.045);
           }

           if (palmar > 0.01) {
             float fRidge = sin((xz.x * 1850.0 + sin(xz.y * 320.0) * 2.4) + xz.y * 1250.0) * microFade;
             h += fRidge * 0.000045 * palmar;

             float dLife  = segDist2(xz, vec2(-0.027, -0.066), vec2(-0.005, -0.013));
             float dHead  = segDist2(xz, vec2(-0.028, -0.066), vec2( 0.023, -0.047));
             float dHeart = segDist2(xz, vec2( 0.034, -0.068), vec2(-0.014, -0.073));
             float mLine = clamp(exp(-dLife / 0.0000025) + exp(-dHead / 0.0000022) + exp(-dHeart / 0.0000025), 0.0, 1.0) * palmar * foldFade;

             float pJoint = 0.0;
             pJoint += exp(-pow((xz.y - (-0.086)) / 0.0024, 2.0)) * step(-0.038, xz.x) * step(xz.x, 0.035);
             pJoint += exp(-dot((xz - ${glslVec2(fL[0].pip[0], fL[0].pip[2])}) / vec2(0.008, 0.0024), (xz - ${glslVec2(fL[0].pip[0], fL[0].pip[2])}) / vec2(0.008, 0.0024)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[1].pip[0], fL[1].pip[2])}) / vec2(0.008, 0.0024), (xz - ${glslVec2(fL[1].pip[0], fL[1].pip[2])}) / vec2(0.008, 0.0024)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[2].pip[0], fL[2].pip[2])}) / vec2(0.008, 0.0024), (xz - ${glslVec2(fL[2].pip[0], fL[2].pip[2])}) / vec2(0.008, 0.0024)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[3].pip[0], fL[3].pip[2])}) / vec2(0.007, 0.0022), (xz - ${glslVec2(fL[3].pip[0], fL[3].pip[2])}) / vec2(0.007, 0.0022)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[0].dip[0], fL[0].dip[2])}) / vec2(0.007, 0.0020), (xz - ${glslVec2(fL[0].dip[0], fL[0].dip[2])}) / vec2(0.007, 0.0020)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[1].dip[0], fL[1].dip[2])}) / vec2(0.007, 0.0020), (xz - ${glslVec2(fL[1].dip[0], fL[1].dip[2])}) / vec2(0.007, 0.0020)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[2].dip[0], fL[2].dip[2])}) / vec2(0.007, 0.0020), (xz - ${glslVec2(fL[2].dip[0], fL[2].dip[2])}) / vec2(0.007, 0.0020)));
             pJoint += exp(-dot((xz - ${glslVec2(fL[3].dip[0], fL[3].dip[2])}) / vec2(0.006, 0.0020), (xz - ${glslVec2(fL[3].dip[0], fL[3].dip[2])}) / vec2(0.006, 0.0020)));

             float totP = clamp(mLine + clamp(pJoint, 0.0, 1.0) * palmar * foldFade * 0.90, 0.0, 1.25);
             h -= totP * 0.00034;
             col *= mix(vec3(1.0), vec3(0.68, 0.58, 0.56), clamp(totP, 0.0, 1.0));
             rDelta += totP * 0.24;
           }

           hOut = h;
           tintMul = col;
           roughDelta = rDelta;
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float _skinH;
         vec3 _skinTint;
         float _skinRoughDelta;
         evalAnatomicalSkin(vRestPos, normalize(vRestNrm), _skinH, _skinTint, _skinRoughDelta);
         diffuseColor.rgb *= _skinTint;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = clamp(roughnessFactor + _skinRoughDelta, 0.36, 0.92);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         vec3 dPdx = dFdx( -vViewPosition );
         vec3 dPdy = dFdy( -vViewPosition );
         vec3 _skR1 = cross( dPdy, normal );
         vec3 _skR2 = cross( normal, dPdx );
         float fDet = dot( dPdx, _skR1 );
         float dHdx = dFdx( _skinH );
         float dHdy = dFdy( _skinH );
         vec3 surfGrad = sign( fDet ) * ( dHdx * _skR1 + dHdy * _skR2 );
         // Clamp max gradient relative to surface determinant so grazing pixels NEVER invert normal to black!
         float maxG = abs( fDet ) * 0.52;
         float gLen = length( surfGrad );
         if ( gLen > maxG && gLen > 1e-8 ) surfGrad *= ( maxG / gLen );
         normal = normalize( abs( fDet ) * normal - surfGrad * 1.15 );`
      )
      .replace(
        'RE_Direct( directLight, geometry, material, reflectedLight );',
        `RE_Direct( directLight, geometry, material, reflectedLight );
         float sssDot = dot( geometry.normal, directLight.direction );
         float sssWrap = smoothstep( -0.45, 0.22, sssDot ) * ( 1.0 - smoothstep( 0.04, 0.55, sssDot ) );
         reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3( 0.30, 0.068, 0.042 ) * sssWrap;`
      );
  };

  const nailMat = new THREE.MeshStandardMaterial({
    map: makeKeratinNailTextures(),
    roughness: 0.24,
    metalness: 0.03,
    skinning: true, // CRITICAL for SkinnedMesh fingernails!
    envMapIntensity: 0.22
  });

  function fallbackLoftedTubeGeometry(rings, radialSegs = 20, capStart = false, capEnd = false) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const ringCount = rings.length;
    const stride = radialSegs + 1;
    for (let r = 0; r < ringCount; r++) {
      const rg = rings[r];
      const cx = rg.x || 0, cy = rg.y || 0, cz = rg.z || 0;
      const v = ringCount > 1 ? r / (ringCount - 1) : 0;
      for (let s = 0; s <= radialSegs; s++) {
        const u = s / radialSegs;
        const ang = u * Math.PI * 2;
        const fold = (rg.foldAmp || 0) * Math.sin((rg.foldFreq || 0) * ang);
        const px = cx + Math.cos(ang) * ((rg.rx || 0.03) + fold);
        const py = cy + Math.sin(ang) * ((rg.ry || 0.03) + fold);
        positions.push(px, py, cz);
        uvs.push(u, v);
      }
    }
    for (let r = 0; r < ringCount - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = r * stride + s;
        const b = a + 1;
        const c = (r + 1) * stride + s;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    if (capStart && ringCount > 0) {
      const rg = rings[0];
      const cIdx = positions.length / 3;
      positions.push(rg.x || 0, rg.y || 0, rg.z || 0);
      uvs.push(0.5, 0);
      for (let s = 0; s < radialSegs; s++) indices.push(cIdx, s + 1, s);
    }
    if (capEnd && ringCount > 0) {
      const rg = rings[ringCount - 1];
      const base = (ringCount - 1) * stride;
      const cIdx = positions.length / 3;
      positions.push(rg.x || 0, rg.y || 0, rg.z || 0);
      uvs.push(0.5, 1);
      for (let s = 0; s < radialSegs; s++) indices.push(cIdx, base + s, base + s + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createRiggedHandInstance(isRight, sleeveMat, cuffMat, buildLoftedTubeGeometry) {
    sleeveMat = sleeveMat || new THREE.MeshStandardMaterial({ color: 0x363d49, roughness: 0.86 });
    cuffMat = cuffMat || new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.78 });
    buildLoftedTubeGeometry = buildLoftedTubeGeometry || fallbackLoftedTubeGeometry;
    const sgn = isRight ? 1 : -1;
    const armRoot = new THREE.Group();
    const handPivot = new THREE.Group();
    armRoot.add(handPivot);

    const handGeo = buildHandBufferGeometry(subHand, isRight);
    const nailGeo = buildSkinnedFingernailsGeometry(isRight);
    const { bones, skeleton } = createHandSkeleton(isRight);

    handPivot.add(bones[0]);

    const handMesh = new THREE.SkinnedMesh(handGeo, skinMat);
    handMesh.castShadow = true;
    handMesh.receiveShadow = true;
    handMesh.frustumCulled = false;
    handMesh.bind(skeleton);
    handPivot.add(handMesh);

    const nailMesh = new THREE.SkinnedMesh(nailGeo, nailMat);
    nailMesh.castShadow = true;
    nailMesh.receiveShadow = true;
    nailMesh.frustumCulled = false;
    nailMesh.bind(skeleton);
    handPivot.add(nailMesh);

    const sleeveRings = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const z = 0.040 + t * 0.32;
      const wrinkle = Math.sin(t * Math.PI * 6.0) * 0.0022;
      sleeveRings.push({
        x: sgn * t * 0.016, y: -t * t * 0.020, z: z,
        rx: 0.0375 + t * 0.015 + wrinkle,
        ry: 0.0305 + t * 0.014 - wrinkle * 0.6,
        foldAmp: 0.0015, foldFreq: 6
      });
    }
    const sleeveMesh = new THREE.Mesh(buildLoftedTubeGeometry(sleeveRings, 20, false, true), sleeveMat);
    sleeveMesh.castShadow = true;
    sleeveMesh.receiveShadow = true;

    const cuffGeo = buildLoftedTubeGeometry([
      { z: 0.024, rx: 0.0305, ry: 0.0222, foldAmp: 0.0006, foldFreq: 16 },
      { z: 0.036, rx: 0.0345, ry: 0.0258, foldAmp: 0.0008, foldFreq: 16 },
      { z: 0.050, rx: 0.0360, ry: 0.0272, foldAmp: 0.0006, foldFreq: 16 }
    ], 22, false, false);
    const cuffMesh = new THREE.Mesh(cuffGeo, cuffMat);
    cuffMesh.castShadow = true;
    cuffMesh.receiveShadow = true;
    handPivot.add(sleeveMesh, cuffMesh);

    const thDir = new THREE.Vector3(THUMB_SPEC.dir[0] * sgn, THUMB_SPEC.dir[1], THUMB_SPEC.dir[2]).normalize();
    const dorsalRef = new THREE.Vector3(-0.34 * sgn, 0.90, 0.27).normalize();
    // dorsalRef x thDir: positive angle bends thumb INWARD toward palm/fingers (-Y, +X)!
    const thumbFlexAxis = new THREE.Vector3().crossVectors(dorsalRef, thDir).normalize();
    if (!isRight) thumbFlexAxis.negate();
    // Opposition axis: positive angle swings thumb DOWNWARD (-Y) and FORWARD (-Z) in front of palm to wrap around the pen/branch!
    const thumbOppAxis = new THREE.Vector3(0.14 * sgn, 0.94, -0.30).normalize();

    function setFingerCurl(fIdx, mcpFlex, pipFlex, dipFlex, splayYaw, rollZ) {
      const [b0, b1, b2] = FINGER_SPECS[fIdx].bones;
      bones[b0].rotation.order = 'YXZ';
      bones[b0].rotation.set(-mcpFlex, (splayYaw || 0) * sgn, (rollZ || 0) * sgn);
      bones[b1].rotation.set(-pipFlex, 0, 0);
      bones[b2].rotation.set(-dipFlex, 0, 0);
    }

    function setThumbPose(cmcOpp, cmcFlex, mcpFlex, ipFlex, cmcRoll) {
      const qOpp = new THREE.Quaternion().setFromAxisAngle(thumbOppAxis, cmcOpp * sgn);
      const qFlx = new THREE.Quaternion().setFromAxisAngle(thumbFlexAxis, cmcFlex);
      const qRol = new THREE.Quaternion().setFromAxisAngle(thDir, (cmcRoll || 0) * sgn);
      bones[2].quaternion.copy(qOpp).multiply(qFlx).multiply(qRol);
      bones[3].quaternion.setFromAxisAngle(thumbFlexAxis, mcpFlex);
      bones[4].quaternion.setFromAxisAngle(thumbFlexAxis, ipFlex);
    }

    // Exact closed-form 3-segment thumb chain solver (canonical right-hand coordinates, auto-mirrored for left hand!)
    const _vCmc = new THREE.Vector3(THUMB_SPEC.cmc[0] * sgn, THUMB_SPEC.cmc[1], THUMB_SPEC.cmc[2]);
    function aimThumbChain(mcpTargetR, ipTargetR, tipTargetR, pronateRoll) {
      const pM = new THREE.Vector3(mcpTargetR[0] * sgn, mcpTargetR[1], mcpTargetR[2]);
      const pI = new THREE.Vector3(ipTargetR[0]  * sgn, ipTargetR[1],  ipTargetR[2]);
      const pT = new THREE.Vector3(tipTargetR[0] * sgn, tipTargetR[1], tipTargetR[2]);

      const d1 = new THREE.Vector3().subVectors(pM, _vCmc).normalize();
      const q1 = new THREE.Quaternion().setFromUnitVectors(thDir, d1);
      if (pronateRoll) {
        const qR = new THREE.Quaternion().setFromAxisAngle(d1, pronateRoll * sgn);
        q1.premultiply(qR);
      }
      bones[2].quaternion.copy(q1);

      // Desired world/palm-space dir for segment 2 -> convert to bone[2] local space!
      const d2World = new THREE.Vector3().subVectors(pI, pM).normalize();
      const q1Inv = q1.clone().invert();
      const d2Local = d2World.clone().applyQuaternion(q1Inv);
      const q2 = new THREE.Quaternion().setFromUnitVectors(thDir, d2Local);
      bones[3].quaternion.copy(q2);

      // Desired world/palm-space dir for segment 3 -> convert to bone[3] local space!
      const d3World = new THREE.Vector3().subVectors(pT, pI).normalize();
      const q12Inv = q1.clone().multiply(q2).invert();
      const d3Local = d3World.clone().applyQuaternion(q12Inv);
      const q3 = new THREE.Quaternion().setFromUnitVectors(thDir, d3Local);
      bones[4].quaternion.copy(q3);
    }

    return { armRoot, handPivot, bones, skeleton, handMesh, nailMesh, setFingerCurl, setThumbPose, aimThumbChain };
  }

  return { skinMat, nailMat, createRiggedHandInstance };
}
// =============================================================================
// FAMILY 6 UPGRADE: Dual-Hand Tongzilou FPV Rig (`createTongzilouFpvHand`)
//   - Left 17-bone manifold hand gripping a 3D 1990s silver-chrome vintage iron flashlight
//   - Right 17-bone manifold hand gripping the translucent-yellow old ballpoint pen (`0xd8a62e`)
//   - Procedural triggers:
//       * triggerMailboxPull(stateKind) ('smooth' | 'rust_tug' | 'rust_burst' | 'jam_snap' | 'welded' | 'locked')
//       * triggerKeyPickupAndUnlock()
//       * triggerKeypadPress(digitIdx)
//       * triggerViscousDoorPush(progress01)
//       * triggerStackHandPenDrag(progress01, tension01)
// =============================================================================
function build1990sChromeFlashlight(THREE, { withSpotlight = true } = {}) {
  const group = new THREE.Group();
  group.name = 'vintage_1990s_iron_flashlight';

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd4dbe3,
    metalness: 0.88,
    roughness: 0.22,
  });
  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: 0x8e97a2,
    metalness: 0.82,
    roughness: 0.36,
  });
  const switchMat = new THREE.MeshStandardMaterial({
    color: 0x8f2420,
    metalness: 0.25,
    roughness: 0.45,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff1c9,
    emissive: 0xffd27d,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.05,
  });

  // Main cylindrical D-cell iron tube oriented along -Z (front lens at z = -0.135, tailcap at z = +0.085)
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0175, 0.175, 24), chromeMat);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.z = -0.012;
  group.add(barrel);

  // Vintage stamped knurling / reinforcement rings along the iron body
  for (const rz of [-0.072, -0.042, 0.025, 0.058]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0180, 0.0011, 8, 24), darkChromeMat);
    ring.position.z = rz;
    group.add(ring);
  }

  // Stepped neck collar + flared 1990s fluted chrome reflector head
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.018, 24), darkChromeMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.z = -0.106;
  group.add(collar);

  const headBell = new THREE.Mesh(new THREE.CylinderGeometry(0.0295, 0.022, 0.032, 16), chromeMat);
  headBell.rotation.x = Math.PI * 0.5;
  headBell.position.z = -0.129;
  group.add(headBell);

  const bezelRim = new THREE.Mesh(new THREE.TorusGeometry(0.0288, 0.0020, 10, 24), chromeMat);
  bezelRim.position.z = -0.145;
  group.add(bezelRim);

  const lensDisk = new THREE.Mesh(new THREE.CircleGeometry(0.0272, 24), lensMat);
  lensDisk.rotation.y = Math.PI;
  lensDisk.position.z = -0.1455;
  group.add(lensDisk);

  // Vintage stamped thumb slide-switch housing on top (+Y) of barrel
  const switchBase = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0045, 0.034), darkChromeMat);
  switchBase.position.set(0, 0.0185, -0.052);
  const switchThumb = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.0042, 0.013), switchMat);
  switchThumb.position.set(0, 0.0218, -0.056);
  group.add(switchBase, switchThumb);

  // Screw-on tailcap + folding steel lanyard hanger ring
  const tailCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0184, 0.0180, 0.020, 24), darkChromeMat);
  tailCap.rotation.x = Math.PI * 0.5;
  tailCap.position.z = 0.082;
  const lanyardRing = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0013, 8, 18), chromeMat);
  lanyardRing.position.set(0, -0.002, 0.095);
  group.add(tailCap, lanyardRing);

  let beam = null;
  if (withSpotlight) {
    beam = new THREE.SpotLight(0xffe1a8, 1.8, 6.5, Math.PI * 0.21, 0.45, 1.2);
    beam.position.set(0, 0, -0.148);
    beam.target.position.set(0, -0.04, -1.65);
    group.add(beam, beam.target);
  }

  return { group, lensMat, beam, switchThumb };
}

function buildHeroOldBallpointPen(THREE) {
  const pen = new THREE.Group();
  pen.name = 'fpv_hero_old_pen';
  const L = 0.140, R = 0.0047;

  const inkCore = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.35, R * 0.35, L * 0.74, 8),
    new THREE.MeshBasicMaterial({ color: 0x261d14 }),
  );
  inkCore.rotation.x = Math.PI * 0.5;
  inkCore.position.z = -0.004;
  pen.add(inkCore);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, L * 0.78, 12),
    new THREE.MeshPhysicalMaterial({
      color: 0xd8a62e,
      roughness: 0.26,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
    }),
  );
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.z = -0.004;
  pen.add(barrel);

  const tipCone = new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.94, L * 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0xc9c5b8, metalness: 0.72, roughness: 0.30 }),
  );
  tipCone.rotation.x = -Math.PI * 0.5;
  tipCone.position.z = -L * 0.44;
  pen.add(tipCone);

  const wornClip = new THREE.Mesh(
    new THREE.BoxGeometry(0.0022, 0.0032, L * 0.28),
    new THREE.MeshStandardMaterial({ color: 0xebe6d6, roughness: 0.55 }),
  );
  wornClip.position.set(0, R + 0.0012, L * 0.20);
  pen.add(wornClip);

  return pen;
}

function buildBrassMailboxKey(THREE) {
  const key = new THREE.Group();
  key.name = 'fpv_mailbox_brass_key';
  const brass = new THREE.MeshStandardMaterial({ color: 0xc8a24a, metalness: 0.78, roughness: 0.32 });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0022, 8, 18), brass);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0052, 0.028), brass);
  blade.position.z = -0.022;
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0035, 0.010), brass);
  teeth.position.set(0, -0.0038, -0.028);
  key.add(bow, blade, teeth);
  key.visible = false;
  return key;
}

function createTongzilouFpvHand(arg0 = DEFAULT_THREE, arg1 = {}) {
  const hasThree = Boolean(arg0 && arg0.BufferGeometry);
  const THREE = hasThree ? arg0 : DEFAULT_THREE;
  const opts = hasThree ? (arg1 || {}) : (arg0 || {});

  const sys = createAnatomicalFpvSystem(THREE);
  const root = new THREE.Group();
  root.name = 'tongzilou_dual_fpv_rig';

  const enableLeftFlashlight = opts.enableLeftFlashlight !== false && opts.leftFlashlight !== false;
  const enableRightPen = opts.enableRightPen !== false;

  const sleeveMat = opts.sleeveMat || new THREE.MeshStandardMaterial({ color: 0x353c48, roughness: 0.86 });
  const cuffMat = opts.cuffMat || new THREE.MeshStandardMaterial({ color: 0xdad5cb, roughness: 0.78 });

  // 1. Right 17-bone manifold hand + translucent-yellow old ballpoint pen + mailbox key
  const rightHand = sys.createRiggedHandInstance(true, sleeveMat, cuffMat);
  const rightRestPos = new THREE.Vector3(...(opts.rightRestPos || [0.145, -0.145, -0.34]));
  const rightRestRot = new THREE.Euler(...(opts.rightRestEuler || [0.16, -0.14, -0.08]), 'YXZ');
  rightHand.armRoot.position.copy(rightRestPos);
  rightHand.armRoot.rotation.copy(rightRestRot);
  root.add(rightHand.armRoot);

  const penMesh = buildHeroOldBallpointPen(THREE);
  penMesh.position.set(-0.014, -0.022, -0.068);
  penMesh.rotation.set(0.28, 0.18, 0.10);
  penMesh.visible = enableRightPen;
  rightHand.bones[1].add(penMesh);

  const keyMesh = buildBrassMailboxKey(THREE);
  keyMesh.position.set(-0.012, -0.024, -0.095);
  rightHand.bones[1].add(keyMesh);

  // 2. Left 17-bone manifold hand + 1990s silver-chrome vintage iron flashlight
  const leftHand = sys.createRiggedHandInstance(false, sleeveMat, cuffMat);
  const leftRestPos = new THREE.Vector3(...(opts.leftRestPos || [-0.155, -0.155, -0.35]));
  const leftRestRot = new THREE.Euler(...(opts.leftRestEuler || [0.14, 0.16, 0.10]), 'YXZ');
  leftHand.armRoot.position.copy(leftRestPos);
  leftHand.armRoot.rotation.copy(leftRestRot);
  leftHand.armRoot.visible = enableLeftFlashlight;
  root.add(leftHand.armRoot);

  const flashlight = build1990sChromeFlashlight(THREE, { withSpotlight: opts.withSpotlight !== false });
  // Seated solidly inside the left palm pocket (`bones[1]`), barrel aiming forward (-Z), switch under thumb!
  flashlight.group.position.set(0.016, -0.028, -0.052);
  flashlight.group.rotation.set(0.05, -0.06, 0);
  leftHand.bones[1].add(flashlight.group);

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, k) => a + (b - a) * k;
  const quintic = (u) => {
    const t = clamp(u, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  const bell = (u) => Math.sin(Math.PI * clamp(u, 0, 1));

  // Pose helpers for left flashlight grip & right pen/action grips
  function poseLeftFlashlightGrip(squeeze = 0, thumbPress = 0) {
    // Cylindrical wrap around 35mm chrome iron barrel + progressive finger cascade
    const baseCurls = [
      [0.92, 1.05, 0.68, -0.04],
      [0.98, 1.10, 0.72, 0.00],
      [1.04, 1.14, 0.75, 0.03],
      [1.10, 1.16, 0.78, 0.06],
    ];
    for (let f = 0; f < 4; f++) {
      const [m, p, d, sp] = baseCurls[f];
      leftHand.setFingerCurl(f, m + squeeze * 0.14, p + squeeze * 0.16, d + squeeze * 0.10, sp, 0);
    }
    // Left thumb poised atop the stamped slide-switch
    leftHand.setThumbPose(0.62, 0.34 + thumbPress * 0.18, 0.38 + thumbPress * 0.15, 0.28, 0.12);
  }

  function poseRightPenIdle(squeeze = 0) {
    penMesh.visible = enableRightPen;
    keyMesh.visible = false;
    rightHand.setFingerCurl(0, 0.68 + squeeze * 0.15, 0.82 + squeeze * 0.15, 0.44, -0.04, 0);
    rightHand.setFingerCurl(1, 0.84 + squeeze * 0.15, 0.94 + squeeze * 0.15, 0.52, 0.00, 0);
    rightHand.setFingerCurl(2, 1.12 + squeeze * 0.12, 1.18 + squeeze * 0.12, 0.68, 0.03, 0);
    rightHand.setFingerCurl(3, 1.24 + squeeze * 0.12, 1.26 + squeeze * 0.12, 0.74, 0.06, 0);
    rightHand.setThumbPose(0.68, 0.42 + squeeze * 0.14, 0.40 + squeeze * 0.14, 0.32, 0.10);
  }

  poseLeftFlashlightGrip(0, 0);
  poseRightPenIdle(0);

  // Active procedural state machine
  const state = {
    time: 0,
    mode: 'idle', // 'idle' | 'mailbox_pull' | 'key_unlock' | 'keypad_press' | 'viscous_door' | 'stack_pen_drag'
    modeT: 0,
    modeDur: 0,
    mailboxKind: null,
    digitIdx: 0,
    doorProgress: 0,
    dragProgress: 0,
    dragTension: 0,
    triggerHistory: [],
  };

  const VALID_MAILBOX_KINDS = ['smooth', 'rust_tug', 'rust_burst', 'jam_snap', 'welded', 'locked'];

  function recordTrigger(name, meta = {}) {
    const entry = { name, at: Number(state.time.toFixed(3)), ...meta };
    state.triggerHistory.push(entry);
    if (state.triggerHistory.length > 32) state.triggerHistory.shift();
    return entry;
  }

  function resetPosesToBase() {
    rightHand.armRoot.position.copy(rightRestPos);
    rightHand.armRoot.rotation.copy(rightRestRot);
    rightHand.handPivot.position.set(0, 0, 0);
    rightHand.handPivot.rotation.set(0, 0, 0);

    leftHand.armRoot.position.copy(leftRestPos);
    leftHand.armRoot.rotation.copy(leftRestRot);
    leftHand.handPivot.position.set(0, 0, 0);
    leftHand.handPivot.rotation.set(0, 0, 0);
  }

  function triggerMailboxPull(stateKind = 'smooth') {
    const kind = VALID_MAILBOX_KINDS.includes(stateKind) ? stateKind : 'smooth';
    const durs = {
      smooth: 0.95,
      rust_tug: 1.15,
      rust_burst: 1.10,
      jam_snap: 0.90,
      welded: 1.05,
      locked: 0.82,
    };
    state.mode = 'mailbox_pull';
    state.mailboxKind = kind;
    state.modeT = 0;
    state.modeDur = durs[kind];
    return recordTrigger('triggerMailboxPull', { stateKind: kind, duration: state.modeDur });
  }

  function triggerKeyPickupAndUnlock() {
    state.mode = 'key_unlock';
    state.modeT = 0;
    state.modeDur = 1.45;
    return recordTrigger('triggerKeyPickupAndUnlock', { duration: state.modeDur });
  }

  function triggerKeypadPress(digitIdx = 0) {
    const idx = clamp(Math.floor(Number(digitIdx) || 0), 0, 11);
    state.mode = 'keypad_press';
    state.digitIdx = idx;
    state.modeT = 0;
    state.modeDur = 0.58;
    return recordTrigger('triggerKeypadPress', { digitIdx: idx, duration: state.modeDur });
  }

  function triggerViscousDoorPush(progress01 = 0) {
    const p = clamp(Number(progress01) || 0, 0, 1);
    state.mode = 'viscous_door';
    state.doorProgress = p;
    state.modeT = 0;
    state.modeDur = 0; // Stateful continuous scrub/drive until next trigger or progress=0 settle
    applyContinuousDoorPose(p);
    return recordTrigger('triggerViscousDoorPush', { progress01: p });
  }

  function triggerStackHandPenDrag(progress01 = 0, tension01 = 0.5) {
    const p = clamp(Number(progress01) || 0, 0, 1);
    const ten = clamp(Number(tension01) || 0, 0, 1);
    state.mode = 'stack_pen_drag';
    state.dragProgress = p;
    state.dragTension = ten;
    state.modeT = 0;
    state.modeDur = 0;
    applyContinuousStackPenDrag(p, ten);
    return recordTrigger('triggerStackHandPenDrag', { progress01: p, tension01: ten });
  }

  function applyContinuousDoorPose(p) {
    resetPosesToBase();
    penMesh.visible = false;
    keyMesh.visible = false;

    // Right open cascaded palm presses flat against heavy corridor door, leaning forward up to 16cm with viscous tremor
    const tremor = Math.sin(state.time * 38.0) * 0.0018 * p;
    rightHand.armRoot.position.set(
      rightRestPos.x - 0.035 * p + tremor,
      rightRestPos.y + 0.095 * p,
      rightRestPos.z - 0.16 * p,
    );
    rightHand.handPivot.rotation.set(0.52 * p, 0.06 * p, 0.04 * p);
    for (let f = 0; f < 4; f++) {
      const cas = f * 0.09;
      rightHand.setFingerCurl(f, 0.06 + cas * (1 - 0.5 * p), 0.08 + cas * (1 - 0.5 * p), 0.04, (f - 1.3) * 0.06, 0);
    }
    rightHand.setThumbPose(0.18, 0.10, 0.08, 0.04, 0);

    // Left flashlight angles beam through the widening door gap
    leftHand.armRoot.position.set(
      leftRestPos.x + 0.025 * p,
      leftRestPos.y + 0.055 * p,
      leftRestPos.z - 0.075 * p,
    );
    leftHand.handPivot.rotation.set(0.10 * p, -0.22 * p, 0);
    poseLeftFlashlightGrip(0.25 * p, 0);
  }

  function applyContinuousStackPenDrag(p, ten) {
    resetPosesToBase();
    penMesh.visible = true;
    keyMesh.visible = false;

    const jitterX = Math.sin(state.time * 53.0) * 0.0032 * ten;
    const jitterY = Math.cos(state.time * 47.0) * 0.0024 * ten;

    // Right hand drags the old ballpoint pen across inscription trajectory (`p: 0 -> 1`)
    const dragX = mix(-0.045, 0.065, p) + jitterX;
    const dragY = mix(0.025, -0.035, p) + jitterY;
    rightHand.armRoot.position.set(
      rightRestPos.x - 0.065 + dragX,
      rightRestPos.y + 0.055 + dragY,
      rightRestPos.z - 0.085,
    );
    rightHand.handPivot.rotation.set(-0.22 - 0.10 * ten, 0.12, -0.14);
    poseRightPenIdle(0.45 + 0.45 * ten);

    // Left hand stacks directly over right wrist/dorsum guiding/forcing the pen while holding the iron flashlight!
    leftHand.armRoot.position.set(
      rightHand.armRoot.position.x - 0.048 - jitterX * 0.7,
      rightHand.armRoot.position.y + 0.044 + jitterY * 0.7,
      rightHand.armRoot.position.z + 0.018,
    );
    leftHand.handPivot.rotation.set(-0.28, -0.44, -0.26);
    poseLeftFlashlightGrip(0.40 + 0.48 * ten, 0.25 * ten);
  }

  function update(dt = 1 / 60) {
    state.time += dt;

    // Subtle living idle breath sway
    const idleX = Math.sin(state.time * 1.45) * 0.0022;
    const idleY = Math.cos(state.time * 2.10) * 0.0026;

    if (state.mode === 'viscous_door') {
      applyContinuousDoorPose(state.doorProgress);
      return state;
    }
    if (state.mode === 'stack_pen_drag') {
      applyContinuousStackPenDrag(state.dragProgress, state.dragTension);
      return state;
    }

    if (state.mode === 'idle') {
      resetPosesToBase();
      rightHand.armRoot.position.x += idleX;
      rightHand.armRoot.position.y += idleY;
      leftHand.armRoot.position.x -= idleX * 0.8;
      leftHand.armRoot.position.y += idleY * 0.9;
      poseLeftFlashlightGrip(0, 0);
      poseRightPenIdle(0);
      return state;
    }

    state.modeT += dt;
    const u = clamp(state.modeT / Math.max(0.01, state.modeDur), 0, 1);
    resetPosesToBase();

    if (state.mode === 'mailbox_pull') {
      penMesh.visible = false;
      keyMesh.visible = false;
      const reachIn = u < 0.26 ? quintic(u / 0.26) : u > 0.84 ? quintic((1 - u) / 0.16) : 1.0;
      let pullZ = 0;
      let strain = 0;
      let vib = 0;

      const pu = clamp((u - 0.26) / 0.58, 0, 1);
      switch (state.mailboxKind) {
        case 'smooth':
          pullZ = 0.098 * quintic(pu);
          strain = 0.25 * bell(pu);
          break;
        case 'rust_tug':
          pullZ = 0.020 * Math.abs(Math.sin(pu * Math.PI * 2.0));
          strain = 0.72 * bell(pu);
          vib = Math.sin(state.time * 58.0) * 0.0025 * bell(pu);
          break;
        case 'rust_burst':
          if (pu < 0.52) {
            pullZ = 0.012 * (pu / 0.52);
            strain = 0.88 * (pu / 0.52);
            vib = Math.sin(state.time * 64.0) * 0.0028 * (pu / 0.52);
          } else {
            const bu = (pu - 0.52) / 0.48;
            pullZ = 0.012 + 0.122 * (1 - Math.pow(1 - bu, 3));
            strain = 0.88 * (1 - bu * 0.6);
          }
          break;
        case 'jam_snap':
          if (pu < 0.48) {
            pullZ = 0.048 * quintic(pu / 0.48);
            strain = 0.55;
          } else {
            const su = (pu - 0.48) / 0.52;
            pullZ = 0.048 - 0.014 * su;
            vib = Math.sin(su * Math.PI * 8.0) * Math.exp(-su * 5.0) * 0.006;
            strain = 0.75 * (1 - su);
          }
          break;
        case 'welded':
          pullZ = 0.0018 * bell(pu); // < 2mm zero-yield rigid resistance!
          strain = 0.95 * bell(pu);
          vib = Math.sin(state.time * 72.0) * 0.0032 * bell(pu);
          break;
        case 'locked':
          pullZ = 0.0065 * Math.abs(Math.sin(pu * Math.PI * 3.0));
          strain = 0.45 * bell(pu);
          break;
      }

      rightHand.armRoot.position.set(
        rightRestPos.x - 0.045 * reachIn + vib,
        rightRestPos.y + 0.075 * reachIn,
        rightRestPos.z - 0.115 * reachIn + pullZ,
      );
      rightHand.handPivot.rotation.set(-0.18 * reachIn + pullZ * 1.4, 0.08 * reachIn, 0);
      // Hooked finger pull mudra
      for (let f = 0; f < 4; f++) {
        rightHand.setFingerCurl(f, 0.34 + 0.20 * strain, 1.32 + 0.18 * strain, 0.95 + 0.12 * strain, 0, 0);
      }
      rightHand.setThumbPose(0.45, 0.45 + 0.2 * strain, 0.38, 0.25, 0);

      // Flashlight braces & subtly reacts to sudden breakaway recoil
      leftHand.armRoot.position.z = leftRestPos.z + pullZ * 0.22;
      leftHand.handPivot.rotation.x = pullZ * 0.35;
      poseLeftFlashlightGrip(0.2 + 0.3 * strain, 0);
    } else if (state.mode === 'key_unlock') {
      penMesh.visible = false;
      keyMesh.visible = u >= 0.18 && u <= 0.92;
      if (u < 0.30) {
        // Dip down to pinch brass key
        const k = bell(u / 0.30);
        rightHand.armRoot.position.set(rightRestPos.x - 0.02, rightRestPos.y - 0.065 * k, rightRestPos.z - 0.04 * k);
      } else if (u < 0.56) {
        // Insert key forward into mailbox cylinder
        const k = quintic((u - 0.30) / 0.26);
        rightHand.armRoot.position.set(
          mix(rightRestPos.x - 0.02, rightRestPos.x - 0.055, k),
          mix(rightRestPos.y, rightRestPos.y + 0.072, k),
          mix(rightRestPos.z, rightRestPos.z - 0.135, k),
        );
      } else if (u < 0.84) {
        // Turn key 90° clockwise with tactile detent snap
        const k = quintic((u - 0.56) / 0.28);
        rightHand.armRoot.position.set(rightRestPos.x - 0.055, rightRestPos.y + 0.072, rightRestPos.z - 0.135);
        rightHand.handPivot.rotation.z = -1.48 * k;
      } else {
        const k = quintic((u - 0.84) / 0.16);
        rightHand.armRoot.position.set(
          mix(rightRestPos.x - 0.055, rightRestPos.x, k),
          mix(rightRestPos.y + 0.072, rightRestPos.y, k),
          mix(rightRestPos.z - 0.135, rightRestPos.z, k),
        );
        rightHand.handPivot.rotation.z = mix(-1.48, 0, k);
      }
      // Lateral key pinch between thumb pad and index radial side
      rightHand.setFingerCurl(0, 0.76, 0.88, 0.45, 0, 0);
      rightHand.setFingerCurl(1, 1.15, 1.25, 0.78, 0, 0);
      rightHand.setFingerCurl(2, 1.28, 1.32, 0.85, 0, 0);
      rightHand.setFingerCurl(3, 1.35, 1.38, 0.88, 0, 0);
      rightHand.setThumbPose(0.82, 0.48, 0.45, 0.35, 0.18);
      poseLeftFlashlightGrip(0.25, 0);
    } else if (state.mode === 'keypad_press') {
      penMesh.visible = false;
      keyMesh.visible = false;
      // 3x4 keypad layout (`col = idx % 3`, `row = floor(idx / 3)`)
      const col = (state.digitIdx % 3) - 1;       // -1, 0, +1
      const row = 1.5 - Math.floor(state.digitIdx / 3); // +1.5 .. -1.5
      const aimW = u < 0.35 ? quintic(u / 0.35) : u > 0.78 ? quintic((1 - u) / 0.22) : 1.0;
      const pressDepth = (u >= 0.32 && u <= 0.76) ? 0.016 * bell((u - 0.32) / 0.44) : 0;

      const targetX = rightRestPos.x - 0.055 + col * 0.024;
      const targetY = rightRestPos.y + 0.095 + row * 0.024;
      const targetZ = rightRestPos.z - 0.115 - pressDepth;

      rightHand.armRoot.position.set(
        mix(rightRestPos.x, targetX, aimW),
        mix(rightRestPos.y, targetY, aimW),
        mix(rightRestPos.z, targetZ, aimW),
      );
      // Extended index pointing finger + cascaded curl on middle/ring/pinky
      rightHand.setFingerCurl(0, 0.08, 0.10, 0.04, 0, 0);
      rightHand.setFingerCurl(1, 1.18, 1.32, 0.82, 0.02, 0);
      rightHand.setFingerCurl(2, 1.28, 1.38, 0.88, 0.04, 0);
      rightHand.setFingerCurl(3, 1.38, 1.42, 0.92, 0.06, 0);
      rightHand.setThumbPose(0.68, 0.48, 0.44, 0.30, 0);

      // Left flashlight subtly illuminates the pressed keypad button
      leftHand.handPivot.rotation.set(row * 0.06 * aimW, -0.14 * aimW - col * 0.05 * aimW, 0);
      poseLeftFlashlightGrip(0.18, 0);
    }

    if (u >= 1.0) {
      state.mode = 'idle';
      state.modeT = 0;
      penMesh.visible = enableRightPen;
      keyMesh.visible = false;
    }
    return state;
  }

  function setLeftFlashlightVisible(visible) {
    leftHand.armRoot.visible = Boolean(visible);
    return leftHand.armRoot.visible;
  }

  function getState() {
    return {
      mode: state.mode,
      time: Number(state.time.toFixed(3)),
      modeT: Number(state.modeT.toFixed(3)),
      modeDur: state.modeDur,
      mailboxKind: state.mailboxKind,
      digitIdx: state.digitIdx,
      doorProgress: state.doorProgress,
      dragProgress: state.dragProgress,
      dragTension: state.dragTension,
      leftFlashlightVisible: leftHand.armRoot.visible,
      leftBoneCount: leftHand.bones.length,
      rightBoneCount: rightHand.bones.length,
      penVisible: penMesh.visible,
      keyVisible: keyMesh.visible,
      triggerHistory: [...state.triggerHistory],
    };
  }

  return {
    system: sys,
    root,
    leftHand,
    rightHand,
    flashlight,
    pen: penMesh,
    key: keyMesh,
    update,
    getState,
    setLeftFlashlightVisible,
    triggerMailboxPull,
    triggerKeyPickupAndUnlock,
    triggerKeypadPress,
    triggerViscousDoorPush,
    triggerStackHandPenDrag,
  };
}

if (typeof window !== 'undefined') {
  window.createAnatomicalFpvSystem = createAnatomicalFpvSystem;
  window.createTongzilouFpvHand = createTongzilouFpvHand;
}

export { createAnatomicalFpvSystem, createTongzilouFpvHand };
export default createAnatomicalFpvSystem;
