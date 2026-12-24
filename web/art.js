(() => {
  const canvas = document.querySelector('#ribbon');
  const ctx = canvas.getContext('2d');
  const control = canvas.closest('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pi = Math.PI;
  const mix = (a,b,t) => a + (b-a)*t;
  const clamp = (x,lo,hi) => Math.min(hi, Math.max(lo,x));

  // Each pair describes the two edges of the ribbon at a Bézier control
  // point. The original drawing gives x and y. Positive z faces the viewer.
  const edges = [
    [[54,132,-48], [225,75,68]],
    [[123,247,-32], [287,157,8]],
    [[159,200,-77], [256,280,-165]],
    [[196,323,-64], [351,372,-182]],
    [[232,444,-50], [434,453,-194]],
    [[256,522,26], [439,497,-160]],
    [[306,577,84], [459,520,-84]],
    [[409,559,158], [506,451,-4]],
    [[397,473,195], [478,358,43]],
    [[399,348,176], [562,270,66]],
    [[402,186,152], [590,239,72]],
    [[484,123,24], [667,188,47]],
    [[540,55,-59], [699,112,62]]
  ];
  function strand(u) {
    const p = edges.map(([a,b]) => a.map((v,k) => mix(v,b[k],u)));
    const bow = Math.sin(pi*u);
    p[1][1] += 50*bow;
    p[3][1] += 44*bow;
    p[8][0] += 85*bow;
    p[9][0] += 17*bow;
    p[10][0] -= 67*bow;
    return p;
  }
  const across = 32, along = 128, stride = across+1;
  const vertices = [];
  for (let col=0; col<=across; col++) {
    const u = col/across, points = strand(u);
    for (let row=0; row<=along; row++) {
      const v = 4*row/along;
      const curve = Math.min(3,Math.floor(v));
      const [a,b,c,d] = points.slice(3*curve,3*curve+4);
      const t = v-curve, s = 1-t;
      const [x,y,z] = a.map((value,k) =>
        s*s*s*value + 3*s*s*t*b[k] + 3*s*t*t*c[k] + t*t*t*d[k]);
      vertices[row*stride+col] = {x:x-375,y:y-325,z,u,v,px:0,py:0,pz:0,light:1};
    }
  }

  // Smooth normals from the tangents in the two directions of the mesh.
  function tangent(i,step,atStart,atEnd) {
    const a=vertices[atStart ? i : i-step], b=vertices[atEnd ? i : i+step];
    return [b.x-a.x,b.y-a.y,b.z-a.z];
  }
  vertices.forEach((p,i) => {
    const [a,b,c] = tangent(i,1,p.u===0,p.u===1);
    const [d,e,f] = tangent(i,stride,p.v===0,p.v===4);
    const x=b*f-c*e, y=c*d-a*f, z=a*e-b*d;
    const length = Math.hypot(x,y,z);
    p.nx=x/length; p.ny=y/length; p.nz=z/length;
  });

  // Pigment and thread colors follow the fold, even on the reverse side.
  const dyes = [
    [0,    0xff241c, 0xffc7aa],
    [0.55, 0xfc161d, 0xff8870],
    [1,    0xc30018, 0xf34838],
    [1.32, 0xff2119, 0xf94435],
    [1.73, 0x9d0012, 0xf9644d],
    [2,    0x76000d, 0xff9278],
    [2.28, 0xf01017, 0xff6d4d],
    [2.68, 0xff241a, 0xffcaaa],
    [3,    0xec0717, 0xff7760],
    [3.42, 0xe50c15, 0xff9b83],
    [4,    0xff2418, 0xffccb3]
  ];
  const palette = new Float32Array(1025*6);
  for (let i=0, stop=0; i<=1024; i++) {
    const v=i/256;
    while (dyes[stop+1][0]<v) stop++;
    const a=dyes[stop], b=dyes[stop+1], t=(v-a[0])/(b[0]-a[0]);
    for (let k=0; k<6; k++) {
      const channel=k<3 ? 1 : 2, shift=16-8*(k%3);
      palette[6*i+k]=mix((a[channel]>>shift)&255,(b[channel]>>shift)&255,t);
    }
  }

  let image, depth, lines, yaw=0, pitch=0;
  // Rasterize directly into a depth buffer. This also works when the browser
  // disables WebGL. Interpolate the strand coordinate before drawing lines so
  // each strand follows the surface, including where the ribbon overlaps.
  function triangle(a,b,c) {
    const bx=b.px-a.px, by=b.py-a.py, cx=c.px-a.px, cy=c.py-a.py;
    const det=bx*cy-cx*by;
    if (Math.abs(det)<0.0001) return;
    const sx=cy/det, sy=-cx/det, tx=-by/det, ty=bx/det;
    const left=Math.ceil(Math.min(a.px,b.px,c.px)), right=Math.floor(Math.max(a.px,b.px,c.px));
    const top=Math.ceil(Math.min(a.py,b.py,c.py)), bottom=Math.floor(Math.max(a.py,b.py,c.py));
    const du=(b.u-a.u)*lines, dv=(c.u-a.u)*lines;
    const footprint=Math.hypot(du*sx+dv*tx,du*sy+dv*ty);
    const contrast=clamp(1.45-2*footprint,0,1);
    const pixels=image.data;
    for (let y=top; y<=bottom; y++) {
      let s=(left-a.px)*sx+(y-a.py)*sy, t=(left-a.px)*tx+(y-a.py)*ty;
      let i=y*image.width+left;
      for (let x=left; x<=right; x++, i++, s+=sx, t+=tx) {
        const r=1-s-t;
        if (s < -1e-6 || t < -1e-6 || r < -1e-6) continue;
        const z=r*a.pz+s*b.pz+t*c.pz;
        if (z<depth[i]) continue;
        depth[i]=z;
        const u=a.u*lines+s*du+t*dv;
        const distance=Math.abs(u-Math.round(u));
        const coverage=clamp((0.125-distance)/footprint+0.5,0,1);
        const stripe=mix(0.25,coverage,contrast);
        const light=r*a.light+s*b.light+t*c.light;
        const k=6*Math.round((r*a.v+s*b.v+t*c.v)*256);
        pixels[i*4]=mix(palette[k],palette[k+3],stripe)*light;
        pixels[i*4+1]=mix(palette[k+1],palette[k+4],stripe)*light;
        pixels[i*4+2]=mix(palette[k+2],palette[k+5],stripe)*light;
        pixels[i*4+3]=255;
      }
    }
  }

  function draw(moving) {
    const cssWidth=Math.min(canvas.clientWidth,canvas.clientHeight*750/650);
    const size=clamp(Math.round(cssWidth*(moving ? 1.25 : 2.5)/15),24,100);
    if (!image || image.width!==size*15) {
      canvas.width=size*15;
      canvas.height=size*13;
      image=ctx.createImageData(canvas.width,canvas.height);
      depth=new Float32Array(canvas.width*canvas.height);
    }
    image.data.fill(0);
    depth.fill(-Infinity);
    lines=cssWidth<440 ? 31 : 55;
    const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
    let extent=1;
    for (const p of vertices) {
      const z=cy*p.z-sy*p.x;
      p.px=cy*p.x+sy*p.z;
      p.py=cp*p.y-sp*z;
      p.pz=sp*p.y+cp*z;
      extent=Math.max(extent,Math.abs(p.px)/350,Math.abs(p.py)/275);
      const nx=cy*p.nx+sy*p.nz, nz=cy*p.nz-sy*p.nx;
      const ny=cp*p.ny-sp*nz, facing=sp*p.ny+cp*nz;
      const diffuse=Math.abs(0.34*nx+0.44*ny-0.83*facing);
      const gloss=Math.pow(Math.abs(0.19*nx+0.23*ny-0.954*facing),18);
      p.light=0.76+0.28*diffuse+0.13*gloss;
    }
    const scale=canvas.width/(750*extent);
    for (const p of vertices) {
      p.px=canvas.width/2+p.px*scale;
      p.py=canvas.height/2+p.py*scale;
    }
    for (let row=0; row<along; row++) {
      for (let i=row*stride; i<row*stride+across; i++) {
        const a=vertices[i], b=vertices[i+1], c=vertices[i+stride], d=vertices[i+stride+1];
        triangle(a,b,c);
        triangle(c,b,d);
      }
    }
    ctx.putImageData(image,0,0);
  }

  const revolutionMs=24000;
  let drag=null, moved=false, frame=0, targetYaw=0, targetPitch=0;
  let spinning=false, inView=false, lastSpin=null, motionPreference;
  function render(now) {
    frame=0;
    // Some browsers update the media query before dispatching its change event.
    if (reduced.matches!==motionPreference) syncMotion();
    const turning=!drag && !reduced.matches &&
      Math.hypot(targetYaw-yaw,targetPitch-pitch)>0.002;
    const auto=spinning && !drag && !turning;
    if (auto && lastSpin!==null) {
      // Cap the software renderer near 30 fps, independent of display refresh.
      const elapsed=now-lastSpin;
      if (elapsed<31) return requestDraw();
      targetYaw+=2*pi*Math.min(elapsed,100)/revolutionMs;
    }
    lastSpin=auto ? now : null;
    const amount=turning ? 0.26 : 1;
    yaw=mix(yaw,targetYaw,amount);
    pitch=mix(pitch,targetPitch,amount);
    draw(auto || turning || !!drag);
    if (auto || turning) requestDraw();
  }
  function requestDraw() {
    if (!frame && inView && !document.hidden) frame=requestAnimationFrame(render);
  }
  function syncVisibility() {
    cancelAnimationFrame(frame);
    frame=0;
    lastSpin=null;
    requestDraw();
  }
  function setSpinning(enabled) {
    spinning=enabled;
    control.setAttribute('aria-pressed',String(enabled));
    lastSpin=null;
    requestDraw();
  }
  function syncMotion() {
    motionPreference=reduced.matches;
    setSpinning(!motionPreference);
  }
  function rotate(x,y) {
    targetYaw=x;
    targetPitch=clamp(y,-pi*0.42,pi*0.42);
    requestDraw();
  }
  function restore() {
    setSpinning(false);
    rotate(2*pi*Math.round(yaw/(2*pi)),0);
  }
  control.addEventListener('pointerdown',event=>{
    if (drag || !event.isPrimary || event.button!==0) return;
    control.setPointerCapture(event.pointerId);
    moved=false;
    lastSpin=null;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw,pitch,
      horizontal:event.pointerType!=='touch'};
  });
  control.addEventListener('pointermove',event=>{
    if (!drag || event.pointerId!==drag.id) return;
    const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
    if (!moved && Math.hypot(dx,dy)<5) return;
    // Let the browser claim a vertical swipe before moving the model.
    if (!drag.horizontal && Math.abs(dx)<Math.max(6,Math.abs(dy))) return;
    moved=true;
    drag.horizontal=true;
    const scale=2*pi/canvas.clientWidth;
    rotate(drag.yaw+dx*scale,drag.pitch-dy*scale);
  });
  control.addEventListener('pointercancel',event=>{
    if (drag && event.pointerId===drag.id) rotate(drag.yaw,drag.pitch);
  });
  control.addEventListener('lostpointercapture',event=>{
    if (drag && event.pointerId===drag.id) {
      drag=null;
      requestDraw();
    }
  });
  control.addEventListener('click',event=>{
    if (!moved || event.detail===0) setSpinning(!spinning);
  });
  control.addEventListener('dblclick',restore);
  const step=pi/6;
  control.addEventListener('keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case 'ArrowLeft': rotate(targetYaw-step,targetPitch); break;
      case 'ArrowRight': rotate(targetYaw+step,targetPitch); break;
      case 'ArrowUp': rotate(targetYaw,targetPitch+step/2); break;
      case 'ArrowDown': rotate(targetYaw,targetPitch-step/2); break;
      case 'Home': case 'Escape': restore(); break;
      default: return;
    }
    event.preventDefault();
  });
  syncMotion();
  reduced.addEventListener('change',syncMotion);
  document.addEventListener('visibilitychange',syncVisibility);
  new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting;
    syncVisibility();
  }).observe(canvas);
  new ResizeObserver(requestDraw).observe(canvas);
})();
