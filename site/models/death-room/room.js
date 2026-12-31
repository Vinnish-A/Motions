// Baked through room.js with the stream camera. Only the weathering layer
// changes. Rain, notebook strokes and the monitor remain live behind it.
export async function weather() {
  const layer=new Image();
  layer.src=new URL('./weather.webp',import.meta.url);
  layer.alt='';
  layer.hidden=true;
  layer.draggable=false;
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  await layer.decode();
  return layer;
}
