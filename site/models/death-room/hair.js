import * as T from 'three';
import {weather} from '../pursuer/hair.js';

// The room actor and pursuer share the source hair strips and bind weights.
// Join the broken filaments to the same draw so they follow the live locks.
export function mattedHair(source) {
  const g=source.clone();
  // Silhouette of the undamaged side: a broken outer wisp, two matted
  // front locks, and a partially shed curtain behind the ear.
  const strands=weather(g,new Map([[0,.45],[2,.77],[3,.88],[8,.37],[9,.61],
    [11,.33],[25,.66],[26,.09],[27,.44],[28,.07],[29,.16],[30,.045],[37,.44]]));
  const count=g.attributes.position.count, extra=strands.attributes.position.count;
  const geom=new T.BufferGeometry();
  for(const name of ['position','skinIndex','skinWeight','uv']){
    const a=g.attributes[name], b=strands.attributes[name];
    const merged=new a.array.constructor((count+extra)*a.itemSize);
    merged.set(a.array);
    if(b)merged.set(b.array,a.array.length);
    geom.setAttribute(name,new T.BufferAttribute(merged,a.itemSize,a.normalized));
  }
  const fibre=new Float32Array(count+extra);
  for(let i=0;i<extra;i++)fibre[i+count]=strands.attributes.color.getX(i)*20;
  geom.setAttribute('wisp',new T.BufferAttribute(fibre,1));
  const triangles=[...g.index.array,...strands.index.array.map(i=>i+count)];
  geom.setIndex(triangles);
  geom.addGroup(0,triangles.length,0);

  const p=geom.attributes.position;
  const ramp=T.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const side=Math.sign(x);
    const fall=1-ramp(y,1.1,1.443);
    const front=ramp(z,.008,.06);
    const phase=side>0?1.7:-.3;
    // The two chest locks catch at different heights. Flatten over the
    // collar, then pull apart below the shoulder and break at uneven lengths.
    const bend=.016*Math.sin((y-1.04)*17+phase)+.006*Math.sin(32*y+phase);
    const split=.006*Math.sin(91*x+2.3*Math.sin(y*16))+.004*Math.cos(z*106+y*21);
    const pull=.028*Math.exp(-Math.pow((y-1.325)/.102,2));
    const b=fall*front;
    p.setXYZ(i,x+side*b*(bend-pull-.013+split)+.009*fall*Math.sin(15*y),
      y+b*b*(side>0?.039:.003),z+b*(.012*Math.sin(19*y+phase)-.008));
  }
  geom.computeVertexNormals();
  return geom;
}

export const scalpPaint=`
  float roots=smoothstep(1440.,1504.,p.y+14.*(grain-.5))*smoothstep(2.,42.,p.x);
  float mottling=.42*grain+.36*n3(p*.185)+.22*fine;
  float residue=smoothstep(.46,.67,mottling);
  float stubble=smoothstep(.64,.78,n3(p*vec3(1.19,.59,1.28)));
  float scab=smoothstep(.48,.67,grain+.12*(fine-.5));
  float scalp=(.34+.14*mottling)*(1.-.61*residue-.21*stubble)*(1.-.58*scab);
  shade=mix(shade,scalp,roots);
`;

export const hairPaint=`
  // The same irregular opening cuts through the fringe and the dark cap.
  // Only broken strands cross the exposed side of the crown.
  vec2 crown=vec2(p.x-59.+.22*(p.y-1545.),p.y-1545.);
  float split=length(crown/vec2(37.,56.));
  float temple=length((p.xy-vec2(84.,1498.))/vec2(26.,47.));
  float tuft=n3(vec3(texcoord.x*46.,texcoord.y*3.,p.z*.009));
  float edge=.45*(coarse-.5)+.23*(grain-.5)+.16*(fine-.5)+.55*(tuft-.5);
  if(p.z>-16. && min(split,temple)+edge<1. && fibreWeight<.001) discard;
  vec2 uv=texcoord;
  float u=uv.x+.014*sin(uv.y*10.+.064*p.x)+.007*sin(uv.y*32.+.071*p.z);
  float streak=n3(vec3(81.*u,6.*uv.y,3.));
  float slick=n3(vec3(36.*u,8.*uv.y,4.));
  float grainLine=n3(vec3(204.*u,17.*uv.y,6.));
  float oily=smoothstep(.29,.75,.55*slick+.32*streak+.13*coarse);
  float stripe=n3(vec3(142.*u+1.7*streak,7.*uv.y+slick,8.));
  float curl=n3(vec3(256.*u,12.*uv.y,1.));
  float tips=smoothstep(.6,.98,uv.y);
  if(fibreWeight<.001 && p.y<1350. && stripe+.35*curl+.2*streak<.28+.14*tips)discard;
  shade=(.054+.098*streak+.037*grainLine+.03*stripe)*(1.-.44*oily);
  vec3 halfKey=normalize(vec3(.55,.39,1.));
  vec3 halfFill=normalize(vec3(-.67,.27,1.));
  float glint=pow(max(0.,dot(n,halfKey)),23.)+.67*pow(max(0.,dot(n,halfFill)),30.);
  float wet=(.28+.72*oily)*smoothstep(.24,.81,stripe+.18*curl);
  // A strip of lamplight catches the curved cross-section of a wet lock.
  // The streak follows the hair, not a vertical projection onto the skull.
  float axial=sin(uv.y*27.+streak*.72+u*1.7+1.2*sin(u*9.)+.22*coarse);
  float band=pow(max(0.,axial),5.)*smoothstep(.12,.77,n.z+.46*n.x);
  shade+=wet*(.245*band+.057*stripe);
  shade+=wet*(.46*glint+.07*smoothstep(.48,.8,grainLine));
  if(fibreWeight>0.)shade=(.043+.082*fibreWeight)*(.60+.77*grain)+.112*glint;
`;
