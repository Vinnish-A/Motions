import * as T from 'three';
const { sin, cos, PI, abs, min, max } = Math;
const { lerp, smoothstep: ramp } = T.MathUtils;
const v = () => new T.Vector3();

// 发际线中间略偏左，往太阳穴逐渐降低。发根和短绒都贴在同一层头皮上。
function crown(out, angle, phi, depth) {
  const r = sin(phi), h = cos(phi);
  return out.set((.091 + depth) * r * sin(angle), .073 + (.129 + depth) * h,
    .011 + (.105 + depth) * r * cos(angle));
}

function hairline(head) {
  const geom = new T.BufferGeometry(), coords = [], colors = [], indices = [];
  const cols = 128, rows = 26, point = v();
  for (let i = 0; i <= cols; i++) {
    const a = 2 * PI * (i / cols - .5);
    const edge = .89 + .46 * ramp(abs(a), .34, 1.18) + .76 * ramp(abs(a), 1.22, 2.8)
      + .016 * sin(17 * a) + .012 * sin(37 * a);
    for (let j = 0; j <= rows; j++) {
      crown(point, a, j / rows * edge, 0);
      coords.push(point.x, point.y, point.z);
      const gap = Math.abs(point.x + .009 + point.z * .055);
      const shade = .003 + .003 * sin(63 * a) ** 2 + .035 * (1 - ramp(gap, 0, .004));
      colors.push(shade, shade * .84, shade * .82);
      const k = i * (rows + 1) + j;
      if (i < cols && j < rows) indices.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);
    }
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(coords,3));
  geom.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  head.add(new T.Mesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.84})));
}

export function hair(pivot, head) {
  let seed = 313;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const locks = [], colors = [], indices = [];
  const count = 222, rows = 39, roots = 14, strands = 5;
  hairline(head);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1, fine = i < 24, swept = i >= 24 && i < 70;
    const a = fine ? .056 + .386 * rand() + side*.085 : swept ? .53 + .39 * rand()+side*.097 : .99 + (i - 70 + rand()) * (PI - .99) / (count - 70);
    const r = rand(), phase = rand() * 2 * PI;
    const w = fine ? .00045 + r * .00085 : .0033 + .0039 * rand();
    const length = fine ? .14 + .23 * rand() : .40 + .23 * rand() + .085 * r - side*.047;
    const band = [], scalp = [];
    // 前额这几缕从发缝两侧往太阳穴分开，靠近眉骨时贴脸，发梢才散开。
    const top = 1.39 + .18 * rand();
    for (let j = 0; j <= roots; j++) {
      const t = j / roots;
      const sweep = swept ? (.54 + .10 * sin(phase)) * (1 - ramp(t, .34, 1)) : 0;
      const angle = side * (a - sweep + .034 * cos(t*4+phase));
      const root = crown(v(),angle,t*top,.001 + .0015 * sin(t*PI) + .008 * r);
      root.x += (-.009 + side * .002) * (1-ramp(t,.08,.93));
      scalp.push(root);
    }
    for (let k = 0; k < strands; k++) {
      const width = k ? w * (.034 + .105 * rand()) : w;
      const offset = k ? (rand() - .5) * 3.1 : 0;
      band.push({offset,width,shorter:rand()*.18,bend:rand()-.5});
      const shade = .002 + rand() ** 3 * .011;
      for (let j = 0; j <= rows; j++) {
        const h = colors.length / 3;
        const t = j / rows, c = shade * (.75 + .25 * ramp(t, .07, .5));
        for (let l=0; l<2; l++) colors.push(c*.88,c*.89,c);
        if (j<rows) indices.push(h,h+1,h+2,h+1,h+3,h+2);
      }
    }
    locks.push({fine,side,a,w,phase,length,band,scalp,r});
  }

  const g = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage);
  const normals = new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage);
  g.setIndex(indices);
  g.setAttribute('position',pos);
  g.setAttribute('normal',normals);
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh = new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.52}));
  mesh.frustumCulled = false;
  mesh.name = 'wet-hair';
  pivot.add(mesh);
  const mat = new T.Matrix4(), point = v(), dir = v(), across = v(), n = v(), widthAxis = v();
  const path = Array.from({length:rows+1}, v);
  const base = path[roots], start = v(), bend = v(), end = v(), shoulder = v();
  return p => {
    head.updateWorldMatrix(true,false);
    mat.copy(pivot.matrixWorld).invert().multiply(head.matrixWorld);
    const inverse=mat.clone().invert();
    const sh = p.b.at('upperChest'), chest = p.b.at('chest'), hip = p.b.at('hips');
    const crawl = p.S.id==='stair_crawl', speed = min(1, p.m.speed * .35);
    const slope = crawl ? p.S.slope : 0;
    const arms = ['L','R'].map(side => {
      const root = p.b.at('upperArm'+side);
      const arm = p.b.at('lowerArm'+side).sub(root);
      const inward = new T.Vector3(-arm.z,0,arm.x).normalize().multiplyScalar(side==='L'?1:-1);
      return {root,arm,len:arm.lengthSq(),inward,raised:ramp(arm.z,.055,.145)};
    });
    const up = sh.clone().sub(hip).normalize();
    const back = new T.Vector3(0,up.z,-up.y).normalize();
    const bent = crawl ? 1 : ramp(up.z,.4,.93);
    const delta = v(), onArm = v();
    let offset = 0;
    for (const {fine,side,a,w,phase,length,band,scalp,r} of locks) {
      for (let j=0; j<=roots; j++) {
        path[j].copy(scalp[j]);
        if(fine && side<0) path[j].x+=.009*ramp(j/roots,.55,1);
        path[j].applyMatrix4(mat);
      }
      const dx=side*sin(a), dz=cos(a), front=a<1.16;
      const t0 = p.now * (1.18 + .24*r) + phase;
      const lift=ramp(p.S.gaze,.63,.87);
      const part = abs(p.S.eye) * (side === Math.sign(p.S.eye) ? .021 : 0)
        + (side<0 && fine ? .005*lift : 0);
      const drift = .013 * sin(t0) + .009 * sin(2.12*t0);
      const wind = speed * (.025 + .072*r);
      start.copy(base).sub(path[roots-2]).normalize().multiplyScalar(length * .16).add(base);
      end.copy(base);
      end.y -= length;
      if (front) {
        // 口裂拉开时，下巴顶开的几缕短发从两旁滑下。
        const partLip = fine ? .025*ramp(p.S.jaw,.16,.92) : 0;
        const x = side * (fine ? .056+partLip : .070+.042*r)+.012;
        const edge = max(sh.z,chest.z) + .144 + .021*r;
        end.x = lerp(base.x, chest.x+x, fine ? .43 : .64) + side * part + drift;
        end.z = fine ? base.z + .024 : max(edge,base.z-.012) + .016*sin(t0);
        bend.copy(base).lerp(end,.54);
        bend.x += side * (.011+.012*r+part+partLip);
        bend.z = max(base.z+.042,end.z+.02,edge);
        start.z = max(start.z,base.z+.008);
      } else {
        // 后脑的头发沿脊背铺开。趴低时搭在背脊上的一绺和从肩旁垂下的长度各不相同。
        const drape = ramp(a,1.47,1.91) * bent;
        shoulder.copy(sh).addScaledVector(back,.14+.034*r);
        end.x = lerp(base.x,hip.x + .135*dx,.68) + dx*.031 + drift;
        end.z = min(hip.z-.165,sh.z-.164) - wind - .023*r;
        if (bent>0) {
          end.x = lerp(end.x,sh.x+side*(.163+.064*r),bent*(1-drape));
          end.z = lerp(end.z,base.z-.093-wind,bent*(1-drape));
          end.z = lerp(end.z,hip.z+(.49-length)*.92-.026*r,drape);
          const along = ramp(end.z,hip.z,sh.z);
          const contact = lerp(hip.y,sh.y,along)+.106+.017*r-.035*dx*dx
            - max(0,hip.z-end.z)*.48;
          end.y = lerp(end.y,contact,drape);
        }
        bend.copy(shoulder).lerp(end,.45);
        bend.x = lerp(base.x,end.x,.57) + dx*.025;
        bend.z -= .057;
        start.x += dx * (.015+.021*r) * (1-drape);
        start.y = lerp(start.y,shoulder.y-.003,drape);
        start.z = lerp(start.z,base.z-.079,drape);
        bend.y = lerp(bend.y,lerp(shoulder.y,end.y,.57)-.008,drape);
        const toSide = bent*(1-drape);
        bend.x = lerp(bend.x,sh.x+side*(.213+.021*r),toSide);
        start.x += side*.051*toSide;
        if (drape) {
          // 俯身时，后脑贴头皮的弧和垂下的长发在颈后共用一条切线。
          for (let j=roots-4; j<=roots; j++) {
            const q = (j-roots+5)/5;
            path[j].x += dx*.013*q*q*drape;
            path[j].z -= .036*q*q*drape;
            path[j].y += .021*q*q*drape;
          }
          start.z -= .045*drape;
          start.y += .004*drape;
        }
      }
      for(let j=roots+1;j<=rows;j++) {
        const t=(j-roots)/(rows-roots), u=1-t, swing=ramp(t,0,.37);
        point.copy(base).multiplyScalar(u*u*u).addScaledVector(start,3*t*u*u)
          .addScaledVector(bend,3*t*t*u).addScaledVector(end,t*t*t);
        point.x += swing * (.007*sin(7*t+t0) + .003*sin(15*t+phase));
        point.z += swing * (.01*sin(8*t+phase) + .004*sin(17*t+t0));
        if ((front || bent) && !fine) {
          // 前臂伸出或收回时，侧发从肩膀和袖管外侧滑下。
          const {root,arm,len,inward,raised} = arms[side>0?0:1];
          delta.subVectors(point,root);
          onArm.copy(root).addScaledVector(arm,max(0,min(1,delta.dot(arm)/len)));
          delta.subVectors(point,onArm);
          if (front && !crawl && raised>0) {
            // 手臂抬起来之前，胸前的几缕先被往里挤，手伸出去以后就搭在袖管内沿。
            const depth = max(0,.078+.008*r-delta.dot(inward));
            const rise = raised*ramp(t,0,.19)*(1-ramp(abs(delta.y),.045,.15));
            point.addScaledVector(inward,depth*rise);
          } else {
            const depth = .071+.009*r-delta.length();
            if (depth>0) point.addScaledVector(delta.normalize(),depth*bent);
          }
        }
        const floor = slope * point.z + .012;
        if(point.y < floor+.03) {
          point.z -= .8 * (floor+.03-point.y);
          point.y = max(point.y,slope*point.z+.012);
        }
        if (fine && t<.82) {
          // 短发绕开鼻梁和鼻尖，贴近镜头时仍然能看到发梢。
          point.applyMatrix4(inverse);
          const bridge = .038*Math.exp(-((point.x/.022)**2)-((point.y-.031)/.039)**2);
          const depth = .119+bridge-.38*abs(point.x);
          point.z += max(0,depth-point.z)*ramp(point.y,-.056,.0)*(1-ramp(point.y,.065,.092));
          point.applyMatrix4(mat);
        }
        path[j].copy(point);
      }

      // 每条发束沿切线连续旋转，经过肩膀时也不会突然翻面。
      for (let j=0; j<=rows; j++) {
        const f=j/rows;
        dir.subVectors(path[min(rows,j+1)],path[max(0,j-1)]).normalize();
        if (j<=roots) {
          n.copy(scalp[j]); n.y-=.073; n.z-=.011; n.transformDirection(mat);
          widthAxis.crossVectors(dir,n).normalize();
          if(j && widthAxis.dot(across)<0) widthAxis.negate();
          across.copy(widthAxis);
        } else {
          across.addScaledVector(dir,-across.dot(dir)).normalize();
        }
        n.crossVectors(across,dir).normalize();
        const taper = (.04+.96*(1-ramp(f,.56,1)))*(.25+.75*ramp(f,0,.12));
        for (let k=0; k<strands; k++) {
          const d=band[k],idx=offset+(k*(rows+1)+j)*2;
          const off=w*(d.offset+.85*sin(5*f+phase)*f*d.bend);
          const wide=d.width*taper;
          const at=j*(1-d.shorter*ramp(f,.35,1)), lo=Math.floor(at);
          point.lerpVectors(path[lo],path[min(rows,lo+1)],at-lo).addScaledVector(n,k?.0012:0);
          for(let h=0;h<2;h++){
            const sign=h?1:-1, x=off+wide*sign;
            pos.setXYZ(idx+h,point.x+across.x*x,point.y+across.y*x,point.z+across.z*x);
            normals.setXYZ(idx+h,n.x+sign*.62*across.x,n.y+sign*.62*across.y,n.z+sign*.62*across.z);
          }
        }
      }
      offset+=strands*(rows+1)*2;
    }
    pos.needsUpdate=normals.needsUpdate=true;
  };
}
