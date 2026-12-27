import * as T from 'three';

// 眼眶里只露一线带血丝的巩膜。外层水光随光源移动，灰翳和残损的虹膜随眼球移动。
export function eye(parent, side) {
  const material = new T.MeshPhysicalMaterial({
    color: 0xffffff, roughness: .27, clearcoat: .31, clearcoatRoughness: .13,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.side = { value: side };
    shader.vertexShader = 'varying vec3 localEye;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlocalEye=position;'
    );
    shader.fragmentShader = 'varying vec3 localEye; uniform float side;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 st = normalize(localEye).xy;
      st.x *= side;
      float a = atan(st.y, st.x);
      float r = length(st);
      float fiber = sin(a*38. + 1.8*sin(a*12.) + sin(33.*r))*sin(109.*a+side);
      float ring = r + .007*fiber + .012*cos(a*7.);
      float vessel = abs(sin(a*13.+.6*sin(r*25.+a*5.)+.9*sin(a*8.)));
      vec3 white = mix(vec3(.175,.124,.101),vec3(.13,.005,.004),1.-smoothstep(.04,.155,vessel));
      vec3 ink = vec3(.0028,.0011,.0014) + .002*fiber;
      vec3 iris = vec3(.34,.38,.33)*(.79+.42*fiber);
      iris *= .66 + .34*smoothstep(-.23,.08,st.y);
      vec3 color = mix(ink,white,smoothstep(.78,.92,ring));
      float crescent = smoothstep(.121,.145,ring)*(1.-smoothstep(.184,.282,ring));
      crescent*=.18+.82*smoothstep(-.77,.21,sin(a+side*1.62)+.12*fiber);
      color = mix(color,iris,crescent);
      color += .055*(1.-smoothstep(.001,.023,abs(ring-.296)))*max(.0,-sin(a));
      diffuseColor.rgb = max(color,vec3(.0003));
      float glint = 1.-smoothstep(.014,.026,length(st-vec2(-.087*side,.095)));
      totalEmissiveRadiance += vec3(.24)*glint + vec3(.038,.043,.042)*crescent;
    `);
  };
  const ball = new T.Mesh(new T.SphereGeometry(.0145,40,26),material);
  ball.position.set(side*.029916,.03475,.07423);
  parent.add(ball);
  return ball;
}
