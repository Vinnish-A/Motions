// 314 only. Enter and leave on two planted feet. Targets are metres in the
// dancer frame (+X left, +Z forward). No scene objects or permanent offsets.
// Use in the host's WW.action.frame('314', ...) callback:
// driveCarousel(THREE, charAdapter, item, music, resetSprings, solveLimbIK)
// music 由宿主给：beat 整首歌第几拍（小数）、bar 几拍一小节、from/to 这支舞的起止拍、
// seconds/length 跳了几秒和一共几秒、turns 动作循环几遍。身体的节奏只按拍子算，不按秒。
// A look track can run afterwards. Cancellation simply stops sampling.
const tau = Math.PI * 2;
const { sin, cos, abs, max, min } = Math;
const mix = (a, b, w) => a + (b - a) * w;
const smooth = (t) => {
  const x = max(0, min(1, t));
  return x * x * (3 - 2 * x);
};
const lerp = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

// 双脚分开踩实、双手在体侧的站姿。每支舞和登场动作都从这里改。
export function standing() {
  return {
    weight: 1,
    hipDx: 0,
    hipDy: 0,
    hipDz: 0,
    spinYaw: 0,
    hipsRx: 0,
    hipsRy: 0,
    hipsRz: 0,
    spineRx: 0,
    spineRy: 0,
    spineRz: 0,
    chestRx: 0,
    chestRy: 0,
    chestRz: 0,
    neckRx: 0,
    neckRy: 0,
    neckRz: 0,
    headRx: 0,
    headRy: 0,
    headRz: 0,
    shLRy: 0,
    shLRz: 0,
    shRRy: 0,
    shRRz: 0,
    footL: [0.16, 0, 0],
    footR: [-0.16, 0, 0],
    toeYawL: 0.12,
    toeYawR: -0.12,
    footPitchL: 0,
    footPitchR: 0,
    kneePoleL: [0.2, 0, 1],
    kneePoleR: [-0.2, 0, 1],
    handL: [0.24, 0.91, 0.13],
    handR: [-0.24, 0.91, 0.13],
    headRelL: null,
    headRelR: null,
    poleL: [0.7, -0.7, -0.4],
    poleR: [-0.7, -0.7, -0.4],
    fingerL: null,
    fingerR: null,
    palmL: [-0.7, 0, 0.6],
    palmR: [0.7, 0, 0.6],
    allowStraightArms: false,
    gripL: 'cascade',
    gripR: 'cascade',
    smileMorph: 0.33,
  };
}

export function carouselPose(item, music) {
  // 一步是一拍；三拍子的歌一步是一小节，左一小节右一小节。
  // Leave the last steps (about 0.9 seconds) for the dismount. Stop the music-driven
  // oscillators on the accent, so the held limb doesn't change sides on exit.
  const step = music.bar === 3 ? 3 : 1, rest = step === 3 ? 3 : 2, stop = music.to - rest;
  const beat = min(stop, max(music.from, music.beat)) / step;
  const phase = Math.PI * beat;
  const sway = sin(phase),
    pulse = sin(phase) ** 2;
  // u 每一遍从 0 走到 1；pose 是停住的造型用的进度：做出来，每遍最后收回去，接下一遍不跳；最后一遍留住不收
  const pass = ((min(stop, max(music.from, music.beat)) - music.from) / (stop - music.from)) * music.turns;
  const last = pass >= music.turns - 1, u = last ? pass - music.turns + 1 : pass % 1;
  const pose = last ? u : min(1, u / 0.62) * min(1, (1 - u) / 0.34);
  const release = smooth((music.beat - stop) / rest);
  const weight = smooth(music.seconds / 0.33) * (1 - release);
  const p = {
    ...standing(),
    weight,
    hipDx: 0.065 * sway,
    hipDy: -0.05 - 0.045 * pulse,
    chestRy: 0.14 * sway,
  };
  const both = (fn) => {
    fn('L', 1);
    fn('R', -1);
  };
  function hand(side, xyz, grip = 'flat', finger = null, palm = [0, 0, 1]) {
    p['hand' + side] = xyz;
    p['grip' + side] = grip;
    p['finger' + side] = finger;
    p['palm' + side] = palm;
  }
  function byHead(side, offset, grip, finger) {
    hand(side, [0, 0, 0], grip, finger);
    p['headRel' + side] = (h) => [h.x + offset[0], h.y + offset[1], h.z + offset[2]];
  }
  function steps(height, forward, spread = 0.145) {
    both((side, s) => {
      const up = max(0, -s * sway);
      p['foot' + side] = [s * spread, height * up, forward * up];
    });
  }
  function dab(d) {
    p.hipDx = -0.135 * d;
    p.hipDy = -0.184 + 0.085 * (1 - abs(d));
    p.chestRz = 0.28 * d;
    p.headRy = -0.52 * d;
    p.headRx = 0.32;
    both((side, s) => {
      const k = (1 + s * d) / 2;
      p['foot' + side] = [0.3 * s, 0, -0.045 * s * d];
      // Folded forearm ends below the collarbone. Only the far arm shoots up.
      hand(
        side,
        lerp([s * 0.043, 0.99, 0.33], [0.61 * s, 1.49, 0.085], k),
        'flat',
        [0.85 * d, 0.46, 0.08],
        [0, -1, 0],
      );
      p['pole' + side] = [s, 0.1, -0.32];
    });
    p.allowStraightArms = true;
  }
  function lunge(d) {
    p.hipDx = 0.154 * d;
    p.hipDy = -0.215 + 0.04 * cos(phase * 4);
    p.chestRz = 0.27 * d;
    p.headRz = -0.26 * d;
    both((side, s) => {
      const k = (1 + d * s) / 2;
      p['foot' + side] = [s * 0.335, 0, 0.02];
      p['kneePole' + side] = [s * 0.64, 0, 0.78];
      byHead(
        side,
        [
          s * (mix(0.575, 0.036, k) + 0.108 * sin(Math.PI * k)),
          mix(-0.106, 0.225 + 0.012 * sin(phase * 4), k) + 0.21 * sin(Math.PI * k),
          0.04,
        ],
        'flat',
        [s * (1 - 2 * k), 0.04, 0],
      );
      p['palm' + side] = [0, -1, 0];
      p['pole' + side] = [s, 0.2, -0.12];
    });
  }
  function diamond(v) {
    const a = tau * v;
    p.hipDx = 0.103 * sin(a);
    p.hipDz = 0.055 * cos(a);
    both((side, s) => {
      const tap = max(0, -s * sin(a));
      p['foot' + side] = [s * (0.13 + 0.12 * tap), 0.073 * tap, 0.2 * cos(a) * tap];
      hand(side, [0.35 * sin(a) + s * 0.165, 1.21 + 0.26 * s * sin(a), 0.245], 'fan', [sin(a), 0.55, 0.08]);
    });
  }
  function debut() {
    const open = smooth((pose - 0.25) / 0.19);
    p.smileMorph = 0;
    p.hipDy = -0.163 - 0.046 * pulse;
    p.hipDz = 0.128 * pulse * open;
    p.chestRx = -0.25 * pulse * open;
    both((side, s) => {
      p['foot' + side] = [0.3 * s, 0, 0];
      hand(
        side,
        lerp([s * 0.115, 1.18, 0.34], [s * (0.435 - 0.16 * pulse), 0.96 + 0.15 * pulse, 0.22], open),
        open > 0.6 ? 'fist' : 'peace',
        [s * 0.22, 1, 0],
      );
    });
  }
  function tornado(v) {
    const spin = smooth((v - 0.3) / 0.61);
    p.spinYaw = tau * spin;
    const kick = sin(Math.PI * spin);
    p.hipDx = 0.095 * kick;
    p.footR = [-0.14, 0.345 * kick, 0.33 * kick];
    both((side, s) =>
      hand(side, [s * (0.13 + 0.398 * smooth(pose / 0.3)), 1.14 + s * 0.39 * sin(spin * tau), 0.22], 'flat', [
        s,
        0.16,
        0,
      ]),
    );
  }

  switch (item.id) {
    case 'fn_floss': {
      const a = 3 * tau * u,
        swing = sin(a);
      p.hipDx = -0.142 * swing;
      p.hipDy = -0.057;
      p.chestRz = -0.29 * swing;
      p.allowStraightArms = true;
      both((side, s) => {
        // Sweep both hands together. On the return, the outside hand passes
        // behind the hip and the inside one stays in front.
        const back = smooth((s * swing - 0.27) / 0.61) * smooth((0.52 - cos(a)) / 0.54);
        hand(
          side,
          [
            0.395 * swing + 0.13 * s + 0.073 * s * sin(back * Math.PI),
            0.798 + 0.119 * abs(swing),
            mix(0.187, -0.18, back),
          ],
          'fist',
          [0.64 * swing, -0.83, 0],
        );
      });
      break;
    }
    case 'fn_best_mates':
      steps(0.245, 0.21);
      both((side, s) => {
        hand(side, [s * 0.284 + 0.122 * sway, 1.097 + 0.047 * pulse, 0.23], 'flat', [0.34 * sway, -0.9, 0.26]);
        p['pole' + side] = [s, 0.76, -0.33];
      });
      break;
    case 'fn_fresh_carlton':
      p.hipDx = 0.123 * sway;
      p.hipDy = -0.094;
      p.chestRy = 0.35 * sway;
      steps(0.083, 0.06);
      both((side, s) => hand(side, [0.374 * sway + s * 0.118, 1.01 + 0.16 * pulse, 0.325 + 0.038 * s], 'fist'));
      break;
    case 'fn_get_griddy': {
      const glasses = smooth((pose - 0.38) / 0.24);
      steps(0.083, 0.26);
      p.chestRx = 0.21;
      both((side, s) => {
        p['footPitch' + side] = 0.31 * max(0, -s * sway);
        hand(side, [0, 0, 0], glasses > 0.5 ? 'ok_eye' : 'flat', [-s * 0.74, 0.65, 0.08]);
        p['headRel' + side] = (h) =>
          lerp(
            [s * (0.27 + 0.17 * glasses), 0.84, 0.32 * sway * s],
            [h.x + s * 0.088, h.y + 0.019, h.z + 0.187],
            glasses,
          );
        p['pole' + side] = [0.79 * s, -0.63, -0.82];
      });
      break;
    }
    case 'fn_take_the_l':
      byHead('R', [-0.113, 0.152, 0.22], 'take_l', [0, 1, 0]);
      hand('L', [0.162, 0.946, 0.088], 'fist');
      p.poleR = [-0.69, -0.6, 0.33];
      steps(0.235, 0.31, 0.226);
      p.headRz = 0.142;
      break;
    case 'fn_infinite_dab':
      dab(Math.tanh(3 * sin((4 * u - 0.5) * Math.PI)));
      break;
    case 'fn_make_it_rain': {
      const flick = smooth((beat % 1) / 0.57) - smooth(((beat % 1) - 0.57) / 0.43);
      p.headRx = 0.31;
      hand('L', [0.066, 1.026, 0.302], 'flat', [-0.7, 0, 0.57], [0, 1, 0]);
      hand(
        'R',
        [-0.344 * flick + 0.04, 1.092 + 0.163 * sin(Math.PI * flick), 0.31 + 0.109 * flick],
        'fan',
        [-0.76, 0.41, 0.55],
        [0, -1, 0],
      );
      break;
    }
    case 'fn_slow_clap_salute': {
      const salute = smooth((pose - 0.53) / 0.26);
      const clap = 0.025 + 0.234 * cos(u * tau * 1.5) ** 2;
      hand('L', lerp([clap, 1.105, 0.324], [0.156, 0.94, 0.083], salute), 'flat', [0, 0.85, 0.44], [-1, 0, 0]);
      hand('R', [0, 0, 0], 'salute', [salute, 0.84 - 0.55 * salute, 0.06]);
      p.headRelR = (h) => lerp([-clap, 1.105, 0.324], [h.x - 0.161, h.y + 0.066, h.z + 0.181], salute);
      p.poleR = [-1, -0.67 + 0.67 * salute, -0.24];
      break;
    }
    case 'fn_waterworks_jubilation': {
      const cheer = smooth((pose - 0.37) / 0.28);
      const spring = cheer * max(0, sin(phase * 2));
      p.hipDy = mix(-0.22, -0.032, cheer) + 0.092 * spring;
      p.smileMorph = 0.94 * cheer;
      p.headRx = 0.23 - 0.4 * cheer;
      both((side, s) => {
        p['foot' + side] = [s * 0.15, 0.108 * spring, 0];
        hand(side, [0, 0, 0], 'fist', [s * 0.16, 1, 0.12]);
        p['headRel' + side] = (h) =>
          lerp(
            [h.x + s * 0.102, h.y - 0.027 + s * 0.024 * sway, h.z + 0.171],
            [h.x + s * 0.315, h.y + 0.305 + 0.055 * s * sway, h.z + 0.042],
            cheer,
          );
      });
      break;
    }
    case 'fn_boogie_down': {
      steps(0.11, 0.14);
      const pointK = smooth(sin(phase * 0.5) * 0.5 + 0.5);
      p.headRx = -0.18 * pointK;
      hand('L', [0.17 + 0.05 * cos(2 * phase), 1.06 + 0.06 * sin(2 * phase), 0.14], 'fist');
      hand('R', lerp([-0.17 - 0.05 * cos(2 * phase), 1.06 - 0.06 * sin(2 * phase), 0.14], [-0.38, 1.62, 0.15], pointK), pointK > 0.45 ? 'point' : 'fist', [-0.45, 0.92, 0]);
      break;
    }
    case 'fn_default_dance':
      steps(0.157, 0.155);
      both((side, s) =>
        hand(
          side,
          [s * 0.224 + 0.113 * sway, 1.078 + s * 0.113 * cos(2 * phase), 0.33 + s * 0.09 * sin(2 * phase)],
          'fist',
        ),
      );
      break;
    case 'fn_orange_justice':
      p.hipDy = -0.136 - 0.09 * pulse;
      both((side, s) => {
        p['kneePole' + side] = [s * 0.81 * sway, 0, 1];
        hand(side, [s * (0.193 + 0.317 * sway), 1.077 + 0.156 * sway, 0.26 + s * 0.071], 'fan', [
          s * sway,
          0.6,
          0.54,
        ]);
      });
      break;
    case 'fn_hype_shoot':
      p.hipDx = 0.107;
      p.footR = [-0.166, 0.296 * pulse, 0.434 * pulse];
      hand('R', [-0.31, 1.46 - 0.61 * pulse, 0.25], 'fist');
      hand('L', [0.29, 1.03, -0.1], 'fist');
      break;
    case 'fn_billy_bounce':
      steps(0.248, 0.164);
      both((side, s) => {
        p['toeYaw' + side] = s * (0.17 + 0.62 * max(0, -s * sway));
        hand(side, [s * 0.23, 0.921 + s * 0.116 * sway, 0.28 * s * sway], 'fist');
      });
      break;
    case 'fn_ride_the_pony':
      p.hipDy = -0.222 - 0.07 * pulse;
      hand('R', [-0.33 + 0.12 * sin(phase * 2), 1.448, 0.205 + 0.107 * cos(phase * 2)], 'fist');
      hand('L', [0.111, 0.945, 0.371], 'fist');
      steps(0.106, 0.19);
      break;
    case 'fn_crowning_achievement': {
      const bow = sin(Math.PI * min(1, u / 0.52));
      const lift = smooth((pose - 0.44) / 0.36);
      p.chestRx = 0.31 * bow;
      p.spineRx = 0.32 * bow;
      p.hipDy = -0.09 * bow - 0.04;
      both((side, s) =>
        hand(
          side,
          [s * (0.122 + 0.128 * sin(lift * Math.PI)), 1.067 - 0.19 * bow + 0.53 * lift, 0.366 - 0.258 * lift],
          'flat',
          [-s * 0.3, 0.43, 0.75],
          [0, 1, 0],
        ),
      );
      break;
    }
    case 'fn_laugh_it_up':
      p.smileMorph = 1;
      p.spineRx = -0.13 + 0.4 * sin(phase);
      p.chestRx = -0.06 + 0.113 * sin(phase * 6);
      hand('L', [0.064, 1.016, 0.189], 'flat', [-1, 0, 0]);
      hand('R', [-0.254, 1.186 + 0.11 * sway, 0.437], 'point', [0, 0, 1]);
      break;
    case 'fn_t_pose':
      p.hipDx = p.chestRy = 0;
      p.hipDy = -0.015;
      p.allowStraightArms = true;
      both((side, s) => {
        hand(side, [s * 0.68, 1.255, 0], 'flat', [s, 0, 0], [0, -1, 0]);
        p['foot' + side] = [s * 0.084, 0, 0];
      });
      break;
    case 'street_dab_groove':
      dab(smooth((pose - 0.17) / 0.33));
      break;
    case 'street_thomas_groove': {
      // Both soles land before the hands release. The torso folds far
      // enough for the palms to carry weight below the shoulder sockets.
      const drop = smooth((pose - 0.02) / 0.36);
      const a = tau * smooth((u - 0.32) / 0.56);
      p.hipDy = -0.582 * drop;
      p.hipDx = 0.066 * sin(a);
      p.hipDz = -0.12 * drop;
      p.hipsRx = 1.2 * drop;
      p.spineRx = 0.186 * drop;
      p.headRx = -0.53 * drop;
      p.chestRy = 0;
      both((side, s) => {
        const up = max(0, s * sin(a));
        p['foot' + side] = [s * (0.175 + 0.487 * up), 0.138 * up, -0.17 * drop + 0.345 * sin(2 * a) * up];
        hand(side, [s * 0.196, 0.94 - 0.926 * drop, 0.16 + 0.118 * drop], 'flat', [s * 0.44, 0, 0.91], [0, -1, 0]);
      });
      break;
    }
    case 'street_toprock_sixstep':
      steps(0.094, 0.258);
      both((side, s) => {
        p['foot' + side][0] -= 0.226 * s * max(0, -s * sway);
        hand(side, [s * (0.327 + 0.19 * pulse), 1.026 + 0.195 * pulse, 0.16], 'fan', [s, 0.21, 0.24]);
      });
      break;
    case 'street_locking_point': {
      const hit = smooth((pose - 0.58) / 0.17);
      p.hipDy -= 0.105 * hit;
      both((side, s) =>
        hand(
          side,
          lerp(
            [s * (0.31 + 0.116 * sin(2 * phase)), 1.28 + 0.158 * cos(phase * 2), 0.16],
            s > 0 ? [0.18, 0.913, 0.105] : [-0.199, 1.178, 0.534],
            hit,
          ),
          hit > 0.6 && s < 0 ? 'point' : 'fist',
          [0, 0, 1],
        ),
      );
      break;
    }
    case 'street_waacking_vogue': {
      const freeze = smooth((pose - 0.55) / 0.24);
      both((side, s) => {
        hand(
          side,
          lerp(
            [s * 0.338, 1.252 + s * 0.359 * sin(phase * 2), 0.267 * s * cos(phase * 2)],
            [s * 0.122, 1.298 + s * 0.238, 0.217],
            freeze,
          ),
          'flat',
          [-s, 0.04, 0.1],
        );
        p['pole' + side] = [0.5 * s, -0.42, -1];
      });
      break;
    }
    case 'zombie_thriller_dance': {
      const dir = Math.tanh(2.9 * sin(phase * 0.5));
      p.hipDx = 0.14 * dir;
      p.hipDy = -0.126 - 0.035 * pulse;
      p.chestRx = 0.285;
      p.chestRy = 0.22 * dir;
      p.chestRz = -0.16 * dir;
      p.headRy = 0.48 * dir;
      p.smileMorph = 0;
      both((side, s) => {
        const lead = (1 + s * dir) / 2;
        p['sh' + side + 'Rz'] = s * (0.135 + 0.095 * s * sway);
        p['foot' + side] = [s * 0.191 + 0.103 * dir, 0.078 * max(0, s * sway), 0.066 * s];
        hand(
          side,
          [0.445 * dir + 0.141 * s, 1.009 + 0.106 * lead + 0.046 * sway, 0.386 - 0.09 * lead],
          'claw',
          [0.24 * dir, -0.95, 0.15],
          [0, -0.22, -0.94],
        );
        p['pole' + side] = [s * 0.5 + 0.32 * dir, 0.76, -0.75];
      });
      break;
    }
    case 'social_shake_laser_rain':
      both((side, s) => {
        const whip = sin(phase * 2);
        hand(side, [s * (0.163 + 0.294 * whip), 1.062 + s * 0.129 * cos(phase * 2), 0.27 + 0.064 * s], 'peace', [
          0.74 * s * whip,
          0.365,
          0.627,
        ]);
      });
      p.chestRy = 0.38 * sway;
      break;
    case 'kpop_body_wave':
      // 波浪从胸口往下传到胯，手顺着腰侧滑；最后一遍停在单手比耶
      p.chestRx = -0.26 * sin(phase);
      p.spineRx = -0.2 * sin(phase - 0.9);
      p.hipsRx = 0.2 * sin(phase - 1.8);
      p.hipDz = 0.06 * sin(phase - 1.8);
      p.hipDy = -0.09;
      both((side, s) => hand(side, [s * 0.225, 1.0 + 0.1 * sin(phase - 0.9), 0.15], 'flat', [-s * 0.4, 0.5, 0.6]));
      if (pose > 0.6) hand('R', lerp(p.handR, [-0.3, 1.5, 0.24], smooth((pose - 0.6) / 0.3)), 'peace', [0.1, 1, 0]);
      break;
    case 'ballet_swan_pirouette': {
      // 小碎步，双臂圆着举过头顶，再单脚转一圈
      const turn = smooth((u - 0.45) / 0.4), up = sin(Math.PI * turn);
      p.spinYaw = tau * turn;
      p.hipDx = 0.03 * sway - 0.05 * up;
      p.hipDy = -0.02;
      p.chestRy = 0;
      p.footL = [0.07, 0.03 * max(0, -sway), 0];
      p.footR = [-0.07 + 0.02 * up, 0.03 * max(0, sway) + 0.26 * up, 0.06 * up];
      p.kneePoleR = [-0.2 - 0.7 * up, 0, 1 - 0.5 * up];
      both((side, s) => {
        const crown = smooth(pose / 0.4);
        hand(side, lerp([s * 0.3, 1.0, 0.26], [s * 0.17, 1.72, 0.16], crown), 'cascade', [-s * 0.8, 0.45, 0.1], [0, -1, 0]);
        p['pole' + side] = [s, 0, -0.1];
      });
      break;
    }
    case 'tango_head_snap': {
      // 大弓步架着手，每小节头猛甩到另一边
      const dir = Math.tanh(5 * sin(phase + 0.35));
      p.hipDx = 0.12 * dir;
      p.hipDy = -0.17;
      p.chestRz = -0.1 * dir;
      p.headRy = 0.85 * dir;
      p.headRz = -0.1 * dir;
      p.smileMorph = 0;
      both((side, s) => { p['foot' + side] = [s * 0.29, 0, 0.05 * s]; });
      hand('L', [0.5, 1.4 + 0.05 * pulse, 0.2], 'flat', [0.8, 0.5, 0.1], [0, -1, 0]);
      hand('R', [-0.13, 1.18, 0.33], 'flat', [0.9, 0.1, 0.2], [0, -1, 0]);
      break;
    }
    case 'xinjiang_neck_slide':
      // 肩膀不动，脖子左右平移；一手托在头顶，一手托在胸前，慢慢转一圈
      p.hipDx = 0.02 * sway;
      p.hipDy = -0.04;
      p.chestRy = 0;
      p.spinYaw = tau * smooth((u - 0.5) / 0.5);
      p.neckRz = 0.24 * sin(phase * 2);
      p.headRz = -0.24 * sin(phase * 2);
      p.smileMorph = 0.8;
      byHead('L', [0.13, 0.27, 0.06], 'fan', [-0.8, 0.3, 0.2]);
      p.palmL = [0, 1, 0];
      p.poleL = [1, 0.1, -0.1];
      hand('R', [-0.04, 1.17, 0.32], 'fan', [0.8, 0.4, 0.2], [0, 1, 0]);
      steps(0.05, 0.03, 0.09);
      break;
    case 'dunhuang_pipa': {
      // 胯往一边顶出去，一条腿勾在身后，双手反到脑后拨弦
      const lean = smooth(pose / 0.35);
      p.hipDx = 0.075 * lean;
      p.hipDy = -0.06 - 0.03 * pulse;
      p.chestRz = -0.24 * lean;
      p.headRz = 0.2 * lean;
      p.chestRy = 0.1 * sway * (1 - lean);
      p.footR = [-0.12, 0.28 * lean, -0.24 * lean];
      byHead('L', [0.24, 0.13 + 0.03 * sin(phase * 2), -0.1], 'fan', [-0.6, 0.6, 0]);
      byHead('R', [-0.24, 0.03 - 0.03 * sin(phase * 2), -0.12], 'fan', [0.7, 0.3, 0]);
      both((side, s) => { p['pole' + side] = [s, 0.2, 0.1]; });
      break;
    }
    case 'jile_jingtu_butterfly':
      steps(0.105, 0.118, 0.092);
      both((side, s) => {
        p['toeYaw' + side] = s * (0.17 + 0.68 * cos(phase * 2));
        p['kneePole' + side] = [s * 0.49 * cos(phase * 2), 0, 1];
        hand(
          side,
          [s * (0.24 + 0.133 * pulse), 1.215 + s * 0.209 * sway, 0.209],
          'fan',
          [sin(2 * phase) * s, cos(2 * phase), 0.26],
          [s * cos(2 * phase), -sin(2 * phase), 0.38],
        );
      });
      break;
    case 'dorm_hoodie_happy_dance':
      steps(0.103, 0.12);
      both((side, s) => hand(side, [s * (0.222 + 0.072 * pulse), 1.407 + 0.253 * s * sway, 0.124], 'fist'));
      p.headRy = -0.4 * (1 - smooth((pose - 0.47) / 0.26));
      p.smileMorph = 0.95;
      break;
    case 'ape_scratch_head_groove':
    case 'xianren_baboon':
      lunge(Math.tanh(2.2 * sin(2 * tau * u)));
      break;
    case 'diamond_step':
      diamond(2 * u);
      break;
    case 'mengnan_c_debut':
      debut();
      break;
    case 'qinwang_tornado':
      tornado(u);
      break;
    case 'grand_medley': {
      const open = smooth(pose / 0.24),
        sweep = smooth((u - 0.13) / 0.34);
      const heart = smooth((pose - 0.68) / 0.19);
      p.hipDy = -0.071 - 0.133 * (1 - open) * pulse;
      p.chestRx = -0.21 * pulse * (1 - open);
      p.spinYaw = tau * sweep;
      p.smileMorph = 0.15 + 0.74 * heart;
      both((side, s) => {
        const arm = lerp([s * 0.112, 1.21, 0.318], [s * 0.464, 1.074 + s * 0.298 * sin(tau * sweep), 0.129], open);
        hand(side, lerp(arm, [s * 0.061, 1.136, 0.265], heart), heart > 0.38 ? 'heart' : 'fan', [
          -s * 0.44,
          0.83,
          0.24,
        ]);
        p['foot' + side] = [s * (0.264 - 0.142 * open), 0.076 * max(0, -s * sway) * (1 - heart), 0.042 * s];
      });
      break;
    }
    default:
      throw new RangeError('Unknown carousel dance: ' + item.id);
  }
  // Keep the support foot still while the free foot closes, then switch.
  // The host lerps root and target amplitudes by weight. Complete full turns
  // before the release so wrapping the heading cannot unwind the spin.
  const first = p.footL[1] > p.footR[1] ? 1 : -1;
  const transfer = -first * sin(release * tau);
  p.hipDx += 0.106 * transfer;
  both((side, s) => {
    const step = smooth((release - (s === first ? 0 : 0.5)) / 0.5);
    const foot = p['foot' + side];
    const close = lerp(foot, [s * 0.13, 0, 0], step);
    close[1] += 0.033 * sin(step * Math.PI);
    p['foot' + side] = close;
  });
  p.hipDy -= 0.044 * sin(Math.PI * release);
  return p;
}

// Keep flexion tied to shoulder–wrist distance for the dance. Using a
// normalized forearm direction as a second wrist position folds raised arms
// back into the head. Only the current pose is written, never the rig limits.
function elbowAngle(a, b, distance, straight) {
  const cosine = (distance ** 2 - a * a - b * b) / (2 * a * b);
  return min((118 * Math.PI) / 180, max(straight ? 0 : 0.185, Math.acos(max(-1, min(1, cosine)))));
}

export function driveCarousel(THREE, dancer, item, music, resetSprings, solveLimbIK) {
  return drivePose(THREE, dancer, carouselPose(item, music), music.seconds, resetSprings, solveLimbIK);
}

export function drivePose(THREE, dancer, p, seconds, resetSprings, solveLimbIK) {
  const { Vector3: V, Quaternion: Q, Euler } = THREE;
  const { armU, armL, legU, legL, baseAnkleY } = dancer.limbDims;
  const w = p.weight;
  const v = (xyz) => new V(...xyz);
  const rotation = (x, y, z) => new Q().setFromEuler(new Euler(x * w, y * w, z * w));
  const pos = (bone) => dancer.getCharPos(bone, new V());
  const hips = rotation(p.hipsRx, p.hipsRy, p.hipsRz);
  const spine = rotation(p.spineRx, p.spineRy, p.spineRz);
  const chest = rotation(p.chestRx, p.chestRy, p.chestRz);
  const rib = hips.clone().multiply(spine).multiply(chest);
  const left = rotation(0, p.shLRy, p.shLRz);
  const right = rotation(0, p.shRRy, p.shRRz);
  dancer.setHipsOffset(w * p.hipDx, w * p.hipDy, w * p.hipDz, p.spinYaw);
  dancer.setBoneQuat('hips', hips);
  dancer.setBoneQuat('spine', spine);
  dancer.setBoneQuat('chest', chest);
  dancer.setBoneQuat('upperChest', new Q());
  dancer.setBoneQuat('neck', rotation(p.neckRx, p.neckRy, p.neckRz));
  dancer.setBoneQuat('head', rotation(p.headRx, p.headRy, p.headRz));
  dancer.setBoneQuat('shoulderL', left);
  dancer.setBoneQuat('shoulderR', right);
  dancer.syncKinematics();

  // If a wide stance or the last step would pull the support ankle up,
  // soften the supporting knee before solving either pair of limbs.
  const feet = {};
  let sink = 0;
  for (const [side, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const foot = v(p['foot' + side]).lerp(new V(s * 0.13, 0, 0), smooth(1 - seconds / 0.33));
    foot.y += baseAnkleY;
    feet[side] = foot;
    const delta = pos('upperLeg' + side).sub(foot);
    const reach = 0.994 * (legU + legL);
    const height = Math.sqrt(max(0, reach * reach - delta.x ** 2 - delta.z ** 2));
    sink = max(sink, (delta.y - height) * smooth(1 - (foot.y - baseAnkleY) / 0.048));
  }
  if (sink > 0) {
    dancer.setHipsOffset(w * p.hipDx, w * p.hipDy - min(sink, 0.085), w * p.hipDz, p.spinYaw);
    dancer.syncKinematics();
  }
  const head = pos('head'),
    skull = head.clone().add(new V(0, 0.045, 0.018));
  const wristTwist = {};
  for (const [side, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const socket = pos('upperArm' + side);
    const hand = v(p['headRel' + side]?.(head) ?? p['hand' + side]);
    hand.lerp(new V(s * 0.23, 0.86, 0.13), 1 - w);
    // Lift/lower high targets around the temple, never through the eyes.
    if (hand.y > head.y - 0.095 && hand.y < head.y + 0.161 && hand.z < head.z + 0.158) {
      const arc = max(0, 0.177 - abs(hand.x - head.x));
      hand.x +=
        s *
        arc *
        smooth((hand.y - head.y + 0.095) / 0.06) *
        smooth((head.y + 0.161 - hand.y) / 0.065) *
        smooth((head.z + 0.158 - hand.z) / 0.05);
    }
    const clearance = hand.clone().sub(skull);
    if (clearance.length() < 0.161) hand.copy(skull).addScaledVector(clearance.normalize(), 0.161);
    const finger = p['finger' + side];
    const arm = solveLimbIK(THREE, {
      kind: 'arm',
      side,
      rootPos: socket,
      targetPos: hand,
      parentQuat: rib.clone().multiply(s === 1 ? left : right),
      poleVec: v(p['pole' + side]).lerp(new V(0.68 * s, -0.67, -0.64), 1 - w),
      palmDir: v(p['palm' + side]).lerp(new V(-s, 0, 0.26), 1 - w),
      fingerDir: finger ? v(finger).lerp(new V(0.07 * s, -1, 0.16), 1 - w) : null,
      allowStraight: p.allowStraightArms,
      lenU: armU,
      lenL: armL,
    });
    const flex = elbowAngle(armU, armL, socket.distanceTo(hand), p.allowStraightArms);
    dancer.setBoneQuat('upperArm' + side, arm.dqUpper);
    const elbow = rotationY(-s * flex);
    dancer.setBoneQuat('lowerArm' + side, elbow);
    // Keep the salute fingers collinear with the forearm and aim the OK
    // circles inward. Use the current elbow frame after the flexion change.
    if (finger && ['salute', 'ok_eye'].includes(p['grip' + side])) {
      const forearm = rib
        .clone()
        .multiply(s === 1 ? left : right)
        .multiply(arm.dqUpper)
        .multiply(elbow);
      const aim = v(finger).normalize().applyQuaternion(forearm.invert());
      const swing = new Q().setFromUnitVectors(new V(s, 0, 0), aim);
      const angle = swing.angleTo(new Q());
      if (angle > 0.66) swing.slerp(new Q(), 1 - 0.66 / angle);
      const twist = new Q().setFromAxisAngle(new V(s, 0, 0), (arm.wristTwistDeg * Math.PI) / 180);
      arm.dqEnd.slerp(swing.multiply(twist), w);
    }
    dancer.setBoneQuat('hand' + side, arm.dqEnd);
    wristTwist[side] = arm.wristTwistDeg;
    dancer.setGrip(side, w < 0.12 ? 'cascade' : p['grip' + side]);

    const foot = feet[side];
    const yaw = mix(0.12 * s, p['toeYaw' + side], w);
    const leg = solveLimbIK(THREE, {
      kind: 'leg',
      side,
      rootPos: pos('upperLeg' + side),
      targetPos: foot,
      poleVec: v(p['kneePole' + side]),
      parentQuat: hips,
      lenU: legU,
      lenL: legL,
      toeDir: new V(sin(yaw), sin(p['footPitch' + side] * w), cos(yaw)).normalize(),
      footUp: new V(0, 1, 0),
    });
    dancer.setBoneQuat('upperLeg' + side, leg.dqUpper);
    dancer.setBoneQuat('lowerLeg' + side, leg.dqLower);
    dancer.setBoneQuat('foot' + side, leg.dqEnd);
  }
  function rotationY(angle) {
    return new Q().setFromAxisAngle(new V(0, 1, 0), angle);
  }
  dancer.setSmile(mix(0.3, p.smileMorph, w));
  dancer.updateMatrices(resetSprings);
  return { ...dancer.measurePoseMetrics(), leftWristTwistDeg: wristTwist.L, rightWristTwistDeg: wristTwist.R };
}
