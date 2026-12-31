() => {
  // Shoot one pose with the room camera, then take both edge crops and the close-up.
  const s = WW.stage;
  const canvas = (w,h) => Object.assign(document.createElement('canvas'),{width:w,height:h});
  const room=canvas(1280,720);
  s._manual(true);
  s.idle(false);
  s._tick();
  s.compose(room.getContext('2d'),room.width,room.height);
  s.peekAround({x:0,y:.58,w:1,h:.42},{style:'tilt',side:'top',tilt:0,animate:0,source:'bake'});
  const cam=s.camera, R=s.renderer, gl=R.domElement;
  s._tick(1/60);
  if (!s._teye.on || s._teye.eyes.length!==2) throw Error('Expected the live two-eye peek');
  const [a,b]=s._pe().g.map(g=>g.sock);
  const k=480/Math.hypot(a[0]-b[0],a[1]-b[1]);
  cam.setViewOffset(gl.width*k, gl.height*k, (a[0]+b[0])*k/2-1024, (a[1]+b[1])*k/2-1000,2048,1800);
  R.setSize(2048/R.getPixelRatio(),1800/R.getPixelRatio(),false);
  s._tick(1/60);
  const full=canvas(2048,1800), ctx=full.getContext('2d');
  ctx.drawImage(gl,0,0);
  ctx.drawImage(s._teye.cv,0,0);
  const result={};
  function save(name,cv) {
    result[name]=cv.toDataURL(name.endsWith('.jpg')?'image/jpeg':'image/png',.94).split(',')[1];
  }
  const top=canvas(1004,898);
  top.getContext('2d').drawImage(full,344,0,1360,1216,0,0,1004,898);
  save('peek_top.png',top);
  const side=canvas(590,1324), c=side.getContext('2d');
  c.drawImage(full,1024,0,800,1795,0,0,590,1324);
  c.globalCompositeOperation='destination-in';
  const fade=c.createLinearGradient(0,1090,0,1324);
  fade.addColorStop(0,'black');fade.addColorStop(1,'transparent');
  c.fillStyle=fade;c.fillRect(0,0,590,1324);
  save('peek_side.png',side);
  const jump=canvas(1920,1080), j=jump.getContext('2d');
  j.fillStyle='#050506';j.fillRect(0,0,1920,1080);
  j.drawImage(full,354,623,1340,754,0,0,1920,1080);
  const shadow=j.createRadialGradient(960,520,340,960,520,970);
  shadow.addColorStop(0,'rgba(1,2,4,.05)');shadow.addColorStop(1,'rgba(1,2,4,.94)');
  j.fillStyle=shadow;j.fillRect(0,0,1920,1080);
  save('jump_focus.jpg',jump);
  for(const [name,source] of [['t_peek.jpg',side],['t_jump.jpg',jump]]) {
    const thumb=canvas(240,168),g=thumb.getContext('2d');
    g.fillStyle='#0b0b0e';g.fillRect(0,0,240,168);
    if(source===side)g.drawImage(side,0,449,560,690,46,0,136,168);
    else g.drawImage(jump,190,0,1540,1080,0,0,240,168);
    save(name,thumb);
  }
  const panel=canvas(1024,640),pc=panel.getContext('2d');
  pc.fillStyle='#17181b';pc.fillRect(0,0,1024,640);
  pc.drawImage(room,0,32,1024,576);
  pc.translate(1024,0);pc.scale(-1,1);pc.drawImage(side,0,10,279,626);
  save('peekshot.jpg',panel);
  return result;
}
