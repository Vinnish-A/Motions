import * as T from 'three';

// Body_00_SKIN, from the seam reserved in A0 to the first regular forearm
// section. Each loop runs from the inside of the arm over the front and
// back to the other copy of the same UV seam.
const top=[39,44,49,61,316,321,338,332,331,336,335,339,284];
const bottom=[76,79,82,89,154,159,176,182,189,196,265,266,264];

// Cut only the patch bounded by these two edge loops. Leave the actual
// boundary vertices in place, including their weights and split UVs.
function cut(g,limbCount) {
  const boundary=new Set([...top,...bottom]), inside=new Set([298]);
  const tri=g.index.array.subarray(0,limbCount), kept=[];
  let count;
  do {
    count=inside.size;
    for(let i=0;i<tri.length;i+=3) {
      if(!inside.has(tri[i])&&!inside.has(tri[i+1])&&!inside.has(tri[i+2]))continue;
      for(let j=i;j<i+3;j++)if(!boundary.has(tri[j]))inside.add(tri[j]);
    }
  }while(count!==inside.size);
  if(count!==100)throw new Error('Body_00_SKIN elbow topology changed');
  for(let i=0;i<tri.length;i+=3) {
    if(!inside.has(tri[i])&&!inside.has(tri[i+1])&&!inside.has(tri[i+2]))
      kept.push(tri[i],tri[i+1],tri[i+2]);
  }
  return kept;
}

function join(a,b,out) {
  let i=0,j=0;
  while(i<a.length-1||j<b.length-1) {
    if((i+.5)*(b.length-1)<(j+.5)*(a.length-1))out.push(a[i],b[j],a[++i]);
    else out.push(a[i],b[j],b[++j]);
  }
}

// Bind-space millimetres along the humerus, half-widths and lateral offsets.
// Keep a broad crescent of skin on the medial side. The outer edge recedes
// sharply over a shorter span, so the elbow still has a load-bearing silhouette.
const sections=[
  [-32,25,28, 0, 0],[-24,25,27,0,0],[-18,25,26,0,-1],
  [-13,24,25,-1,-1],[-8,23,23,-2,-2],[-6,22,21,-3,-3],
  [-4,19,18,-5,-5],[-2,16,16,-8,-6],[0,14,15,-9,-6],
  [2,14,14,-9,-6],[4,14,14,-9,-6],[6,15,16,-9,-6],
  [8,18,18,-6,-4],[10,22,21,-4,-3],[13,24,23,-3,-3],
  [18,26,25,-1,-2],[23,27,27,0,-1],[31,28,29,0,0],[42,29,30,0,0]
];

// Overlapping torn folds. Each root flares below intact skin. All sections
// share the main patch's skinning field, including during abrupt flexion.
// [start, end, inner y/z, outer y/z, arch y/z, width, depth, twist]
const folds=[
  [-15,22, 10,3, 10,7, 8,0, 3.3,4.7,.4],
  [-18,19, -5,12, 4,11, 1,7, 4.8,2.5,-.3],
  [-14,24, 5,-12, 11,-9, 5,-6, 1.8,2.6,-.5]
];

export function elbow(ch,mesh) {
  graftElbow(mesh.geometry,ch.boneIndexByName);
  stain(mesh.material);
}

// Same donor mesh, different skeletons. The room renderer splits off the
// torso, so append the replacement faces before that untouched index range.
export function graftElbow(g,{lowerArmL,upperArmL},limbCount=g.index.count) {
  const n=g.attributes.position.count, faces=cut(g,limbCount);
  const steps=48, sides=12, rings=15;
  const count=n+(steps+1)*sections.length+folds.length*rings*sides;
  for(const [key,a] of Object.entries(g.attributes)) {
    const array=new a.array.constructor(count*a.itemSize);
    array.set(a.array);
    g.setAttribute(key,new T.BufferAttribute(array,a.itemSize,a.normalized));
  }
  const {position,uv,skinIndex,skinWeight}=g.attributes;
  let previous=top, k=n;
  function vertex(x,y,z,u) {
    position.setXYZ(k,.328409+.001*x,1.274232+.001*y,-.025472+.001*z);
    const j=Math.min(11,Math.floor(u)), f=u-j;
    for(const m of ['X','Y']){
      const interpolate=edge=>T.MathUtils.lerp(uv['get'+m](edge[j]),uv['get'+m](edge[j+1]),f);
      uv['set'+m](k,T.MathUtils.lerp(interpolate(top),interpolate(bottom),(x+45)/100));
    }
    const w=T.MathUtils.smoothstep(x,-26,30);
    skinIndex.setXYZW(k,upperArmL,lowerArmL,0,0);
    skinWeight.setXYZW(k,1-w,w,0,0);
    return k++;
  }
  for(const [x,ry,rz,dy,dz] of sections) {
    const row=[];
    const damage=1-T.MathUtils.smoothstep(Math.abs(x-2),12,32);
    for(let i=0;i<=steps;i++) {
      const a=(i%steps)*Math.PI*2/steps, y=-Math.cos(a), z=Math.sin(a);
      const t=a+.016*x;
      const ridge=Math.sin(8*t)+.65*Math.cos(13*t)+.39*Math.sin(16*t);
      const recess=Math.max(0,y+z*.4)*Math.max(0,z+.53);
      const tear=damage*(1.46*Math.cos(4*a)+1.3*ridge-3.2*recess);
      const along=x+damage*(3.7*Math.sin(3*a)+1.45*Math.cos(7*a)+.76*ridge);
      row.push(vertex(along,dy+y*(ry+tear),dz+z*(rz+tear),12*i/steps));
    }
    join(previous,row,faces);
    previous=row;
  }
  join(previous,bottom,faces);

  const firstFold=k;
  for(const [start,end,y0,z0,y1,z1,bowY,bowZ,width,depth,twist] of folds){
    let prev;
    for(let i=0;i<rings;i++){
      const t=i/(rings-1), x=T.MathUtils.lerp(start,end,t), arc=Math.sin(Math.PI*t);
      const y=T.MathUtils.lerp(y0,y1,t)+arc*bowY;
      const z=T.MathUtils.lerp(z0,z1,t)+arc*bowZ;
      const angle=twist*(2*t-1), c=Math.cos(angle), s=Math.sin(angle);
      const flare=(.94+.96*(1-arc)**2+.13*Math.sin(9*t+twist))*(.33+.67*T.MathUtils.smoothstep(arc,0,.41));
      const row=[];
      for(let j=0;j<sides;j++){
        const a=j*2*Math.PI/sides;
        const r=flare*(1+.16*Math.sin(3*a+t*4)+.13*Math.cos(5*a+t));
        const dy=-Math.cos(a)*width*r, dz=Math.sin(a)*depth*r;
        row.push(vertex(x,y+dy*c-dz*s,z+dy*s+dz*c,j));
      }
      row.push(row[0]);
      if(prev)join(prev,row,faces);
      prev=row;
    }
  }
  for(const group of g.groups){
    if(group.start===0)group.count=faces.length;
    else group.start+=faces.length-limbCount;
  }
  for(let i=limbCount;i<g.index.count;i++)faces.push(g.index.getX(i));
  g.setIndex(faces);
  const originalNormals=g.attributes.normal.array.slice(0,3*n);
  g.computeVertexNormals();
  g.attributes.normal.array.set(originalNormals);
  const normal=g.attributes.normal, sum=new T.Vector3(), other=new T.Vector3();
  for(let i=n;i<n+sections.length*(steps+1);i+=steps+1){
    sum.fromBufferAttribute(normal,i).add(other.fromBufferAttribute(normal,i+steps)).normalize();
    normal.setXYZ(i,sum.x,sum.y,sum.z);
    normal.copyAt(i+steps,normal,i);
  }
  g.computeBoundingSphere();
  return firstFold;
}

function stain(mat) {
  const base=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${elbowDamage}
    `);
  };
}

// Shared with the unlit death-room material in the same bind space.
export const elbowDamage=`
      if(clothPoint.x>.260){
        vec3 p=(clothPoint-vec3(.328409,1.274232,-.025472))*1000.;
        float grain=n3(p*.84);
        float blotch=n3(p*.078);
        float fleck=n3(p*.264)*.62+grain*.38;
        float clot=n3(p*vec3(.052,.288,.26)+blotch*1.12);
        float mottle=smoothstep(.34,.74,.57*blotch+.43*n3(p*.029)+.23*(fleck-.5));
        float outer=smoothstep(-18.,14.,p.y+.57*p.z);
        float rim=abs(p.x-3.)+19.*(blotch-.5)+12.*(fleck-.5)+9.*(clot-.5);
        float openEdge=(1.-smoothstep(9.,16.,rim))*(.25+.75*outer);
        float trail=smoothstep(.48,.75,clot+.33*(fleck-.5)+.22*(blotch-.5))*
          (1.-smoothstep(16.,120.,rim))*smoothstep(-40.,14.,p.x);
        float bruise=(1.-smoothstep(12.,78.,rim))*.7+.44*mottle;
        vec3 skin=diffuseColor.rgb;
        vec3 cold=mix(skin*vec3(.77,.81,.69),vec3(.080,.043,.050),min(1.,bruise*.9+mottle*.18));
        cold=mix(cold,vec3(.058,.014,.007),trail*.82);
        float fibre=n3(p*vec3(.038,.72,.82)+.4*blotch);
        vec3 tissue=mix(vec3(.038,.006,.004),vec3(.27,.062,.027),smoothstep(.28,.8,clot*.44+fleck*.56));
        tissue=mix(tissue,vec3(.45,.26,.155),smoothstep(.52,.9,fibre)*outer*.51);
        cold=mix(cold,tissue,openEdge);
        diffuseColor.rgb=mix(skin,cold*(1.+(.23+.3*openEdge)*(grain-.5)),smoothstep(-68.,-16.,p.x));
        roughnessFactor=mix(roughnessFactor,.36+.34*fleck,openEdge);
      }
`;
