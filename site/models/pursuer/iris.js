// Both rigs use the original VRM iris texture and its radial fibres.
export const irisPigment=`
  float textureGrain=n3(rest*1300.);
  // 贴到眼前时，虹膜纹理沿瞳孔放射，边缘随镜头靠近显出细纹。
  vec2 irisUV=q/vec2(11.5,13.25);
  float r=length(irisUV);
  vec2 ray=irisUV/max(r,.001);
  float fibres=n3(vec3(ray*83.,r*4.))+.5*n3(vec3(ray*172.,r*7.));
  float pupil=1.-smoothstep(.16,.205,r+.038*(fibres-.75));
  float ring=smoothstep(.69,1.,r);
  c*=mix(vec3(1.),vec3(.66,.47,.35)*(.36+1.35*fibres)*(1.-.95*pupil)*(1.-.86*ring),closeup);
  c=mix(c,vec3(.075,.082,.074)*(.72+.28*a+.24*textureGrain),haze*(.83-.58*closeup));
`;
