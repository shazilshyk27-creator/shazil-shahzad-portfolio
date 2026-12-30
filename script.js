{
const $ = id => document.getElementById(id), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let moving = !calm;
const rgb = c => `rgb(${c.map(Math.round)})`;
const seen = new Map();                       // which canvases are on screen
const eye = new IntersectionObserver(es => es.forEach(e => { seen.set(e.target, e.isIntersecting); if (e.isIntersecting) e.target.onseen?.(); }), { threshold: .2 });
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Rolling wave edges between sections
document.querySelectorAll('.swell').forEach(el => {
  const n = 16, w = 260;
  const svg = (fill, foam) => {
    let d = 'M0 70';
    for (let i = 0; i < n; i++) d += `c70 0 120-8 160-56c-8 34 40 56 100 56`;
    return `<svg viewBox="0 0 ${n*w} 100" aria-hidden="true"><path d="${d}V101H0z" fill="${fill}"/><path d="${d}" fill="none" stroke="${foam}" stroke-width="7"/></svg>`;
  };
  el.innerHTML = svg(el.dataset.back, el.dataset.fill === '#ffffff' ? '#12386b' : '#fff') + svg(el.dataset.fill, el.dataset.fill === '#ffffff' ? '#12386b' : '#fff');
  const size = () => el.style.setProperty('--step', -w * el.clientHeight / 100 + 'px');
  size(); addEventListener('resize', size);
});

// k-means: find the six main colours in the painting
const cluster = (px, k = 6) => {
  const lum = c => c[0]*.3 + c[1]*.59 + c[2]*.11;
  const sorted = [...px].sort((a, b) => lum(a) - lum(b));
  let mid = Array.from({ length: k }, (_, i) => [...sorted[Math.floor((i + .5) / k * sorted.length)]]), own = [];
  for (let r = 0; r < 14; r++) {
    own = px.map(p => { let b = 0, bd = 1e9; mid.forEach((m, i) => { const d = (p[0]-m[0])**2 + (p[1]-m[1])**2 + (p[2]-m[2])**2; if (d < bd) { bd = d; b = i; } }); return b; });
    const sum = mid.map(() => [0, 0, 0, 0]);
    px.forEach((p, i) => { const s = sum[own[i]]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; });
    mid = mid.map((m, i) => sum[i][3] ? sum[i].slice(0, 3).map(v => v / sum[i][3]) : m);
  }
  return { mid, own };
};

// Hero: the painting on the GPU, with four ways of seeing it
const sea = (img, pal) => {
  const cv = $('sea'), hero = $('hero'), gl = cv.getContext('webgl', { antialias: false });
  if (!gl) return cv.remove();
  const frag = `precision highp float;
uniform sampler2D T,D;uniform vec2 R,P;uniform float t,m0,m1,k,L,S,W;uniform vec3 C[6];uniform vec4 B;
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
vec2 uvOf(vec2 p){float a=1.5,r=R.x/R.y;vec2 s=r>a?vec2(1.,a/r):vec2(r/a,1.);return ((p/R-.5)*.96+.5)*s+(1.-s)*vec2(.3,.35);}
vec2 sway(vec2 u){
 float low=smoothstep(.56,.86,u.y),big=smoothstep(.62,.12,u.x)*smoothstep(.1,.34,u.y),w=max(low,big*.8);
 u.x+=w*(sin(u.y*13.+t*.9)*.0075+sin(u.y*31.-t*1.4)*.0022);
 u.y+=w*(sin(u.x*10.-t*.8)*.0095+sin(u.x*27.+t*1.2)*.0022);return u;}
vec3 tex(vec2 u){return texture2D(T,sway(u)).rgb;}
vec3 paint(vec2 p){vec2 u=uvOf(p);vec3 c=tex(u);
 vec2 g=vec2(u.x*46.+sin(t*.5+u.y*9.)*.4,u.y*31.-t*.55),i=floor(g);float r=h(i);
 vec2 q=fract(g)-.5-.3*vec2(h(i+3.)-.5,h(i+7.)-.5);
 float zone=smoothstep(.3,.42,u.x)*smoothstep(.62,.5,u.x)*smoothstep(.3,.42,u.y)*smoothstep(.72,.6,u.y);
 c=mix(c,vec3(1.,.98,.93),step(.62,r)*zone*(1.-smoothstep(.07+.1*r,.1+.1*r,length(q))));
 return c+(h(floor(p/S))-.5)*.05;}
vec3 edges(vec2 p){vec2 u=uvOf(p),e=vec2(1./560.,0.);
 float a=lum(tex(u+e.xy))-lum(tex(u-e.xy)),b=lum(tex(u+e.yx*1.5))-lum(tex(u-e.yx*1.5));
 float s=smoothstep(.1,.42,length(vec2(a,b)));return mix(vec3(.047,.15,.28),mix(vec3(.66,.77,.85),vec3(1.),s),s);}
vec3 nums(vec2 p){float z=W*S;vec2 i=floor(p/z),f=fract(p/z);vec3 c=tex(uvOf((i+.5)*z));
 float n=floor(clamp(lum(c)*10.2,0.,9.));float g=texture2D(D,vec2((n+f.x)/10.,f.y)).a;
 vec2 o=step(B.xy,p)*step(p,B.zw);float dim=1.-.82*o.x*o.y;
 return mix(vec3(.047,.15,.28),mix(vec3(.2,.42,.62),c*1.06,smoothstep(.2,.8,lum(c))),g*dim*(.3+.8*smoothstep(.15,.85,lum(c))));}
vec3 flat6(vec2 p){vec3 c=tex(uvOf(p)),o=C[0];float d=9.;for(int i=0;i<6;i++){float e=distance(c,C[i]);if(e<d){d=e;o=C[i];}}return o;}
vec3 view(float m,vec2 p){return m<.5?paint(p):m<1.5?edges(p):m<2.5?nums(p):flat6(p);}
void main(){vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);
 float y=p.y/R.y,x=p.x/R.x+.05*sin(y*9.+t*2.)+.025*sin(y*23.-t*3.)-.12*y;
 float f=k*1.35-.2,m=x<f?m1:m0;vec3 c=view(m,p);
 if(k<1.&&abs(x-f)<.006)c=vec3(1.);
 float d=distance(p,P)/S;if(k>=1.&&d<L){c=view(m1<.5?2.:0.,p);if(d>L-3.)c=vec3(1.);}
 gl_FragColor=vec4(c,1.);}`;
  const pr = gl.createProgram();
  for (const [ty, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, frag]]) {
    const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return cv.remove(); }
    gl.attachShader(pr, o);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a');
  const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n);
  const put = (unit, src) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  };
  const dg = document.createElement('canvas'); dg.width = 400; dg.height = 40;
  const dx = dg.getContext('2d'); dx.font = '700 38px Verdana,sans-serif'; dx.textAlign = 'center'; dx.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) dx.fillText(i, i*40 + 20, 22);
  put(0, img); put(1, dg);
  gl.uniform1i(U('T'), 0); gl.uniform1i(U('D'), 1);
  gl.uniform3fv(U('C'), pal.flat().map(v => v / 255));
  const u = Object.fromEntries(['R','P','t','m0','m1','k','L','S','W','B'].map(n => [n, U(n)]));

  let from = 2, to = calm ? 0 : 2, k = 1, t = 0, last = 0, ptr = null, S = 1, lens = 0, dirty = true;
  const dark = () => hero.classList.toggle('night', to === 1 || to === 2);
  const size = () => {
    S = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = Math.round(cv.clientWidth * S); cv.height = Math.round(cv.clientHeight * S);
    gl.viewport(0, 0, cv.width, cv.height);
    const a = cv.getBoundingClientRect(), b = hero.querySelector('.title').getBoundingClientRect(), g = 14;
    gl.uniform4f(u.B, (b.left-a.left-g)*S, (b.top-a.top-g)*S, (b.right-a.left+g)*S, (b.bottom-a.top+g)*S);
    gl.uniform2f(u.R, cv.width, cv.height); gl.uniform1f(u.S, S); gl.uniform1f(u.W, innerWidth < 860 ? 9 : 12);
    dirty = true;
  };
  const go = m => { if (m === to) return; from = to; to = m; k = moving ? 0 : 1; dirty = true; setTimeout(dark, moving ? 850 : 0);   // recolour the title as the wipe reaches it
   
    $('views').querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === m)); };
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (seen.get(cv) === false || (!moving && !dirty)) return;
    dirty = false;
    if (moving) t += dt;
    if (k < 1) k = Math.min(1, k + dt / 1.5);
    const w = cv.width, h = cv.height;
    const [x, y] = ptr || [w * (.27 + .13 * Math.sin(t * .37)), h * (.56 + .17 * Math.sin(t * .53))];
    lens += ((innerWidth < 860 ? 62 : 105) - lens) * .08; if (!moving) lens = ptr ? 105 : 0;
    gl.uniform2f(u.P, x, y); gl.uniform1f(u.t, t); gl.uniform1f(u.m0, from); gl.uniform1f(u.m1, to); gl.uniform1f(u.k, k); gl.uniform1f(u.L, lens);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  hero.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); ptr = [(e.clientX-r.left)*S, (e.clientY-r.top)*S]; dirty = true; });
  hero.addEventListener('pointerleave', () => { ptr = null; dirty = true; });
  $('views').addEventListener('click', e => { const m = e.target.dataset?.m; if (m) go(+m); });
  new ResizeObserver(size).observe(cv); size(); dark(); eye.observe(cv);
  document.fonts?.ready.then(size);
  requestAnimationFrame(frame);
  if (!calm) setTimeout(() => { if (to === 2) go(0); }, 1100);   // opens as numbers, then the painting washes in
};

// ArtSense: every square of the painting flies to the bar of its colour
const sorter = (img, W, H, px, mid, own) => {
  const cv = $('sort'), cx = cv.getContext('2d'), count = mid.map(() => 0);
  const cols = 10, max = Math.max(...mid.map((_, i) => own.filter(o => o === i).length));
  const seat = own.map(o => count[o]++);
  $('shares').innerHTML = mid.map((c, i) => `<li style="--c:${rgb(c)}">${Math.round(count[i] / px.length * 100)}%</li>`).join('');
  let goal = 0, v = 0, busy = false;
  const ease = x => x < .5 ? 4*x*x*x : 1 - (-2*x + 2)**3 / 2;
  const paint = () => {
    const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w*d)) { cv.width = Math.round(w*d); cv.height = Math.round(h*d); }
    cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, w, h);
    const a = w / W, b = h / H, bw = w / 6, sw = bw * .8 / cols, sh = h * .94 / Math.ceil(max / cols);
    for (let i = 0; i < px.length; i++) {
      const gx = i % W, gy = Math.floor(i / W), q = ease(Math.max(0, Math.min(1, v * 1.7 - (gx / W) * .7))), o = own[i];
      const x1 = o * bw + bw * .1 + (seat[i] % cols) * sw, y1 = h - (Math.floor(seat[i] / cols) + 1) * sh;
      const x = gx*a + (x1 - gx*a)*q, y = gy*b + (y1 - gy*b)*q - Math.sin(q * Math.PI) * h * .12 * ((i * 7 % 11) / 11);
      cx.fillStyle = px[i].css; cx.fillRect(x, y, a + (sw - a)*q + .6, b + (sh - b)*q + .6);
    }
  };
  const run = () => { if (busy) return; busy = true; let last = performance.now();
    const f = now => { const dt = (now - last) / 1000; last = now;
      v = moving ? (goal > v ? Math.min(goal, v + dt/2.4) : Math.max(goal, v - dt/2.4)) : goal; paint();
      if (v !== goal) requestAnimationFrame(f); else busy = false; };
    requestAnimationFrame(f); };
  const flip = g => { goal = g; $('resort').textContent = g ? 'Put the painting back' : 'Sort by colour'; run(); };
  $('resort').addEventListener('click', () => flip(goal ? 0 : 1));
  new ResizeObserver(paint).observe(cv);
  cv.onseen = () => { cv.onseen = null; if (moving) setTimeout(() => flip(1), 900); };
  eye.observe(cv);
};

// Nova: a voice line made of waves
{
  const cv = $('voice'), cx = cv.getContext('2d'); let t = 0, last = 0, once = false;
  const paint = () => {
    const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w*d)) { cv.width = Math.round(w*d); cv.height = Math.round(h*d); }
    cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, w, h);
    const loud = .3 + .7 * Math.abs(Math.sin(t * .8) * Math.sin(t * 1.9 + 1));
    [['#5f8fb4', 1, .6], ['#e8a867', 1.5, .8], ['#ffffff', 2.1, 1]].forEach(([c, f, a], n) => {
      cx.strokeStyle = c; cx.lineWidth = 3; cx.beginPath();
      for (let x = 0; x <= w; x += 3) { const e = Math.sin(x / w * Math.PI) ** 2; cx.lineTo(x, h/2 + Math.sin(x * .022 * f + t * (2.4 + n)) * Math.sin(x * .009 + t + n) * e * h * .42 * a * loud); }
      cx.stroke();
    });
  };
  const f = now => { requestAnimationFrame(f); const dt = Math.min(.05, (now - last)/1000); last = now; if (once && (!moving || !seen.get(cv))) return; once = true; t += dt; paint(); };
  t = 2; eye.observe(cv); new ResizeObserver(paint).observe(cv); requestAnimationFrame(f);
}

const setMotion = on => { moving = on; root.classList.toggle('still', !on); $('pause').setAttribute('aria-pressed', !on); $('pause').textContent = on ? 'Pause motion' : 'Play motion'; };
setMotion(moving);
$('pause').addEventListener('click', () => setMotion(!moving));

load('wave.jpg').then(img => {
  const W = 84, H = 56, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data;
  const px = Array.from({ length: W*H }, (_, i) => { const p = [d[i*4], d[i*4+1], d[i*4+2]]; p.css = rgb(p); return p; });
  const { mid, own } = cluster(px);
  sea(img, mid); sorter(img, W, H, px, mid, own);
}).catch(e => { console.error(e); $('sea').remove(); });   // the plain picture stays if this fails
}
