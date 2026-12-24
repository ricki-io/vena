// A ruled surface through the folds of a V. Each strand follows the same
// four curves, with its control points interpolated across the ribbon.
const canvas = document.querySelector('#ribbon');
const ctx = canvas.getContext('2d');
ctx.scale(2, 2);
const lerp = (a,b,t) => a+(b-a)*t;
function sheet(edge, fill, shade, count) {
  function line(t) {
    const points = edge(t);
    const path = new Path2D();
    path.moveTo(...points[0]);
    for (let i=1;i<points.length;i+=3) path.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
    return path;
  }
  const silhouette = line(0);
  const back = edge(1).reverse();
  silhouette.lineTo(...back[0]);
  for(let i=1;i<back.length;i+=3) silhouette.bezierCurveTo(...back[i],...back[i+1],...back[i+2]);
  silhouette.closePath();
  ctx.fillStyle = fill;
  ctx.fill(silhouette);
  for (let i=0;i<=count;i++) {
    const t=i/count;
    ctx.strokeStyle=shade(t);
    ctx.lineWidth=.85;
    ctx.stroke(line(t));
  }
}
function gradient(x,y,x2,y2,stops) {
  const g=ctx.createLinearGradient(x,y,x2,y2);
  stops.forEach(([at,color])=>g.addColorStop(at,color));
  return g;
}
function draw() {
  ctx.clearRect(0,0,750,650);
  const strands = canvas.clientWidth < 440 ? 31 : 55;
  const bend = t=>Math.sin(t*Math.PI);
  const x = t=>lerp(306,459,t);
  const y = t=>lerp(577,520,t);
  const left = t=>[
    [lerp(54,225,t),lerp(132,75,t)],
    [lerp(123,287,t),lerp(247,157,t)+bend(t)*50],
    [lerp(159,256,t),lerp(200,280,t)],
    [lerp(196,351,t),lerp(323,372,t)+bend(t)*44],
    [lerp(232,434,t),lerp(444,453,t)],
    [lerp(256,439,t),lerp(522,497,t)],
    [x(t),y(t)]
  ];
  const right = t=>[
    [x(t),y(t)],
    [lerp(409,506,t),lerp(559,451,t)],
    [lerp(397,478,t)+bend(t)*85,lerp(473,358,t)],
    [lerp(399,562,t)+bend(t)*17,lerp(348,270,t)],
    [lerp(402,590,t)-bend(t)*67,lerp(186,239,t)],
    [lerp(484,667,t),lerp(123,188,t)],
    [lerp(540,699,t),lerp(55,112,t)]
  ];
  const light=gradient(0,90,80,540,[[0,'#ff2922'],[.31,'#ff1d20'],[.53,'#bf0019'],[.71,'#fb251f'],[1,'#72000f']]);
  sheet(left,light,t=>gradient(0,100,0,560,[[0,'#ffc0a2'],[.32,'#ff7966'],[.59,'#ec342b'],[.82,'#e23936'],[1,'#ff8b67']]),strands);
  const deep=gradient(289,545,675,139,[[0,'#a00011'],[.18,'#ee0d1b'],[.43,'#ff261d'],[.66,'#cc0016'],[.81,'#fa1518'],[1,'#fc2519']]);
  sheet(right,deep,t=>gradient(0,50,0,570,[[0,'#ffcbb6'],[.29,'#ffa28a'],[.5,'#ff6c54'],[.68,'#ffc7ad'],[.91,'#ff593e'],[1,'#ff967a']]),strands);
}
draw();
