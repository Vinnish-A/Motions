import * as THREE from 'three';

function makeCanvasTex(width, height, drawFn, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(cv);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  return tex;
}

function buildWallTexture() {
  return makeCanvasTex(512, 512, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#78777c');
    g.addColorStop(0.28, '#8a8789');
    g.addColorStop(0.76, '#848081');
    g.addColorStop(1, '#6d696a');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);

    let s = 0x51a7;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 4200; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const a = 0.018 + rnd() * 0.025;
      c.fillStyle = rnd() > 0.5 ? `rgba(255,250,244,${a})` : `rgba(32,30,36,${a})`;
      c.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    c.strokeStyle = 'rgba(48,45,50,0.08)';
    c.lineWidth = 1;
    for (let x = 64; x < W; x += 128) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
  });
}

function buildWoodTexture(baseHex = '#7c5f4b', darkHex = '#5f4636', lightHex = '#93745d') {
  return makeCanvasTex(512, 512, (c, W, H) => {
    c.fillStyle = baseHex;
    c.fillRect(0, 0, W, H);
    let s = 0x92d1;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 190; i++) {
      const y = rnd() * H;
      const h = 1 + rnd() * 4.5;
      c.fillStyle = rnd() > 0.46 ? darkHex : lightHex;
      c.globalAlpha = 0.06 + rnd() * 0.09;
      c.fillRect(0, y, W, h);
    }
    c.globalAlpha = 1;
    const vg = c.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(24,18,14,0.16)');
    vg.addColorStop(0.22, 'rgba(24,18,14,0)');
    vg.addColorStop(0.85, 'rgba(24,18,14,0)');
    vg.addColorStop(1, 'rgba(255,238,220,0.05)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  });
}

function buildFloorTexture() {
  return makeCanvasTex(512, 512, (c, W, H) => {
    c.fillStyle = '#5d4c3d';
    c.fillRect(0, 0, W, H);
    const rows = 8;
    const rh = H / rows;
    const tones = ['#5a493b', '#635142', '#554537', '#685646'];
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const offset = (r % 2) * (W * 0.35);
      for (let k = -1; k < 3; k++) {
        const x = offset + k * (W * 0.5);
        c.fillStyle = tones[(r + k + 4) % tones.length];
        c.fillRect(x + 1, y + 1, W * 0.5 - 2, rh - 2);
      }
      c.fillStyle = 'rgba(25,18,14,0.34)';
      c.fillRect(0, y, W, 1.5);
    }
  }, { repeatX: 2, repeatY: 2 });
}

function buildNightWindowTexture() {
  return makeCanvasTex(512, 640, (c, W, H) => {
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#131b2b');
    sky.addColorStop(0.52, '#1c2940');
    sky.addColorStop(0.84, '#24334d');
    sky.addColorStop(1, '#2a374c');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);

    c.fillStyle = 'rgba(12, 17, 28, 0.72)';
    const blocks = [
      [0, 410, 95, 230],
      [88, 370, 110, 270],
      [215, 425, 105, 215],
      [312, 355, 125, 285],
      [428, 395, 90, 245],
    ];
    for (const [bx, by, bw, bh] of blocks) c.fillRect(bx, by, bw, bh);

    const bokeh = [
      [74, 442, 26, 'rgba(255, 198, 132, 0.24)'],
      [142, 410, 18, 'rgba(255, 214, 156, 0.20)'],
      [182, 488, 34, 'rgba(132, 178, 255, 0.17)'],
      [284, 464, 28, 'rgba(255, 184, 118, 0.22)'],
      [366, 398, 16, 'rgba(255, 224, 172, 0.19)'],
      [418, 476, 32, 'rgba(255, 190, 126, 0.20)'],
      [112, 530, 42, 'rgba(255, 176, 108, 0.14)'],
    ];
    for (const [x, y, r, col] of bokeh) {
      const rg = c.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    let s = 0x37c9;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    c.strokeStyle = 'rgba(186, 210, 245, 0.14)';
    c.lineWidth = 1.1;
    for (let i = 0; i < 85; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const len = 18 + rnd() * 34;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - len * 0.18, y + len);
      c.stroke();
    }
    for (let i = 0; i < 110; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const r = 0.9 + rnd() * 1.9;
      c.fillStyle = `rgba(205, 224, 252, ${0.10 + rnd() * 0.16})`;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    const sheen = c.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.015)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.07)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.01)');
    c.fillStyle = sheen;
    c.fillRect(0, 0, W, H);
  });
}

// High-dread Ju-On / Gonjiam pale half-face texture peeking out from the dark curtain slit,
// enriched when `site/assets/horror/fig_curtain_night.png` loads asynchronously.
function buildProceduralCurtainPeekFaceTexture() {
  return makeCanvasTex(256, 512, (c, W, H) => {
    c.clearRect(0, 0, W, H);

    // Deep abyssal shadow backing in the gap between window frame and curtain
    const bg = c.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, 'rgba(4,5,8,0.98)');
    bg.addColorStop(0.75, 'rgba(7,9,13,0.95)');
    bg.addColorStop(1, 'rgba(4,5,8,0)');
    c.fillStyle = bg;
    c.fillRect(0, 18, W, H - 36);

    // Corpse-ash pale half-face oval emerging on the right half (cut off by curtain on the right)
    c.save();
    const skinG = c.createRadialGradient(W * 0.72, H * 0.43, 8, W * 0.68, H * 0.44, W * 0.62);
    skinG.addColorStop(0, 'rgba(176, 184, 190, 0.96)');
    skinG.addColorStop(0.52, 'rgba(124, 132, 139, 0.92)');
    skinG.addColorStop(0.82, 'rgba(54, 60, 68, 0.85)');
    skinG.addColorStop(1, 'rgba(10, 12, 16, 0)');
    c.fillStyle = skinG;
    c.beginPath();
    c.ellipse(W * 0.76, H * 0.44, W * 0.46, H * 0.21, -0.04, 0, Math.PI * 2);
    c.fill();

    // Heavy bruised Ju-On periorbital eye-socket hollow
    const sockX = W * 0.56;
    const sockY = H * 0.415;
    const sockG = c.createRadialGradient(sockX, sockY, 4, sockX, sockY, 44);
    sockG.addColorStop(0, 'rgba(12, 10, 14, 0.98)');
    sockG.addColorStop(0.52, 'rgba(28, 24, 34, 0.88)');
    sockG.addColorStop(0.82, 'rgba(48, 46, 56, 0.45)');
    sockG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = sockG;
    c.beginPath();
    c.ellipse(sockX, sockY, 44, 32, -0.05, 0, Math.PI * 2);
    c.fill();

    // Strained bloodshot grey-white sclera (Kayako lower-white / dead lock)
    c.fillStyle = '#adb4bc';
    c.beginPath();
    c.moveTo(sockX - 28, sockY + 2);
    c.quadraticCurveTo(sockX - 2, sockY - 17, sockX + 27, sockY - 1);
    c.quadraticCurveTo(sockX + 2, sockY + 16, sockX - 28, sockY + 2);
    c.closePath();
    c.fill();

    // Fine ruptured red-black sclera vessels at inner/outer eye corners
    c.strokeStyle = 'rgba(110, 18, 22, 0.65)';
    c.lineWidth = 1.1;
    for (let k = 0; k < 9; k++) {
      c.beginPath();
      c.moveTo(sockX - 25, sockY + (k - 4) * 1.5);
      c.lineTo(sockX - 10 + (k % 3) * 3, sockY + (k - 4) * 2.1);
      c.stroke();
    }

    // Gonjiam / Ju-On pitch-black swallowed iris & dead pinpoint wet corneal rim
    c.fillStyle = '#050507';
    c.beginPath();
    c.arc(sockX + 1, sockY - 1, 13.5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(18, 14, 18, 0.9)';
    c.lineWidth = 2.2;
    c.stroke();
    // Tiny cold wet dead glint (barely 2px, icy blue-white)
    c.fillStyle = 'rgba(210, 226, 248, 0.72)';
    c.beginPath();
    c.arc(sockX - 4, sockY - 5, 2.0, 0, Math.PI * 2);
    c.fill();

    // Dark wet clumped hair strands hanging vertically across temple and cheek
    c.strokeStyle = 'rgba(8, 8, 11, 0.96)';
    for (let i = 0; i < 28; i++) {
      const hx = W * 0.08 + i * 5.5;
      if (hx > sockX - 18 && hx < sockX + 22 && i % 5 !== 0) continue; // part hair around the staring eye
      c.lineWidth = 2.5 + (i % 3) * 1.8;
      c.beginPath();
      c.moveTo(hx, H * 0.12);
      c.quadraticCurveTo(hx + ((i % 2) * 8 - 4), H * 0.45, hx - 3, H * 0.86);
      c.stroke();
    }

    // Dark vertical fade top & bottom
    const vf = c.createLinearGradient(0, 0, 0, H);
    vf.addColorStop(0, 'rgba(4,5,8,1)');
    vf.addColorStop(0.16, 'rgba(4,5,8,0)');
    vf.addColorStop(0.82, 'rgba(4,5,8,0)');
    vf.addColorStop(1, 'rgba(4,5,8,1)');
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = vf;
    c.fillRect(0, 0, W, H);
    c.restore();
  });
}

function buildMonitorScreenTexture() {
  return makeCanvasTex(512, 320, (c, W, H) => {
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#151c27');
    bg.addColorStop(1, '#10151f');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    c.fillStyle = '#1d2635';
    c.fillRect(0, 0, W, 24);
    c.fillStyle = '#d9534f';
    c.beginPath();
    c.arc(18, 12, 4.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#a9bad1';
    c.font = '600 11px sans-serif';
    c.fillText('LIVE · 深夜自习伴读', 30, 16);
    c.fillStyle = '#7589a4';
    c.fillText('23:42', W - 46, 16);

    c.fillStyle = '#192230';
    c.fillRect(14, 36, 276, 176);
    c.strokeStyle = '#28364a';
    c.lineWidth = 1.5;
    c.strokeRect(14, 36, 276, 176);

    const cx = 96;
    const cy = 124;
    c.strokeStyle = '#2a384c';
    c.lineWidth = 8;
    c.beginPath();
    c.arc(cx, cy, 46, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#70abc7';
    c.beginPath();
    c.arc(cx, cy, 46, -Math.PI * 0.5, Math.PI * 0.82);
    c.stroke();
    c.fillStyle = '#e3ecf7';
    c.font = '700 20px monospace';
    c.fillText('18:24', cx - 29, cy + 7);
    c.fillStyle = '#8397b2';
    c.font = '10px sans-serif';
    c.fillText('FOCUS #4', cx - 23, cy + 23);

    c.fillStyle = '#9db0ca';
    c.font = '11px sans-serif';
    c.fillText('今晚目标', 166, 68);
    const bars = [
      [166, 82, 98, '#5f9681'],
      [166, 104, 84, '#5f9681'],
      [166, 126, 104, '#516d8e'],
      [166, 148, 72, '#394b63'],
    ];
    for (const [bx, by, bw, col] of bars) {
      c.fillStyle = col;
      c.fillRect(bx, by, bw, 8);
    }

    c.fillStyle = '#18212e';
    c.fillRect(14, 222, 276, 82);
    c.fillStyle = '#7589a4';
    c.font = '10px monospace';
    c.fillText('MIC · RAIN / PEN ASMR', 26, 242);
    for (let i = 0; i < 22; i++) {
      const active = i < 13;
      c.fillStyle = active ? (i > 10 ? '#d2a86a' : '#63a394') : '#263243';
      c.fillRect(26 + i * 11, 254, 8, 12);
      const active2 = i < 9;
      c.fillStyle = active2 ? '#5488a4' : '#263243';
      c.fillRect(26 + i * 11, 274, 8, 10);
    }

    c.fillStyle = '#192331';
    c.fillRect(302, 36, 196, 268);
    c.fillStyle = '#253449';
    c.fillRect(302, 36, 196, 26);
    c.fillStyle = '#c1d0e4';
    c.font = '600 11px sans-serif';
    c.fillText('弹幕与同桌留言', 314, 53);

    c.fillStyle = 'rgba(212, 168, 106, 0.17)';
    c.fillRect(310, 68, 180, 24);
    c.fillStyle = '#dfc08e';
    c.fillRect(310, 68, 3, 24);
    c.fillStyle = '#dcc7a2';
    c.fillRect(320, 77, 118, 6);

    const rows = [
      ['#7eaac6', 42, 108],
      ['#93ba9f', 34, 132],
      ['#b99ec8', 48, 86],
      ['#7eaac6', 30, 124],
      ['#cda97c', 44, 96],
      ['#93ba9f', 36, 136],
      ['#97a8c2', 40, 78],
    ];
    let cyRow = 104;
    for (const [badge, nw, mw] of rows) {
      c.fillStyle = badge;
      c.fillRect(312, cyRow, nw, 6);
      c.fillStyle = '#50627c';
      c.fillRect(312 + nw + 6, cyRow, Math.min(mw, 174 - nw), 6);
      if (mw > 105) {
        c.fillStyle = '#42536a';
        c.fillRect(312, cyRow + 10, mw - 34, 5);
        cyRow += 29;
      } else {
        cyRow += 22;
      }
    }

    const gl = c.createLinearGradient(0, 0, W * 0.85, H);
    gl.addColorStop(0, 'rgba(255,255,255,0.045)');
    gl.addColorStop(0.45, 'rgba(255,255,255,0.01)');
    gl.addColorStop(1, 'rgba(130,170,220,0.025)');
    c.fillStyle = gl;
    c.fillRect(0, 0, W, H);
  });
}

function buildCorkboardTexture() {
  return makeCanvasTex(512, 360, (c, W, H) => {
    c.fillStyle = '#9c7853';
    c.fillRect(0, 0, W, H);
    let s = 0x44e1;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 3600; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      c.fillStyle = rnd() > 0.5 ? 'rgba(68,46,28,0.18)' : 'rgba(214,178,136,0.16)';
      c.fillRect(x, y, 2 + rnd() * 3, 2 + rnd() * 2.5);
    }
    c.strokeStyle = 'rgba(40,26,16,0.28)';
    c.lineWidth = 10;
    c.strokeRect(5, 5, W - 10, H - 10);

    c.save();
    c.translate(34, 30);
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.fillRect(3, 4, 146, 158);
    c.fillStyle = '#efe9dc';
    c.fillRect(0, 0, 146, 158);
    c.fillStyle = '#435366';
    c.fillRect(0, 0, 146, 28);
    c.fillStyle = '#f4efe6';
    c.font = '700 13px sans-serif';
    c.fillText('12 · DEC', 14, 19);
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 7; col++) {
        const gx = 13 + col * 18;
        const gy = 44 + r * 21;
        c.fillStyle = col >= 5 ? '#9c6b64' : '#6d737d';
        c.fillRect(gx, gy, 9, 6);
        if (r === 2 && col === 4) {
          c.strokeStyle = '#b94a48';
          c.lineWidth = 2.2;
          c.beginPath();
          c.arc(gx + 4.5, gy + 3, 9.5, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }
    c.restore();

    c.save();
    c.translate(154, 198);
    c.rotate(-0.08);
    c.fillStyle = 'rgba(0,0,0,0.20)';
    c.fillRect(3, 4, 114, 132);
    c.fillStyle = '#f4efe6';
    c.fillRect(0, 0, 114, 132);
    const pg = c.createLinearGradient(0, 10, 0, 100);
    pg.addColorStop(0, '#2c3d55');
    pg.addColorStop(0.65, '#4b5d73');
    pg.addColorStop(1, '#6d5c50');
    c.fillStyle = pg;
    c.fillRect(9, 9, 96, 92);
    c.fillStyle = '#dfd6c7';
    c.fillRect(32, 74, 16, 20);
    c.fillRect(66, 74, 16, 20);
    c.fillStyle = 'rgba(255,212,158,0.35)';
    c.beginPath();
    c.arc(78, 34, 11, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.save();
    c.translate(202, 38);
    c.rotate(0.04);
    c.fillStyle = 'rgba(0,0,0,0.15)';
    c.fillRect(2, 3, 104, 82);
    c.fillStyle = '#f3e7c9';
    c.fillRect(0, 0, 104, 82);
    c.strokeStyle = 'rgba(110,122,140,0.35)';
    c.lineWidth = 1.5;
    for (let y = 22; y < 72; y += 14) {
      c.beginPath();
      c.moveTo(10, y);
      c.lineTo(92, y);
      c.stroke();
    }
    c.strokeStyle = '#4c525e';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(14, 19);
    c.lineTo(74, 19);
    c.moveTo(14, 33);
    c.lineTo(82, 33);
    c.moveTo(14, 47);
    c.lineTo(58, 47);
    c.stroke();
    c.restore();
  });
}

function buildStickyNoteTexture() {
  return makeCanvasTex(128, 128, (c, W, H) => {
    c.fillStyle = '#f3e5ab';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#ead896';
    c.fillRect(0, 0, W, 16);
    c.strokeStyle = '#555c68';
    c.lineWidth = 2.4;
    const ys = [38, 66, 94];
    ys.forEach((y, idx) => {
      c.strokeRect(14, y - 9, 13, 13);
      if (idx < 2) {
        c.strokeStyle = '#3f6e5c';
        c.beginPath();
        c.moveTo(16, y - 2);
        c.lineTo(20, y + 3);
        c.lineTo(29, y - 8);
        c.stroke();
        c.strokeStyle = '#555c68';
      }
      c.beginPath();
      c.moveTo(36, y);
      c.lineTo(idx === 1 ? 96 : 110, y);
      c.stroke();
    });
  });
}

function buildArtPrintTexture() {
  return makeCanvasTex(256, 340, (c, W, H) => {
    c.fillStyle = '#ebe5d8';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#cad2ce';
    c.fillRect(28, 30, W - 56, H - 72);
    c.fillStyle = '#5d706d';
    c.beginPath();
    c.arc(W * 0.5, H * 0.46, 54, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#364443';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(W * 0.48, H * 0.72);
    c.quadraticCurveTo(W * 0.52, H * 0.48, W * 0.44, H * 0.28);
    c.stroke();
  });
}

// Analytical 3D human face relief field used when a face presses into the curtain fabric from behind (`cloth_press`).
// Returns signed Z displacement in meters and subtle fabric contact-dampening shade factor [0.35..1].
function evaluateFaceClothPress(u, v) {
  // Face centered at u = 0.46 (mid-curtain), v = 0.62 (upper-middle eye/nose height ~ y = 1.60 m)
  const dx = (u - 0.46) / 0.30;
  const dy = (v - 0.61) / 0.23;
  const r2 = dx * dx + dy * dy;
  if (r2 > 1.35) return { dz: 0, shade: 1 };

  // Cranial / facial oval dome pressing +3.4 cm forward into cloth
  const skull = Math.max(0, 1 - r2) ** 1.35 * 0.033;

  // Sunken eye sockets ( cloth sucked/creased slightly into orbital hollows )
  const eyeL = Math.exp(-(((dx + 0.36) / 0.20) ** 2 + ((dy - 0.16) / 0.15) ** 2));
  const eyeR = Math.exp(-(((dx - 0.36) / 0.20) ** 2 + ((dy - 0.16) / 0.15) ** 2));
  const sockets = (eyeL + eyeR) * 0.015;

  // Sharp nasal bridge & nose tip pushing cloth sharpest forward (+1.8 cm extra)
  const noseBridge = Math.exp(-((dx / 0.11) ** 2 + ((dy - 0.02) / 0.28) ** 2)) * 0.013;
  const noseTip = Math.exp(-((dx / 0.13) ** 2 + ((dy + 0.12) / 0.12) ** 2)) * 0.015;

  // Cheekbones & brow ridge
  const brow = Math.exp(-((dx / 0.54) ** 2 + ((dy - 0.34) / 0.11) ** 2)) * 0.008;
  const cheeks = (
    Math.exp(-(((dx + 0.42) / 0.22) ** 2 + ((dy + 0.06) / 0.18) ** 2)) +
    Math.exp(-(((dx - 0.42) / 0.22) ** 2 + ((dy + 0.06) / 0.18) ** 2))
  ) * 0.007;

  // Parted eerie mouth hollow & chin ridge
  const upperLip = Math.exp(-((dx / 0.26) ** 2 + ((dy + 0.34) / 0.07) ** 2)) * 0.008;
  const mouthHollow = Math.exp(-((dx / 0.20) ** 2 + ((dy + 0.43) / 0.09) ** 2)) * 0.014;
  const chin = Math.exp(-((dx / 0.25) ** 2 + ((dy + 0.64) / 0.14) ** 2)) * 0.010;

  const dz = Math.max(0, skull + noseBridge + noseTip + brow + cheeks + upperLip + chin - sockets - mouthHollow);
  // Dampen vertex color in recessed sockets, mouth hollow & tight perimeter crease so relief reads clearly under room light
  const hollowDark = Math.min(0.62, (eyeL + eyeR) * 0.44 + (mouthHollow / 0.014) * 0.48 + Math.max(0, skull / 0.033) * 0.14);
  return { dz, shade: 1 - hollowDark };
}

export function buildRoom(desk) {
  const room = new THREE.Group();
  room.name = 'desk_stream_room';

  const wallTex = buildWallTexture();
  const deskWoodTex = buildWoodTexture('#8a6b56', '#684e3d', '#a2826b');
  const darkWoodTex = buildWoodTexture('#6b503e', '#4d382a', '#82644f');
  const floorTex = buildFloorTexture();
  const windowNightTex = buildNightWindowTexture();
  const monitorScreenTex = buildMonitorScreenTexture();
  const corkTex = buildCorkboardTexture();
  const stickyTex = buildStickyNoteTexture();
  const printTex = buildArtPrintTexture();

  const matCache = new Map();
  const stdMat = (color, roughness = 0.85, metalness = 0.04, extra = {}) => {
    const key = `${color}:${roughness}:${metalness}:${Object.keys(extra).length}`;
    if (!Object.keys(extra).length && matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    if (!Object.keys(extra).length) matCache.set(key, m);
    return m;
  };

  function addMesh(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = room) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  function box(w, h, d, x, y, z, colorOrMat, yaw = 0, parent = room) {
    const mat = typeof colorOrMat === 'number' ? stdMat(colorOrMat) : colorOrMat;
    return addMesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, 0, yaw, 0, parent);
  }

  const storySlots = {};
  function registerSlot(id, x, y, z, yaw = 0, meta = {}) {
    const g = new THREE.Group();
    g.name = `story_slot_${id}`;
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.userData = { slotId: id, ...meta };
    room.add(g);
    storySlots[id] = g;
    return g;
  }

  // ==================== 1. ARCHITECTURAL ENVELOPE ====================
  const wallBackMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
  const wallSideMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xdedad8, roughness: 0.92 });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.74, metalness: 0.03 });
  const trimMat = stdMat(0xdcd5c9, 0.72);
  const darkTrimMat = stdMat(0x5b4637, 0.7);

  box(3.8, 2.75, 0.06, 0, 1.375, -1.43, wallBackMat);
  box(0.06, 2.75, 3.6, -1.88, 1.375, 0.34, wallSideMat);
  box(0.06, 2.75, 3.6, 1.88, 1.375, 0.34, wallSideMat);
  box(3.8, 0.05, 3.6, 0, -0.025, 0.34, floorMat);

  box(3.74, 0.09, 0.018, 0, 0.045, -1.395, darkTrimMat);
  box(0.018, 0.09, 3.54, -1.845, 0.045, 0.34, darkTrimMat);
  box(0.018, 0.09, 3.54, 1.845, 0.045, 0.34, darkTrimMat);
  box(3.74, 0.024, 0.014, 0, 1.055, -1.396, trimMat);
  box(0.014, 0.024, 3.54, -1.846, 1.055, 0.34, trimMat);

  // ==================== 2. RAINY NIGHT WINDOW, SHORTENED 3D CLOTH CURTAIN & HIDDEN FACE RIG ====================
  const winX = -0.98;
  const winY = 1.52;
  const winW = 0.82;
  const winH = 0.88;
  const winGlassMat = new THREE.MeshStandardMaterial({
    map: windowNightTex,
    emissive: new THREE.Color(0x233654),
    emissiveMap: windowNightTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.05,
  });
  box(winW - 0.04, winH - 0.04, 0.02, winX, winY, -1.395, winGlassMat);

  // Optional eerie figure silhouette behind right window glass (`window_figure` state, z = -1.388)
  const winFigMat = new THREE.MeshBasicMaterial({
    color: 0x9aa8ba,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const winFigPlane = addMesh(new THREE.PlaneGeometry(0.34, 0.42), winFigMat, -0.78, 1.38, -1.383);
  winFigPlane.visible = false;
  const texLoader = new THREE.TextureLoader();
  texLoader.load(
    new URL('./assets/horror/fig_window_night.png', import.meta.url).href,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      winFigMat.map = tex;
      winFigMat.needsUpdate = true;
    },
    undefined,
    () => {},
  );

  const frameMat = stdMat(0xe7e0d4, 0.62);
  box(winW + 0.06, 0.048, 0.065, winX, winY + winH / 2 + 0.01, -1.38, frameMat);
  box(winW + 0.06, 0.048, 0.065, winX, winY - winH / 2 - 0.01, -1.38, frameMat);
  box(0.048, winH + 0.06, 0.065, winX - winW / 2 - 0.01, winY, -1.38, frameMat);
  box(0.048, winH + 0.06, 0.065, winX + winW / 2 + 0.01, winY, -1.38, frameMat);
  box(0.028, winH - 0.02, 0.048, winX, winY, -1.376, frameMat);
  box(winW - 0.02, 0.022, 0.042, winX, winY + 0.16, -1.378, frameMat);

  const brassMat = stdMat(0xb99b6b, 0.36, 0.72);
  box(0.014, 0.046, 0.022, winX + 0.018, winY - 0.04, -1.348, brassMat);
  box(0.010, 0.055, 0.012, winX + 0.018, winY - 0.068, -1.338, brassMat, 0.12);

  // Windowsill at y = 1.06
  box(0.96, 0.036, 0.15, winX, 1.06, -1.325, frameMat);
  box(0.92, 0.022, 0.03, winX, 1.032, -1.38, trimMat);

  // Curtain rod & finials (`y = 1.99`)
  const ironMat = stdMat(0x2f333b, 0.45, 0.65);
  addMesh(new THREE.CylinderGeometry(0.0075, 0.0075, 1.08, 12), ironMat, winX + 0.05, 1.99, -1.298, 0, 0, Math.PI / 2);
  for (const fx of [winX - 0.49, winX + 0.59]) {
    addMesh(new THREE.SphereGeometry(0.015, 12, 10), ironMat, fx, 1.99, -1.298);
  }

  // ---- SHORTENED SUBDIVIDED 3D CLOTH CURTAIN (`y = 1.015 .. 1.975`, height = 0.96m) ----
  // Stops cleanly ~4.5 cm below the windowsill (`y = 1.06`) — matching `room_night.jpg` (no longer over-long!),
  // and built as a 40x52 deformable vertex cloth grid so it can BOTH part at the inner slit (`slit_peek`)
  // AND physically bulge into a human face pressing from behind (`cloth_press`).
  const curW = 0.24;
  const curH = 0.96;
  const curSegX = 40;
  const curSegY = 52;
  const curCenterX = -0.47;
  const curCenterY = 1.495; // top = 1.975, bottom hem = 1.015 (neatly trimmed right below sill!)
  const curBaseZ = -1.304;

  const curGeo = new THREE.PlaneGeometry(curW, curH, curSegX, curSegY);
  const curCount = curGeo.attributes.position.count;
  const curColors = new Float32Array(curCount * 3);
  for (let i = 0; i < curCount; i++) {
    curColors[i * 3] = 1;
    curColors[i * 3 + 1] = 1;
    curColors[i * 3 + 2] = 1;
  }
  curGeo.setAttribute('color', new THREE.BufferAttribute(curColors, 3));

  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0x6b7f83,
    roughness: 0.87,
    metalness: 0.02,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const curtainMesh = addMesh(curGeo, curtainMat, curCenterX, curCenterY, curBaseZ);
  curtainMesh.name = 'window_curtain_cloth';

  // Curtain rings along top rod (`y = 1.985`)
  for (let r = 0; r < 6; r++) {
    addMesh(
      new THREE.TorusGeometry(0.011, 0.0022, 8, 14),
      ironMat,
      curCenterX - curW * 0.44 + r * (curW * 0.176),
      1.985,
      -1.298,
      0,
      Math.PI / 2,
      0,
    );
  }

  // ---- HIDDEN PALE FACE & GRIPPING FINGERS POCKET BEHIND CURTAIN (`z = -1.348`) ----
  // Recessed 4.4 cm BEHIND the 3D curtain cloth (`-1.304`) and in front of the wall (`-1.39`),
  // so the 3D curtain genuinely occludes it with real 3D parallax until the slit parts!
  const peekGroup = new THREE.Group();
  peekGroup.name = 'curtain_hidden_face_rig';
  peekGroup.position.set(-0.556, 1.54, -1.346);
  peekGroup.visible = false;
  room.add(peekGroup);

  // Deep shadow void strip behind the parted curtain slit (`x ∈ [-0.59, -0.51]`)
  const slitShadowMat = new THREE.MeshBasicMaterial({ color: 0x020305, transparent: true, opacity: 0.97 });
  addMesh(new THREE.PlaneGeometry(0.125, 0.88), slitShadowMat, 0.004, -0.03, -0.012, 0, 0, 0, peekGroup);

  // High-dread Ju-On / Gonjiam half-face plane centered right inside the parted slit (`world x = -0.554`)
  const procPeekTex = buildProceduralCurtainPeekFaceTexture();
  const peekFaceMat = new THREE.MeshBasicMaterial({
    map: procPeekTex,
    color: 0xe6eef8,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
  });
  texLoader.load(
    new URL('./assets/horror/curtain_face_behind.png', import.meta.url).href,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      peekFaceMat.map = tex;
      peekFaceMat.needsUpdate = true;
    },
    undefined,
    () => {},
  );
  addMesh(new THREE.PlaneGeometry(0.188, 0.48), peekFaceMat, 0.004, 0.015, 0.006, 0, 0.06, 0, peekGroup);

  // Front layer (`z = -1.281`, in front of 3D curtain): pale gripping fingers wrapping over the parted curtain hem
  const handGripGroup = new THREE.Group();
  handGripGroup.position.set(0.002, 0.005, 0.065);
  const fingerTexMat = new THREE.MeshBasicMaterial({
    color: 0xdce4ee,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  texLoader.load(
    new URL('./assets/horror/curtain_fingers_front.png', import.meta.url).href,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      fingerTexMat.map = tex;
      fingerTexMat.needsUpdate = true;
    },
    undefined,
    () => {},
  );
  addMesh(new THREE.PlaneGeometry(0.176, 0.45), fingerTexMat, 0, 0, 0, 0, -0.06, 0, handGripGroup);
  peekGroup.add(handGripGroup);

  // Deform curtain cloth mesh for `'none'` | `'slit_peek'` | `'cloth_press'` | `'both'`
  let curtainHorrorState = { mode: 'none', intensity: 0.9, phase: 0 };
  function updateCurtainGeometry(mode = 'none', intensity = 0.9) {
    const k = Math.max(0, Math.min(1.35, intensity));
    const useSlit = (mode === 'slit_peek' || mode === 'both') && k > 0.01;
    const usePress = (mode === 'cloth_press' || mode === 'both') && k > 0.01;
    const useWinFig = (mode === 'window_figure' || mode === 'both') && k > 0.01;

    const pos = curGeo.attributes.position;
    const col = curGeo.attributes.color;
    const uvs = curGeo.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      const u = uvs.getX(i); // 0 = inner window-frame edge (-X), 1 = outer wall edge (+X)
      const v = uvs.getY(i); // 0 = bottom hem (y=1.015), 1 = top rod (y=1.975)

      let x = (u - 0.5) * curW;
      const y = (v - 0.5) * curH;
      // 5.5 natural vertical drape pleats, softer near rod, slightly fuller toward hem
      const pleatAmp = 0.015 * (0.55 + 0.45 * (1 - v));
      const pleatPhase = u * Math.PI * 2 * 5.2;
      let z = Math.sin(pleatPhase) * pleatAmp;
      // Natural slight gravity gather
      x += Math.cos(pleatPhase) * 0.003 * (1 - v);

      // Base pleat ambient occlusion shading in valleys
      let shade = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(pleatPhase));

      // Mode A (`slit_peek`): invisible hand behind curtain pulls inner left edge rightward (+4.6 cm)
      // around mid-height (v ∈ [0.18, 0.86]), opening a dark vertical peeking gap next to the window frame!
      if (useSlit) {
        const vBell = Math.sin(Math.PI * Math.max(0, Math.min(1, (v - 0.08) / 0.86))) ** 1.15;
        const edgeW = Math.exp(-((u / 0.38) ** 2));
        const pull = 0.066 * Math.min(1.15, k) * vBell * edgeW;
        x += pull;
        z += 0.018 * Math.min(1.1, k) * vBell * Math.exp(-(((u - 0.09) / 0.18) ** 2));
        shade *= 1 - 0.26 * edgeW * vBell * Math.min(1, k);
      }

      // Mode B (`cloth_press`): face behind curtain presses forward into the fabric!
      if (usePress) {
        const fp = evaluateFaceClothPress(u, v);
        if (fp.dz > 0 || fp.shade < 1) {
          // Flatten pleats slightly where the face stretches the cloth taut
          const taut = Math.min(0.78, (fp.dz / 0.035) * 0.85 * k);
          z = z * (1 - taut) + fp.dz * k;
          shade *= 1 - (1 - fp.shade) * Math.min(1.15, k);
        }
      }

      pos.setXYZ(i, x, y, z);
      col.setXYZ(i, shade, shade * 0.99, shade * 1.01);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    curGeo.computeVertexNormals();

    peekGroup.visible = useSlit;
    if (useSlit) {
      handGripGroup.position.x = -0.010 + 0.016 * Math.min(1.1, k);
      peekFaceMat.opacity = Math.min(1, 0.35 + 0.75 * k);
    }
    winFigPlane.visible = useWinFig;
    winFigMat.opacity = useWinFig ? Math.min(0.82, 0.58 * k) : 0;
    curtainHorrorState = { mode, intensity: k, phase: curtainHorrorState.phase || 0 };
    return curtainHorrorState;
  }
  updateCurtainGeometry('none', 0.9);

  // Ceramic plant pot on left of windowsill + open right windowsill plot slot
  const potGroup = new THREE.Group();
  potGroup.position.set(-1.24, 1.078, -1.31);
  addMesh(new THREE.CylinderGeometry(0.036, 0.028, 0.068, 16), stdMat(0xd9d0c1, 0.65), 0, 0.034, 0, 0, 0, 0, potGroup);
  addMesh(new THREE.CylinderGeometry(0.033, 0.033, 0.008, 14), stdMat(0x4a3b31, 0.95), 0, 0.066, 0, 0, 0, 0, potGroup);
  const leafMat = stdMat(0x4e6f58, 0.72);
  const leafLightMat = stdMat(0x64876c, 0.70);
  const leaves = [
    [-0.018, 0.092, 0.012, 0.3, 0.2, 0.45],
    [0.020, 0.098, 0.008, -0.25, 0.4, -0.4],
    [0.004, 0.112, -0.014, -0.35, -0.2, 0.12],
    [-0.024, 0.078, -0.012, 0.2, -0.5, 0.62],
    [0.026, 0.080, 0.020, 0.45, 0.6, -0.55],
  ];
  leaves.forEach(([lx, ly, lz, rx, ry, rz], idx) => {
    const lg = new THREE.SphereGeometry(0.020, 10, 8);
    lg.scale(1.35, 0.32, 0.78);
    addMesh(lg, idx % 2 ? leafLightMat : leafMat, lx, ly, lz, rx, ry, rz, potGroup);
  });
  room.add(potGroup);

  registerSlot('windowsill_stage', -0.83, 1.078, -1.305, 0, {
    label: '窗台右侧雨夜剧情预留位',
    sizeM: [0.34, 0.28, 0.12],
  });
  registerSlot('curtain_shadow_pocket', -0.555, 1.54, -1.348, 0, {
    label: '窗帘后深暗藏脸夹层锚点',
    sizeM: [0.14, 0.88, 0.05],
  });

  // ==================== 3. CORKBOARD MEMORY WALL ====================
  const cbX = 0.37;
  const cbY = 1.56;
  const cbW = 0.42;
  const cbH = 0.29;
  const corkBoardMat = new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.88 });
  const frameWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.65 });
  box(cbW, cbH, 0.014, cbX, cbY, -1.392, corkBoardMat);
  box(cbW + 0.028, 0.018, 0.024, cbX, cbY + cbH / 2 + 0.006, -1.387, frameWoodMat);
  box(cbW + 0.028, 0.018, 0.024, cbX, cbY - cbH / 2 - 0.006, -1.387, frameWoodMat);
  box(0.018, cbH + 0.03, 0.024, cbX - cbW / 2 - 0.006, cbY, -1.387, frameWoodMat);
  box(0.018, cbH + 0.03, 0.024, cbX + cbW / 2 + 0.006, cbY, -1.387, frameWoodMat);

  const pins = [
    [cbX - 0.12, cbY + 0.105, 0xb84b48],
    [cbX - 0.04, cbY - 0.02, 0x4f7594],
    [cbX + 0.01, cbY + 0.095, 0xd4a85c],
    [cbX + 0.12, cbY + 0.065, 0xc7a56e],
    [cbX + 0.145, cbY - 0.045, 0xc7a56e],
  ];
  for (const [px, py, pcol] of pins) {
    addMesh(new THREE.SphereGeometry(0.0055, 10, 8), stdMat(pcol, 0.35, 0.3), px, py, -1.381);
  }
  registerSlot('corkboard_right', cbX + 0.12, cbY + 0.01, -1.382, 0, {
    label: '后墙软木板右半线索预留区',
    sizeM: [0.15, 0.24, 0.02],
  });

  // ==================== 4. TWO-TIER WALNUT BOOKSHELF & STORY DISPLAY BAY ====================
  const shX = 1.00;
  const shW = 0.74;
  const shelfWoodMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.62 });
  for (const sy of [1.45, 1.79]) {
    box(shW, 0.026, 0.23, shX, sy, -1.285, shelfWoodMat);
    for (const bx of [shX - 0.27, shX + 0.27]) {
      box(0.018, 0.11, 0.018, bx, sy - 0.068, -1.385, ironMat);
      box(0.018, 0.016, 0.18, bx, sy - 0.021, -1.30, ironMat);
    }
  }

  const bookColors = [0x8b463c, 0x3b5870, 0xcbb894, 0x516b55, 0x5d566e, 0x9e7b56, 0x3f4c59];
  for (let i = 0; i < 7; i++) {
    const bh = 0.20 + (i % 3) * 0.024;
    const bw = 0.036 + (i % 2) * 0.008;
    const bx = 0.98 + i * 0.046;
    const tilt = i === 0 ? -0.08 : 0;
    const bMesh = box(bw, bh, 0.165, bx, 1.463 + bh / 2, -1.28, stdMat(bookColors[i], 0.78), 0);
    bMesh.rotation.z = tilt;
    const band = box(bw + 0.001, 0.022, 0.167, bx, 1.463 + bh * 0.72, -1.28, stdMat(0xe8dfd0, 0.75));
    band.rotation.z = tilt;
  }
  box(0.006, 0.13, 0.14, 0.942, 1.528, -1.28, ironMat);

  const frameGroup = new THREE.Group();
  frameGroup.position.set(0.71, 1.463, -1.265);
  frameGroup.rotation.set(-0.18, -0.38, 0);
  box(0.088, 0.112, 0.010, 0, 0.056, 0, frameWoodMat, 0, frameGroup);
  box(0.070, 0.094, 0.011, 0, 0.056, 0.001, stdMat(0xd6cfc2, 0.35), 0, frameGroup);
  box(0.054, 0.076, 0.012, 0, 0.056, 0.0015, stdMat(0x5d6e7e, 0.25, 0.1), 0, frameGroup);
  room.add(frameGroup);

  registerSlot('shelf_display_bay', 0.83, 1.463, -1.27, 0, {
    label: '书架下层开放剧情展位（正视角入画）',
    sizeM: [0.19, 0.28, 0.20],
  });

  box(0.19, 0.034, 0.15, 0.76, 1.82, -1.28, stdMat(0x495b6e, 0.8), 0.05);
  box(0.175, 0.030, 0.145, 0.76, 1.852, -1.28, stdMat(0xbba47e, 0.8), -0.03);
  box(0.18, 0.11, 0.155, 1.03, 1.858, -1.28, stdMat(0xa58463, 0.86), -0.04);
  box(0.19, 0.022, 0.162, 1.03, 1.906, -1.28, stdMat(0x967554, 0.86), -0.04);
  box(0.055, 0.026, 0.004, 1.03, 1.86, -1.20, stdMat(0xefe8da, 0.8), -0.04);
  registerSlot('shelf_upper_right', 1.24, 1.803, -1.28, 0, {
    label: '书架上层右侧收纳预留位',
    sizeM: [0.18, 0.26, 0.20],
  });

  const artGroup = new THREE.Group();
  artGroup.position.set(-1.842, 1.54, -0.28);
  artGroup.rotation.y = Math.PI / 2;
  box(0.36, 0.48, 0.016, 0, 0, 0, frameWoodMat, 0, artGroup);
  box(0.32, 0.44, 0.018, 0, 0, 0.002, new THREE.MeshStandardMaterial({ map: printTex, roughness: 0.55 }), 0, artGroup);
  room.add(artGroup);
  registerSlot('left_wall_gallery', -1.842, 1.54, 0.34, Math.PI / 2, {
    label: '左墙海报/挂钟/线索画框预留位',
    sizeM: [0.44, 0.56, 0.04],
  });

  // ==================== 5. ERGONOMIC UPHOLSTERED STUDY CHAIR ====================
  const fabricMat = stdMat(0x3e4450, 0.90);
  const fabricTrimMat = stdMat(0x323742, 0.88);
  const chairGroup = new THREE.Group();
  chairGroup.name = 'study_chair_group';
  box(0.42, 0.46, 0.052, 0, 1.14, -0.30, fabricMat, 0, chairGroup);
  addMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 14), fabricMat, 0, 1.37, -0.30, 0, 0, Math.PI / 2, chairGroup);
  box(0.045, 0.42, 0.058, -0.205, 1.13, -0.292, fabricTrimMat, 0.14, chairGroup);
  box(0.045, 0.42, 0.058, 0.205, 1.13, -0.292, fabricTrimMat, -0.14, chairGroup);
  box(0.46, 0.065, 0.44, 0, 0.79, -0.11, fabricMat, 0, chairGroup);
  box(0.048, 0.26, 0.032, 0, 0.87, -0.32, ironMat, 0, chairGroup);
  addMesh(new THREE.CylinderGeometry(0.026, 0.030, 0.70, 12), ironMat, 0, 0.42, -0.13, 0, 0, 0, chairGroup);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    box(0.032, 0.024, 0.28, Math.sin(a) * 0.14, 0.055, -0.13 + Math.cos(a) * 0.14, ironMat, a, chairGroup);
    addMesh(new THREE.CylinderGeometry(0.020, 0.020, 0.018, 10), stdMat(0x202226, 0.6), Math.sin(a) * 0.26, 0.02, -0.13 + Math.cos(a) * 0.26, 0, a, Math.PI / 2, chairGroup);
  }
  room.add(chairGroup);

  // ==================== 6. WALNUT DESK & SEAMLESS L-RETURN WING ====================
  const deskShakeGroup = new THREE.Group();
  deskShakeGroup.name = 'desk_shake_group';
  room.add(deskShakeGroup);

  const deskMat = new THREE.MeshStandardMaterial({ map: deskWoodTex, roughness: 0.64, metalness: 0.03 });
  const deskEdgeMat = new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.60 });
  const rear = desk.front - desk.depth;

  box(desk.width, 0.054, desk.depth, desk.x, desk.top - 0.027, desk.front - desk.depth / 2, deskMat, 0, deskShakeGroup);
  box(desk.width + 0.008, 0.018, 0.014, desk.x, desk.top - 0.012, desk.front + 0.003, deskEdgeMat, 0, deskShakeGroup);
  box(0.48, 0.054, 0.48, 0.96, desk.top - 0.027, rear - 0.24, deskMat, 0, deskShakeGroup);

  const legMat = stdMat(0x3a3534, 0.55, 0.35);
  for (const [lx, lz] of [
    [-1.11, desk.front - 0.09],
    [-1.11, rear + 0.09],
    [1.11, desk.front - 0.09],
    [1.11, rear - 0.39],
    [0.77, rear - 0.02],
  ]) {
    box(0.055, desk.top - 0.054, 0.055, lx, (desk.top - 0.054) / 2, lz, legMat, 0, deskShakeGroup);
  }
  box(2.16, 0.04, 0.03, 0, desk.top - 0.074, rear + 0.07, legMat, 0, deskShakeGroup);
  addMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.003, 18), stdMat(0x2a2d33, 0.5), 0.67, desk.top + 0.001, 0.08, 0, 0, 0, deskShakeGroup);

  // ==================== 7. SECONDARY MONITOR (FACING MOMO!) ====================
  const monGroup = new THREE.Group();
  monGroup.name = 'secondary_monitor';
  monGroup.position.set(0.575, desk.top, 0.135);
  monGroup.rotation.y = -1.28;

  const monW = 0.395;
  const monH = 0.242;
  const panelY = 0.228;
  const chassisMat = stdMat(0x222730, 0.48, 0.22);
  const bezelMat = stdMat(0x171a21, 0.42, 0.18);
  const standMetalMat = stdMat(0x2c323d, 0.38, 0.58);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, panelY, 0);
  headGroup.rotation.x = -0.055;
  monGroup.add(headGroup);

  box(monW, monH, 0.014, 0, 0, 0, chassisMat, 0, headGroup);
  box(monW * 0.68, monH * 0.64, 0.012, 0, -0.006, -0.012, chassisMat, 0, headGroup);
  box(0.10, 0.095, 0.008, 0, -0.004, -0.020, standMetalMat, 0, headGroup);

  const bz = 0.008;
  box(monW + 0.004, 0.007, 0.004, 0, monH / 2 - 0.002, bz, bezelMat, 0, headGroup);
  box(monW + 0.004, 0.015, 0.004, 0, -monH / 2 + 0.006, bz, bezelMat, 0, headGroup);
  box(0.007, monH, 0.004, -monW / 2 + 0.002, 0, bz, bezelMat, 0, headGroup);
  box(0.007, monH, 0.004, monW / 2 - 0.002, 0, bz, bezelMat, 0, headGroup);

  const monScreenMat = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    map: monitorScreenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: monitorScreenTex,
    emissiveIntensity: 0.76,
    roughness: 0.92,
    metalness: 0.0,
  });
  addMesh(
    new THREE.PlaneGeometry(monW - 0.014, monH - 0.022),
    monScreenMat,
    0,
    0.0035,
    0.0078,
    0,
    0,
    0,
    headGroup,
  );

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x6ec6b8 });
  addMesh(new THREE.SphereGeometry(0.0018, 8, 6), ledMat, monW / 2 - 0.024, -monH / 2 + 0.006, 0.0105, 0, 0, 0, headGroup);

  const armMesh = box(0.032, 0.225, 0.018, 0, 0.118, -0.044, standMetalMat, 0, monGroup);
  armMesh.rotation.x = 0.13;
  box(0.030, 0.020, 0.032, 0, 0.222, -0.028, standMetalMat, 0, monGroup);
  box(0.165, 0.009, 0.125, 0, 0.0045, -0.048, standMetalMat, 0, monGroup);
  addMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 8), stdMat(0x181a1f, 0.7), 0.012, 0.085, -0.052, 0.12, 0, 0, monGroup);

  deskShakeGroup.add(monGroup);

  // ==================== 8. ARTICULATED BRASS & CHARCOAL STUDY LAMP ====================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.33, desk.top, 0.075);
  const lampMetal = stdMat(0x282c33, 0.42, 0.55);
  addMesh(new THREE.CylinderGeometry(0.052, 0.056, 0.015, 22), lampMetal, 0, 0.0075, 0, 0, 0, 0, lampGroup);
  addMesh(new THREE.CylinderGeometry(0.011, 0.013, 0.026, 12), brassMat, 0, 0.022, 0, 0, 0, 0, lampGroup);
  const lowerArm = box(0.013, 0.25, 0.013, -0.016, 0.145, 0.008, lampMetal, 0, lampGroup);
  lowerArm.rotation.set(0.08, 0, 0.12);
  addMesh(new THREE.SphereGeometry(0.012, 12, 10), brassMat, -0.032, 0.265, 0.018, 0, 0, 0, lampGroup);
  const upperArm = box(0.012, 0.21, 0.012, -0.068, 0.350, 0.042, lampMetal, 0, lampGroup);
  upperArm.rotation.set(0.24, 0, 0.34);
  addMesh(new THREE.SphereGeometry(0.011, 10, 8), brassMat, -0.102, 0.432, 0.066, 0, 0, 0, lampGroup);

  const shadeHead = new THREE.Group();
  shadeHead.position.set(-0.108, 0.420, 0.072);
  shadeHead.rotation.set(0.34, 0, 0.68);
  addMesh(new THREE.CylinderGeometry(0.021, 0.065, 0.102, 22, 1, true), stdMat(0xdad0be, 0.55, 0.1, { side: THREE.DoubleSide }), 0, -0.03, 0, 0, 0, 0, shadeHead);
  addMesh(new THREE.CylinderGeometry(0.019, 0.021, 0.025, 16), brassMat, 0, 0.031, 0, 0, 0, 0, shadeHead);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe6ba });
  addMesh(new THREE.SphereGeometry(0.019, 12, 10), bulbMat, 0, -0.030, 0, 0, 0, 0, shadeHead);
  lampGroup.add(shadeHead);
  deskShakeGroup.add(lampGroup);

  // Subtle webcam/ring-light tripod silhouette facing Momo at `z = 1.48` (visible in `host_pov`!)
  const camTripod = new THREE.Group();
  camTripod.name = 'streamer_webcam_rig';
  camTripod.position.set(0, 0, 1.52);
  addMesh(new THREE.CylinderGeometry(0.010, 0.014, 1.44, 10), ironMat, 0, 0.72, 0, 0, 0, 0, camTripod);
  addMesh(new THREE.TorusGeometry(0.095, 0.008, 10, 24), stdMat(0x232730, 0.5), 0, 1.48, 0, 0, 0, 0, camTripod);
  box(0.068, 0.032, 0.034, 0, 1.48, -0.01, stdMat(0x161920, 0.4), 0, camTripod);
  addMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14), stdMat(0x0c1018, 0.2, 0.6), 0, 1.48, -0.028, Math.PI / 2, 0, 0, camTripod);
  addMesh(new THREE.SphereGeometry(0.0024, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd94444 }), 0.022, 1.49, -0.028, 0, 0, 0, camTripod);
  camTripod.visible = false; // Shown automatically when camera switches to `host_pov`
  room.add(camTripod);

  // ==================== 9. CALIBRATED DESK PROPS & NARRATIVE HOOKS ====================
  const coasterRimMat = stdMat(0x3d434d, 0.65);
  const coasterCorkMat = stdMat(0xa5815c, 0.88);
  for (const [cx, cz] of [[-0.36, 0.36], [0.30, 0.22]]) {
    addMesh(new THREE.CylinderGeometry(0.049, 0.050, 0.0012, 24), coasterRimMat, cx, desk.top + 0.0006, cz, 0, 0, 0, deskShakeGroup);
    addMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.0014, 24), coasterCorkMat, cx, desk.top + 0.0007, cz, 0, 0, 0, deskShakeGroup);
  }
  registerSlot('deskmate_coaster', 0.30, desk.top + 0.0014, 0.22, 0, {
    label: '桌面“同桌”空位与第二只热可可杯垫',
    sizeM: [0.12, 0.14, 0.12],
  });

  const stickyMat = new THREE.MeshStandardMaterial({ map: stickyTex, roughness: 0.85, side: THREE.DoubleSide });
  addMesh(new THREE.PlaneGeometry(0.058, 0.058), stickyMat, 0.272, desk.top + 0.0007, 0.422, -Math.PI / 2, 0, -0.06, deskShakeGroup);
  addMesh(new THREE.PlaneGeometry(0.046, 0.022), stdMat(0xb9cad8, 0.85), 0.268, desk.top + 0.0005, 0.462, -Math.PI / 2, 0, 0.08, deskShakeGroup);

  const timerGroup = new THREE.Group();
  timerGroup.position.set(-0.214, desk.top, 0.418);
  timerGroup.rotation.y = 0.32;
  addMesh(new THREE.CylinderGeometry(0.021, 0.024, 0.015, 20), stdMat(0xe6dfd3, 0.55), 0, 0.0075, 0, 0, 0, 0, timerGroup);
  addMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.003, 18), brassMat, 0, 0.016, 0, 0, 0, 0, timerGroup);
  box(0.022, 0.008, 0.003, 0, 0.008, -0.0215, stdMat(0x202833, 0.3), 0, timerGroup);
  deskShakeGroup.add(timerGroup);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(-0.232, desk.top, 0.305);
  mouseGroup.rotation.y = 0.14;
  const mouseGeo = new THREE.SphereGeometry(0.028, 16, 12);
  mouseGeo.scale(0.95, 0.46, 1.55);
  addMesh(mouseGeo, stdMat(0xdcd6ca, 0.48), 0, 0.007, 0, 0, 0, 0, mouseGroup);
  box(0.004, 0.006, 0.014, 0, 0.018, -0.014, stdMat(0x4a505c, 0.5), 0, mouseGroup);
  deskShakeGroup.add(mouseGroup);

  const kbGroup = new THREE.Group();
  kbGroup.position.set(0.478, desk.top, 0.195);
  kbGroup.rotation.y = -1.28;
  box(0.228, 0.012, 0.080, 0, 0.006, 0, stdMat(0x333944, 0.55), 0, kbGroup);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 12; col++) {
      const isAccent = (row === 0 && col === 0) || (row === 2 && col === 11);
      const kCol = isAccent ? 0x6f8fa3 : (col === 0 || col === 11 ? 0x9aa3b0 : 0xe4ddd0);
      box(0.015, 0.0045, 0.014, -0.096 + col * 0.0174, 0.014, -0.025 + row * 0.017, stdMat(kCol, 0.6), 0, kbGroup);
    }
  }
  deskShakeGroup.add(kbGroup);

  function addDetailedBook(bx, by, bz, bw, bh, bd, coverColor, yaw, flags = []) {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    bg.rotation.y = yaw;
    const coverM = stdMat(coverColor, 0.74);
    const pageM = stdMat(0xebe3d3, 0.88);
    box(bw, 0.0035, bd, 0, 0.0018, 0, coverM, 0, bg);
    box(bw, 0.0035, bd, 0, bh - 0.0018, 0, coverM, 0, bg);
    box(0.004, bh, bd, -bw / 2 + 0.002, bh / 2, 0, coverM, 0, bg);
    box(bw - 0.008, bh - 0.007, bd - 0.008, 0.002, bh / 2, 0, pageM, 0, bg);
    box(0.0048, bh * 0.46, bd * 0.36, -bw / 2 + 0.002, bh / 2, -0.02, stdMat(0xece4d5, 0.75), 0, bg);
    flags.forEach(([fz, fcol], idx) => {
      box(0.016, 0.0012, 0.012, bw / 2 + 0.003, bh * (0.35 + idx * 0.22), fz, stdMat(fcol, 0.7), 0, bg);
    });
    deskShakeGroup.add(bg);
  }
  addDetailedBook(-0.56, desk.top, 0.13, 0.23, 0.046, 0.29, 0x3f5870, 0.18, [
    [-0.06, 0xd88c7a],
    [0.04, 0x84b09b],
  ]);
  addDetailedBook(-0.555, desk.top + 0.046, 0.125, 0.21, 0.036, 0.265, 0xc3aa78, 0.26, [
    [0.01, 0x7ba3c4],
  ]);

  const pouchGroup = new THREE.Group();
  pouchGroup.position.set(-0.56, desk.top, 0.46);
  pouchGroup.rotation.y = 0.22;
  const pouchGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.185, 14);
  pouchGeo.rotateZ(Math.PI / 2);
  pouchGeo.scale(1, 0.78, 1.15);
  addMesh(pouchGeo, stdMat(0x6d8278, 0.86), 0, 0.017, 0, 0, 0, 0, pouchGroup);
  box(0.186, 0.003, 0.004, 0, 0.033, 0, brassMat, 0, pouchGroup);
  box(0.19, 0.003, 0.026, 0.01, 0.0015, 0.045, stdMat(0xc8a97e, 0.7), -0.06, pouchGroup);
  deskShakeGroup.add(pouchGroup);

  const micGroup = new THREE.Group();
  micGroup.position.set(-0.82, desk.top, 0.14);
  micGroup.rotation.y = 0.48;
  addMesh(new THREE.CylinderGeometry(0.052, 0.056, 0.012, 20), ironMat, 0, 0.006, 0, 0, 0, 0, micGroup);
  addMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.11, 10), ironMat, 0, 0.065, 0, 0, 0, 0, micGroup);
  box(0.056, 0.006, 0.010, 0, 0.12, 0, ironMat, 0, micGroup);
  box(0.006, 0.052, 0.010, -0.026, 0.145, 0, ironMat, 0, micGroup);
  box(0.006, 0.052, 0.010, 0.026, 0.145, 0, ironMat, 0, micGroup);
  const micBody = new THREE.Group();
  micBody.position.set(0, 0.155, 0);
  micBody.rotation.x = 0.34;
  addMesh(new THREE.CylinderGeometry(0.020, 0.020, 0.088, 16), stdMat(0x242830, 0.45, 0.5), 0, 0, 0, 0, 0, 0, micBody);
  addMesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.042, 16), stdMat(0x3a404c, 0.65, 0.35), 0, 0.042, 0, 0, 0, 0, micBody);
  addMesh(new THREE.SphereGeometry(0.0205, 14, 10), stdMat(0x3a404c, 0.65, 0.35), 0, 0.063, 0, 0, 0, 0, micBody);
  const micRingMat = new THREE.MeshBasicMaterial({ color: 0x3b665d });
  const micRingMesh = addMesh(new THREE.TorusGeometry(0.0206, 0.0016, 8, 20), micRingMat, 0, 0.015, 0, Math.PI / 2, 0, 0, micBody);
  micGroup.add(micBody);
  deskShakeGroup.add(micGroup);

  // Subtle 3D hot-cocoa steam wisps rising above Momo's left-side mug (-0.36, desk.top + 0.10, 0.36)
  const cocoaSteamGroup = new THREE.Group();
  cocoaSteamGroup.name = 'cocoa_steam_wisps';
  cocoaSteamGroup.position.set(-0.36, desk.top + 0.102, 0.36);
  const steamWisps = [];
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const sMat = new THREE.MeshBasicMaterial({
      color: 0xeef2f7,
      transparent: true,
      opacity: 0.14 - sIdx * 0.03,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sPlane = addMesh(
      new THREE.PlaneGeometry(0.026 + sIdx * 0.006, 0.048 + sIdx * 0.010),
      sMat,
      (sIdx - 1) * 0.008,
      0.018 + sIdx * 0.022,
      0,
      0,
      sIdx * 0.45,
      0,
      cocoaSteamGroup,
    );
    steamWisps.push({ mesh: sPlane, mat: sMat, baseY: 0.018 + sIdx * 0.022, baseOp: 0.14 - sIdx * 0.03, seed: sIdx * 2.1 });
  }
  deskShakeGroup.add(cocoaSteamGroup);

  const cabGroup = new THREE.Group();
  cabGroup.position.set(0.98, desk.top, -0.26);
  cabGroup.rotation.y = -0.35;
  box(0.24, 0.135, 0.19, 0, 0.0675, 0, frameWoodMat, 0, cabGroup);
  for (const dy of [0.036, 0.098]) {
    box(0.222, 0.052, 0.008, 0, dy, 0.094, deskMat, 0, cabGroup);
    box(0.036, 0.014, 0.010, 0, dy, 0.100, brassMat, 0, cabGroup);
  }
  addMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.003, 10), brassMat, 0.075, 0.036, 0.100, Math.PI / 2, 0, 0, cabGroup);
  deskShakeGroup.add(cabGroup);

  registerSlot('side_desk_stage', 0.94, desk.top, -0.04, -0.45, {
    label: '右侧 L 型副桌扩展设备/剧情道具预留台面',
    sizeM: [0.34, 0.35, 0.28],
  });

  const deskShakeState = {
    active: false,
    elapsed: 0,
    intensity: 1.0,
    dz: 0,
    pitch: 0,
    peakDz: 0,
  };
  const deskPivotZ = desk.front - desk.depth * 0.5;
  function applyDeskShakeTransform(dz, pitch) {
    deskShakeState.dz = dz;
    deskShakeState.pitch = pitch;
    deskShakeState.peakDz = Math.max(deskShakeState.peakDz, Math.abs(dz));
    if (Math.abs(dz) < 1e-6 && Math.abs(pitch) < 1e-6) {
      deskShakeGroup.position.set(0, 0, 0);
      deskShakeGroup.rotation.set(0, 0, 0);
      return;
    }
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    deskShakeGroup.rotation.set(pitch, 0, 0);
    deskShakeGroup.position.set(
      0,
      desk.top - (desk.top * c - deskPivotZ * s),
      dz + deskPivotZ - (desk.top * s + deskPivotZ * c),
    );
  }
  function triggerDeskBump(intensity = 1.0) {
    deskShakeState.active = true;
    deskShakeState.elapsed = 0;
    deskShakeState.intensity = Math.max(0.1, Math.min(2.5, Number(intensity) || 1.0));
    return deskShakeState;
  }
  function updateDeskShake(dt) {
    if (!deskShakeState.active) return deskShakeState;
    deskShakeState.elapsed += dt;
    const t = deskShakeState.elapsed;
    if (t > 0.92) {
      deskShakeState.active = false;
      applyDeskShakeTransform(0, 0);
    } else {
      const wave = Math.exp(-7.2 * t) * Math.sin(t * 84.0) * deskShakeState.intensity;
      applyDeskShakeTransform(0.0205 * wave, 0.011 * wave);
    }
    return deskShakeState;
  }
  function resetDeskShake() {
    deskShakeState.active = false;
    deskShakeState.elapsed = 0;
    deskShakeState.peakDz = 0;
    applyDeskShakeTransform(0, 0);
  }

  room.userData.storySlots = storySlots;
  room.userData.monitorGroup = monGroup;
  room.userData.chairGroup = chairGroup;
  room.userData.deskShakeGroup = deskShakeGroup;
  room.userData.triggerDeskBump = triggerDeskBump;
  room.userData.updateDeskShake = updateDeskShake;
  room.userData.resetDeskShake = resetDeskShake;
  room.userData.getDeskShakeState = () => ({ ...deskShakeState });
  room.userData.setChairOffset = (dx = 0, dy = 0, dz = 0, yaw = 0) => {
    chairGroup.position.set(dx, dy, dz);
    chairGroup.rotation.set(0, yaw, 0);
  };
  room.userData.resetChairOffset = () => {
    chairGroup.position.set(0, 0, 0);
    chairGroup.rotation.set(0, 0, 0);
  };
  room.userData.camTripod = camTripod;
  room.userData.setCurtainHorror = updateCurtainGeometry;
  room.userData.tickCurtainHorror = (dt) => {
    if (!curtainHorrorState || curtainHorrorState.mode === 'none') return;
    curtainHorrorState.phase = (curtainHorrorState.phase || 0) + dt;
    const ph = curtainHorrorState.phase;
    const baseK = curtainHorrorState.intensity;
    // Subtle living cloth breath & finger creeping flex behind the curtain (never a dead frozen PNG!)
    const creep = Math.sin(ph * 1.85) * 0.035 + Math.sin(ph * 4.3) * 0.012;
    if (peekGroup.visible) {
      handGripGroup.position.y = 0.005 + Math.sin(ph * 2.2) * 0.0035;
      handGripGroup.rotation.z = Math.sin(ph * 1.6) * 0.025;
      peekGroup.position.x = -0.556 + Math.sin(ph * 1.1) * 0.003;
    }
    if (curtainHorrorState.mode === 'cloth_press' || curtainHorrorState.mode === 'both') {
      updateCurtainGeometry(curtainHorrorState.mode, Math.max(0.15, baseK + creep));
      curtainHorrorState.intensity = baseK;
    }
  };
  room.userData.getCurtainHorror = () => ({ ...curtainHorrorState });

  // ==================== 10. MOGENTS LITERALIZED-OMEN 3D ROOM EFFECTORS ====================
  const roomOmenState = {
    lightingPreset: 'stream',
    lampMode: 'normal',       // 'normal' | 'cold_out' | 'tungsten_red'
    monitorMode: 'normal',    // 'normal' | 'flash_text' | 'ghost_meter'
    monitorText: '',
    micGhostActive: false,
    cocoaSteamActive: true,
    steamPhase: 0,
    micPhase: 0,
  };

  function buildOmenMonitorTex(mode, rawText = '', meterSpike = 0.92) {
    return makeCanvasTex(512, 320, (c, W, H) => {
      c.fillStyle = '#0c1018';
      c.fillRect(0, 0, W, H);
      c.fillStyle = mode === 'flash_text' ? '#241418' : mode === 'tutorial' ? '#162033' : '#16222e';
      c.fillRect(0, 0, W, 26);
      c.fillStyle = mode === 'flash_text' ? '#e05652' : mode === 'tutorial' ? '#60a5fa' : '#35f2af';
      c.beginPath();
      c.arc(18, 13, 4.8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#cbd8ea';
      c.font = '600 11px monospace';
      c.fillText(
        mode === 'flash_text'
          ? 'LIVE · SYNC ANOMALY #17'
          : mode === 'tutorial'
            ? 'VIDEO REF · 动作分解慢放 0.75x'
            : 'MIC · UNMUTED INPUT DETECTED',
        32,
        17,
      );

      if (mode === 'tutorial') {
        const parts = String(rawText || '动作示范').split('|');
        const label = (parts[0] || '动作示范').slice(0, 20);
        const steps = parts.slice(1).filter(Boolean);
        c.fillStyle = '#121a2a';
        c.fillRect(18, 42, W - 36, 242);
        c.strokeStyle = 'rgba(96, 165, 250, 0.45)';
        c.lineWidth = 1.5;
        c.strokeRect(18, 42, W - 36, 242);
        // Pose skeleton diagram on right side
        c.strokeStyle = '#93c5fd';
        c.lineWidth = 3.2;
        c.beginPath();
        c.arc(405, 92, 15, 0, Math.PI * 2);
        c.moveTo(405, 107); c.lineTo(405, 172);
        c.moveTo(405, 125); c.lineTo(368, 102);
        c.moveTo(405, 125); c.lineTo(444, 140);
        c.moveTo(405, 172); c.lineTo(378, 226);
        c.moveTo(405, 172); c.lineTo(434, 222);
        c.stroke();
        c.fillStyle = '#e2e8f0';
        c.font = '700 19px sans-serif';
        c.fillText(label, 32, 76);
        const dispSteps = steps.length > 0 ? steps.slice(0, 4) : ['① 预备蓄势', '② 核心发力', '③ 缓冲收势'];
        dispSteps.forEach((st, idx) => {
          c.fillStyle = idx === 0 ? '#38bdf8' : '#94a3b8';
          c.font = idx === 0 ? '700 13px sans-serif' : '13px sans-serif';
          c.fillText(String(st).slice(0, 22), 32, 108 + idx * 26);
        });
        c.fillStyle = '#38bdf8';
        c.font = '600 11px monospace';
        c.fillText('5-CH PARALLEL: LEGS || TORSO || L-ARM || R-ARM || GAZE', 32, 236);
        c.fillStyle = '#1e293b';
        c.fillRect(32, 252, 260, 8);
        c.fillStyle = '#38bdf8';
        c.fillRect(32, 252, 185, 8);
      } else if (mode === 'flash_text') {
        const snippet = String(rawText || '我知道你在复制什么').slice(0, 36);
        c.fillStyle = 'rgba(218, 72, 68, 0.14)';
        c.fillRect(18, 44, W - 36, 178);
        c.strokeStyle = 'rgba(224, 86, 82, 0.55)';
        c.lineWidth = 1.5;
        c.strokeRect(18, 44, W - 36, 178);
        c.fillStyle = '#f2dede';
        c.font = '700 22px sans-serif';
        c.fillText(snippet.slice(0, 18), 34, 112);
        if (snippet.length > 18) {
          c.fillText(snippet.slice(18, 36), 34, 148);
        }
        c.fillStyle = '#b96a6a';
        c.font = '13px monospace';
        c.fillText('1030:17:17 · ECHO LOCKED', 34, 196);
      } else {
        c.fillStyle = '#15202c';
        c.fillRect(18, 46, W - 36, 232);
        c.fillStyle = '#5eead4';
        c.font = '700 13px monospace';
        c.fillText('MIC CH-1 · 无人说话但电平持续过载', 30, 76);
        for (let i = 0; i < 22; i++) {
          const thr = Math.floor(14 + Math.sin(i * 1.7 + meterSpike * 9) * 7);
          const hot = i >= 16;
          c.fillStyle = i <= thr ? (hot ? '#ef4444' : '#2dd4bf') : '#223042';
          c.fillRect(30 + i * 20, 108, 14, 68);
          c.fillRect(30 + i * 20, 190, 14, 52);
        }
      }
    });
  }

  function applyRoomLampVisuals() {
    const isRain = roomOmenState.lightingPreset === 'rain_night';
    const isBlack = roomOmenState.lightingPreset === 'horror_dark';
    if (roomOmenState.lampMode === 'cold_out') {
      winGlassMat.emissive.setHex(0x33578c);
      winGlassMat.emissiveIntensity = 0.94;
      monScreenMat.emissiveIntensity = 0.88;
      bulbMat.color.setHex(0x161d29);
    } else if (roomOmenState.lampMode === 'tungsten_red') {
      winGlassMat.emissive.setHex(0x1b263b);
      winGlassMat.emissiveIntensity = 0.42;
      monScreenMat.emissiveIntensity = 0.58;
      bulbMat.color.setHex(0xd42c24);
    } else if (roomOmenState.lampMode === 'ib_crawl_rim') {
      winGlassMat.emissive.setHex(0x050912);
      winGlassMat.emissiveIntensity = 0.08;
      monScreenMat.emissiveIntensity = 0.06;
      bulbMat.color.setHex(0x0c111b);
    } else {
      winGlassMat.emissive.setHex(isBlack ? 0x070b14 : isRain ? 0x2f4d7a : 0x233654);
      winGlassMat.emissiveIntensity = isBlack ? 0.12 : isRain ? 0.85 : 0.52;
      monScreenMat.emissiveIntensity = isBlack ? 0.08 : isRain ? 0.82 : 0.72;
      bulbMat.color.setHex(isBlack ? 0x1a1816 : isRain ? 0xffdfa8 : 0xffe9c4);
    }
  }

  room.userData.setLighting = (mode) => {
    roomOmenState.lightingPreset = mode || 'stream';
    applyRoomLampVisuals();
  };

  room.userData.setLampOmen = (mode = 'normal') => {
    roomOmenState.lampMode = ['normal', 'cold_out', 'tungsten_red', 'ib_crawl_rim'].includes(mode) ? mode : 'normal';
    applyRoomLampVisuals();
    return roomOmenState.lampMode;
  };

  room.userData.setMonitorOmen = (mode = 'normal', text = '') => {
    roomOmenState.monitorMode = ['normal', 'flash_text', 'ghost_meter', 'tutorial'].includes(mode) ? mode : 'normal';
    roomOmenState.monitorText = String(text || '');
    if (roomOmenState.monitorMode === 'normal') {
      monScreenMat.map = monitorScreenTex;
      monScreenMat.emissiveMap = monitorScreenTex;
    } else {
      const omenTex = buildOmenMonitorTex(roomOmenState.monitorMode, roomOmenState.monitorText, 0.95);
      monScreenMat.map = omenTex;
      monScreenMat.emissiveMap = omenTex;
    }
    monScreenMat.needsUpdate = true;
    return roomOmenState.monitorMode;
  };

  room.userData.setMicGhostOmen = (active = false) => {
    roomOmenState.micGhostActive = Boolean(active);
    if (roomOmenState.micGhostActive) {
      micRingMat.color.setHex(0x2effb2);
      micRingMesh.scale.setScalar(1.14);
      room.userData.setMonitorOmen('ghost_meter', '');
    } else {
      micRingMat.color.setHex(0x3b665d);
      micRingMesh.scale.setScalar(1.0);
      if (roomOmenState.monitorMode === 'ghost_meter') {
        room.userData.setMonitorOmen('normal', '');
      }
    }
    return roomOmenState.micGhostActive;
  };

  room.userData.setCocoaSteam = (active = true) => {
    roomOmenState.cocoaSteamActive = Boolean(active);
    cocoaSteamGroup.visible = roomOmenState.cocoaSteamActive;
    return roomOmenState.cocoaSteamActive;
  };

  room.userData.tickRoomOmens = (dt) => {
    updateDeskShake(dt);
    if (roomOmenState.cocoaSteamActive) {
      roomOmenState.steamPhase += dt;
      const t = roomOmenState.steamPhase;
      for (const w of steamWisps) {
        const cyc = ((t * 0.42 + w.seed) % 1.0);
        w.mesh.position.y = w.baseY + cyc * 0.036;
        w.mesh.position.x = Math.sin(t * 1.8 + w.seed) * 0.007;
        w.mat.opacity = w.baseOp * Math.sin(Math.PI * cyc);
      }
    }
    if (roomOmenState.micGhostActive) {
      roomOmenState.micPhase += dt;
      const pulse = 0.5 + 0.5 * Math.sin(roomOmenState.micPhase * 19.0);
      micRingMat.color.setRGB(0.18 + 0.25 * pulse, 0.85 + 0.15 * pulse, 0.62 + 0.22 * pulse);
    }
  };

  room.userData.getRoomOmenState = () => ({
    lampMode: roomOmenState.lampMode,
    monitorMode: roomOmenState.monitorMode,
    monitorText: roomOmenState.monitorText,
    micGhostActive: roomOmenState.micGhostActive,
    cocoaSteamActive: roomOmenState.cocoaSteamActive,
    curtainHorror: { ...curtainHorrorState },
  });

  return room;
}
