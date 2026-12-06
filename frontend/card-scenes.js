const landmarkFolder = new URL('landmarks/', document.currentScript.src);
const placeCard = document.querySelector('.place-card');
const sky = document.querySelector('.sky-card canvas');
const ctx = sky.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let skyCondition = '';
let skyLight = '';
let frame = 0;

function drawSky(time = 0) {
  cancelAnimationFrame(frame);
  const w = sky.clientWidth;
  const h = sky.clientHeight;
  if (!w || !h || !ctx) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  if (sky.width !== Math.round(w * scale) || sky.height !== Math.round(h * scale)) {
    sky.width = Math.round(w * scale);
    sky.height = Math.round(h * scale);
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const t = motion.matches ? 0 : time / 1000;
  const night = skyLight === 'Night';
  const cloud = /cloud|overcast|rain|shower|snow|storm|drizzle|sleet|hail|ice pellet/i.test(skyCondition);
  const storm = /thunder|t-storm|tornado|squall/i.test(skyCondition);
  const rain = /rain|drizzle|shower|t-storm|thunderstorm/i.test(skyCondition);
  const snow = /snow|ice|sleet|wintry|hail|grains/i.test(skyCondition);
  const haze = /fog|mist|haze|smoke|dust|sand|ash/i.test(skyCondition);
  const wind = /wind|gust|squall|blowing/i.test(skyCondition);
  const unknown = /unknown|n\/a/i.test(skyCondition);
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, night ? '#171932' : '#534e87');
  gradient.addColorStop(1, night ? '#343957' : haze ? '#9b969c' : cloud ? '#8495ac' : '#81beea');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  function disc(x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!unknown && skyLight !== 'Unknown') {
    const x = w * .79, y = h * .29;
    if (night) {
      for (let i=0; i<15; i++) disc((i*61)%w, (i*37)%(h*.7), 1+.28*Math.sin(t+i), '#e6e7ff');
      disc(x,y,14,'#eeedff');
    } else {
      disc(x,y,20+2*Math.sin(t), '#ffdf9355');
      disc(x,y,13,'#ffe5a6');
    }
  }
  if (cloud) {
    const count = /partly|scattered/i.test(skyCondition) ? 2 : 4;
    for (let i=0; i<count; i++) {
      const x = ((w*.56 + i*87 + t*4) % (w+80))-20;
      const y = h*(.28+.13*(i%2));
      for (let k=0; k<3; k++) disc(x+k*12,y-(k%2)*5,12,night?'#797d9c':'#c6d5e1');
    }
  }
  const drops = /heavy/i.test(skyCondition) ? 52 : /light/i.test(skyCondition) ? 16 : 30;
  for (let i=0; i<drops && (snow || rain); i++) {
    const x = (i*67 + t*(snow?8:22))%w, y = (i*43 + t*(snow?19:83))%h;
    if (snow) disc(x,y,1.9,'#f6f6ff');
    if (rain && (!snow || /rain/i.test(skyCondition))) {
      ctx.fillStyle = '#c5ebff'; ctx.fillRect(x,y,1.2,7);
    }
  }
  if (wind || haze) {
    ctx.fillStyle = haze ? '#ecdfd950' : '#ecf7ff99';
    for (let i=0; i<9; i++) ctx.fillRect(((t*18+i*65)%(w+70))-65, h*.12+i*h*.082, haze?90:32,haze?5:1.4);
  }
  if (storm) {
    ctx.fillStyle = '#ffe4a0'; ctx.beginPath();
    ctx.moveTo(w*.82,h*.36);ctx.lineTo(w*.77,h*.58);ctx.lineTo(w*.81,h*.56);
    ctx.lineTo(w*.78,h*.72);ctx.lineTo(w*.86,h*.48);ctx.lineTo(w*.82,h*.5);ctx.fill();
  }
  if (!motion.matches && !unknown && !document.hidden) frame = requestAnimationFrame(drawSky);
}

function updateCardScenes(state, condition, light) {
  if (placeCard.dataset.state !== state) {
    placeCard.dataset.state = state;
    placeCard.style.setProperty('--landmark', 'url("' + new URL(state+'.webp',landmarkFolder).href + '")');
  }
  if (condition !== skyCondition || light !== skyLight) {
    skyCondition = condition;
    skyLight = light;
    drawSky();
  }
}
new ResizeObserver(() => drawSky()).observe(sky);
motion.addEventListener('change', () => drawSky());
document.addEventListener('visibilitychange', () => drawSky());
