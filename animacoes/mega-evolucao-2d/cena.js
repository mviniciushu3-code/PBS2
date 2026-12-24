// Mega Evolução no estilo do Pokémon Champions, com sprites 2D.
// Script comum: a página chama CenaMega(THREE, addons, palco, opções) depois de carregar o Three.js.
window.CenaMega = (THREE, { EffectComposer, RenderPass, UnrealBloomPass, OutputPass }, palco, calmo) => {
// ---------- linha do tempo (segundos) ----------
// Tudo segue os quadros de um vídeo do jogo (30 por segundo): t = (quadro - 82) / 30.
const Q = n => (n - 82) / 30, T = { fechada: Q(107), racha: Q(162), solta: Q(170.4), branco: Q(176), branco2: Q(182), revela: Q(188), simbolo: Q(208), pico: Q(220), desfaz: Q(250), corte: Q(268), volta: Q(284), fim: Q(298) };
// O relógio só pula o comecinho parado e corre 10% mais rápido que o vídeo, por igual, do começo ao fim.
const RITMO = 1.1, INI = Q(87), tempo = r => r * RITMO + INI, FIM = (T.fim - INI) / RITMO;
// curva cúbica que passa por todas as chaves sem mudar de velocidade de repente
const curva1 = (t, x, y) => { const n = x.length; if(t <= x[0]) return y[0]; if(t >= x[n - 1]) return y[n - 1]; let i = 0; while(t >= x[i + 1]) i++; const s = k => (y[k + 1] - y[k]) / (x[k + 1] - x[k]), m = k => { if(k === 0) return s(0); if(k === n - 1) return s(n - 2); const a = s(k - 1), b = s(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u; return y[i] * (2 * u3 - 3 * u2 + 1) + m(i) * h * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + m(i + 1) * h * (u3 - u2); };
const curva = (t, l) => l[0][1].map((_, j) => curva1(t, l.map(k => k[0]), l.map(k => k[1][j])));
const PES = -1.5, R = 1.55, CHAO = .72, CENTRO = PES + CHAO * R, SIMB = new THREE.Vector3(0, 2.05, 0);
const lim = x => Math.max(0, Math.min(1, x)), faixa = (t, a, b) => lim((t - a) / (b - a)), suave = x => x * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k, sorte = (a, b) => a + Math.random() * (b - a);
const pulso = (t, a, b, c, d) => Math.min(faixa(t, a, b), 1 - faixa(t, c, d));
const chaves = (t, l) => { let i = 0; while(i < l.length - 2 && t >= l[i + 1][0]) i++; const [a, x] = l[i], [b, y] = l[i + 1], k = suave(faixa(t, a, b)); return Array.isArray(x) ? x.map((v, j) => mix(v, y[j], k)) : mix(x, y, k); };
const cor = h => new THREE.Color(h), sr = c => c.clone().convertLinearToSRGB();
function pintar(w, h, f, srgb = true){ const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1, Math.max(1, Math.sqrt(1.3e6 / Math.max(1, palco.clientWidth * palco.clientHeight))))); palco.prepend(renderer.domElement);
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 16 / 9, .1, 100); cena.add(cam);
const comp = new EffectComposer(renderer); comp.addPass(new RenderPass(cena, cam)); const halo = new UnrealBloomPass(new THREE.Vector2(800, 450), .34, .5, .88); comp.addPass(halo); comp.addPass(new OutputPass());
const medir = () => { const w = palco.clientWidth, h = palco.clientHeight; if(!w) return; renderer.setSize(w, h, false); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
new ResizeObserver(medir).observe(palco); medir();
// O ruído dos véus vem pronto numa textura 3D: calculá-lo em cada pixel era o que mais pesava
const ruido = (() => { const n = 32, d = new Uint16Array(n ** 3); for(let z = 0, i = 0; z < n; z++) for(let y = 0; y < n; y++) for(let x = 0; x < n; x++, i++){ const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; d[i] = THREE.DataUtils.toHalfFloat(v - Math.floor(v)); }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t }; })();
const RUIDO = `
  uniform highp sampler3D uRu;
  float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture(uRu, (i + f + .5) / 32.).r; }
  float fbm(vec3 p){ return vn(p)*.55 + vn(p*2.1+3.)*.28 + vn(p*4.3+7.)*.17; }
  float crista(float n, float k){ return pow(max(0., 1. - abs(n * 2. - 1.) * 1.6), k); }
  vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }`;

// ---------- arena: arco de painéis, chamas laranja, luzes e chão espelhado ----------
const HOR = .70;                                              // altura do horizonte no desenho (0 = topo)
const arena = pintar(1600, 900, (g, W, H) => {
  let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647, hy = H * HOR, cx = W / 2;
  g.fillStyle = '#0a0d16'; g.fillRect(0, 0, W, H);
  for(let i = 0; i < 900; i++){ g.fillStyle = ['#1d2740', '#2a2440', '#173040', '#33283a'][i % 4]; g.globalAlpha = .7; g.fillRect(rn() * W, rn() * hy * .8, 5, 4); } g.globalAlpha = 1;       // plateia
  const cy = hy + 40, r1 = 330, r2 = 560;                      // arco
  g.save(); g.beginPath(); g.rect(0, 0, W, hy); g.clip();
  g.fillStyle = '#071a1f'; g.beginPath(); g.arc(cx, cy, r1, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,150,150,.35)'; g.lineWidth = 2;
  g.save(); g.beginPath(); g.arc(cx, cy, r1, 0, 7); g.clip(); for(let i = -12; i < 13; i++){ g.beginPath(); g.moveTo(cx + i * 60 - 230, cy - 400); g.lineTo(cx + i * 60 + 230, cy + 400); g.moveTo(cx + i * 60 + 230, cy - 400); g.lineTo(cx + i * 60 - 230, cy + 400); g.moveTo(0, cy - i * 52); g.lineTo(W, cy - i * 52); g.stroke(); } g.restore();
  const N = 26, P = (k, r) => { const a = Math.PI * (1 + k / (N / 2)); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  for(let i = 0; i < N / 2; i++) for(let j = 0; j < 2; j++){ const ra = r1 + (r2 - r1) * j / 2, rb = r1 + (r2 - r1) * (j + 1) / 2, o = j * .5, a = P(i + o, ra), b = P(i + 1 + o, ra), c = P(i + .5 + o, rb), d = P(i + 1.5 + o, rb);
    [[a, b, c], [b, d, c]].forEach((t, k) => { const l = 66 + rn() * 74 - j * 12; g.fillStyle = `rgb(${l * .92},${l * .95},${l * 1.08})`; g.beginPath(); t.forEach((p, m) => m ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); g.strokeStyle = '#1b2130'; g.lineWidth = 3; g.stroke(); }); }
  const chama = (x, y, e, v, c1, c2) => { g.save(); g.translate(x, y); g.scale(e * v, e); const f = g.createLinearGradient(0, -260, 0, 60); f.addColorStop(0, c1); f.addColorStop(1, c2); g.fillStyle = f; g.beginPath(); g.moveTo(-120, 60); g.bezierCurveTo(-170, -60, -60, -70, -90, -190); g.bezierCurveTo(-30, -170, -20, -110, -10, -90); g.bezierCurveTo(20, -150, 0, -220, 50, -280); g.bezierCurveTo(50, -190, 120, -160, 100, -70); g.bezierCurveTo(130, -80, 140, -110, 150, -140); g.bezierCurveTo(190, -60, 170, 0, 140, 60); g.closePath(); g.fill(); g.restore(); };
  [[250, hy, .95, 1], [430, hy + 8, .62, -1], [70, hy, 1.15, -1], [1350, hy, .95, -1], [1170, hy + 8, .62, 1], [1530, hy, 1.15, 1]].forEach(([x, y, e, v]) => { chama(x, y, e, v, '#ffb13a', '#e2541c'); chama(x, y + 26, e * .62, v, '#ffe08a', '#ff9a2e'); });
  for(let i = 0; i < 46; i++){ const a = Math.PI * (1.04 + .92 * rn()), r = r1 - 14 - rn() * 40; g.fillStyle = i % 3 ? '#59f0cf' : '#d9fff4'; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3 + rn() * 4, 0, 7); g.fill(); }
  g.restore();
  // chão: o que está acima, refletido e escurecido, com linhas de luz em perspectiva
  g.save(); g.beginPath(); g.rect(0, hy, W, H - hy); g.clip(); g.translate(0, hy * 2); g.scale(1, -1); g.globalAlpha = .42; g.filter = 'blur(5px)'; g.drawImage(g.canvas, 0, 0); g.restore(); g.filter = 'none';
  const f = g.createLinearGradient(0, hy, 0, H); f.addColorStop(0, 'rgba(6,8,18,.35)'); f.addColorStop(1, 'rgba(6,8,18,.85)'); g.fillStyle = f; g.fillRect(0, hy, W, H - hy);
  g.strokeStyle = 'rgba(120,150,220,.16)'; g.lineWidth = 2; for(let i = -16; i < 17; i++){ g.beginPath(); g.moveTo(cx + i * 60, hy); g.lineTo(cx + i * 260, H); g.stroke(); } for(let i = 1; i < 8; i++){ const y = hy + (H - hy) * (i / 8) ** 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = 'rgba(190,240,255,.55)'; g.fillRect(0, hy - 2, W, 3);
}, false);
arena.wrapS = THREE.MirroredRepeatWrapping; arena.wrapT = THREE.ClampToEdgeWrapping;
const fundoU = { uArena: { value: arena }, uTempo: { value: 0 }, uAsp: { value: 1.78 }, uPe: { value: .15 }, uZoom: { value: 1 }, uEsc: { value: 0 }, uAur: { value: 0 }, uNoite: { value: 1 }, uRoxoAr: { value: 0 }, uMorno: { value: 0 }, uMeio: { value: .5 }, uRaioB: { value: .44 }, uBurst: { value: 0 }, uCentro: { value: 0 }, uVerde: { value: 0 }, uNuvem: { value: 0 }, uFeixe: { value: 0 }, uClara: { value: 0 }, uBaixa: { value: 0 }, uFinal: { value: 0 }, uRoxo: { value: 0 }, uRosa: { value: 0 }, uLinhas: { value: 0 }, uSim: { value: new THREE.Vector2(.5, .8) }, uBola: { value: new THREE.Color(0) }, uAlto: { value: new THREE.Color() }, uTinta: { value: new THREE.Color(0) } };
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: fundoU, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .999, 1.); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D uArena; uniform float uNoite, uRoxoAr, uMorno, uMeio, uRaioB, uBurst, uCentro, uVerde, uNuvem, uFeixe, uClara; uniform float uTempo, uAsp, uPe, uZoom, uEsc, uBaixa, uAur, uFinal, uRoxo, uRosa, uLinhas; uniform vec2 uSim; uniform vec3 uBola, uTinta, uAlto; ${RUIDO}
    void main(){
      vec2 s = vec2((vUv.x - .5) * uAsp, vUv.y - uPe);                       // y = 0 na linha dos pés
      vec2 q = vec2(s.x / uZoom / 1.7778 + .5, .235 + s.y / uZoom);
      vec3 ar = texture2D(uArena, q).rgb; float chao = smoothstep(.305, .28, q.y);
      vec3 c = ar * .92;
      // durante a esfera a arena apaga: as chamas vão do laranja ao vinho e o chão fica preto; nas rachaduras, um clarão morno em volta
      vec3 esc = ar * vec3(uEsc, uEsc * mix(.12, 1., uEsc), uEsc * mix(.10, 1., uEsc)) * mix(1., uNoite, chao) * .96 + vec3(.075, .03, .115) * uRoxoAr * (1. - chao);
      vec2 b = s - vec2(0., uMeio - uPe); float rb = length(b) / uRaioB; esc += vec3(.36, .20, .15) * exp(-max(0., rb - .9) * 3.4) * uMorno * (1. - .75 * chao);
      if(uAur < 1.) c = esc;
      vec2 p = (vUv - vec2(.5, .52)) * vec2(uAsp, 1.); float r = length(p);
      if(uAur > 0.){
      // revelação: a arena atrás de uma névoa verde-acinzentada, fios de luz compridos e nuvens roxas vindo das bordas
      float cz = dot(ar, vec3(.33)); vec3 au = mix(vec3(cz), ar, .85) * max(mix(mix(.34, .20, uNuvem), .56, uVerde), uFeixe * .62) + mix(vec3(.225, .270, .225), vec3(.115, .115, .125), uVerde);
      vec2 w = p * mat2(.99, .12, -.12, .99); w += .10 * vec2(vn(vec3(p * 1.5, uTempo * .3)), vn(vec3(p * 1.5 + 9., uTempo * .3)));
      float v1 = crista(fbm(vec3(w.x * .7, w.y * 2., uTempo * .35)), 3.), v2 = crista(fbm(vec3(w.x * .34 + 4., w.y * 3.4 - 2., uTempo * .4)), 13.), v3 = .5, kk = 1. - .6 * uVerde;
      au += vec3(.40, .55, .48) * v1 * .16 * kk + mix(vec3(.50, .80, .92), vec3(1., .93, .66), smoothstep(-.45, .45, p.x)) * v2 * .42 * kk;
      if(uNuvem > 0.){ v3 = fbm(vec3(w * 1.3 + 20., uTempo * .3)); float nv = fbm(vec3(w * vec2(1.7, 2.6) + 40., uTempo * .35)), nuv = smoothstep(.28, .95, r * mix(.55, 1.1, uNuvem) + (v3 - .5) * 1.5) * uNuvem; au = mix(au, mix(vec3(.24, .13, .20), vec3(.56, .33, .50), smoothstep(.30, .72, nv)) + vec3(.16, .10, .16) * v1, nuv * .85);
      au += (vec3(.27, .38, .29) * exp(-r * r * 4.) * (.6 + .8 * nv) + (uClara > 0. ? vec3(.50, .66, .68) * smoothstep(.48, .74, fbm(vec3(w * 2.1 - 13., uTempo * .5))) * exp(-length((vUv - uSim) * vec2(uAsp, 1.)) * 1.7) * uClara : vec3(0.))) * uNuvem; }
      // o clarão que sobra: raios amarelados saindo do centro e, embaixo, dois feixes dourados que varrem a cena
      vec2 c0 = (vUv - vec2(.5, uMeio)) * vec2(uAsp, 1.); float r0 = length(c0), a0 = atan(c0.y, c0.x);
      if(uCentro > 0.){ float ra = pow(vn(vec3(a0 * 4., 2., uTempo * 2.)), 2.) + .35 * pow(vn(vec3(a0 * 12., 5., uTempo * 3.)), 3.); au += (vec3(.95, .74, .46) * ra * exp(-r0 * .9) * 1.2 + vec3(.95, 1., .92) * exp(-r0 * r0 / (.02 + uCentro * uCentro * .55)) * 1.5) * uCentro; }
      if(uFeixe > 0.){ vec2 fe = c0 - vec2(0., -.20); float cu = fe.y - .30 * fe.x - .13 * fe.x * fe.x, ab = .55 + .45 * abs(fe.x), fd = 0.; for(int i = 0; i < 3; i++){ float fi = float(i); fd += exp(-pow(abs(cu + (fi - 1.) * .035 * (1. + fe.x)) * (24. - fi * 5.) / ab, 1.3)) * (.25 + 1.1 * vn(vec3(fe.x * 1.1 + fi * 7. - uTempo * 5., cu * 60., 7. + fi))); }
        au += mix(vec3(1., .80, .44), vec3(1., .97, .86), smoothstep(.3, 1.1, fd)) * fd * uFeixe * smoothstep(-1.1, -.45, fe.x) * .8; }
      // luz do símbolo: estouro branco-azulado, linhas finas que correm para fora e o halo rosa que vira roxo
      if(uBurst + uRoxo + uLinhas > 0.){ vec2 d = (vUv - uSim) * vec2(uAsp, 1.); float rs = length(d), an = atan(d.y, d.x);
      float bn = fbm(vec3(d * 2.4, uTempo * .9)) - .5, rb2 = rs * (1. - bn * .9); au += vec3(.86, 1., .97) * (exp(-rb2 * rb2 / (.003 + uBurst * uBurst * .045)) * 1.25 * min(1., uBurst * 2.5) + exp(-rb2 * 4.2) * .75 * uBurst);
      float linhas = 0.; for(int i = 0; i < 2; i++){ float fi = float(i), nl = 70. + fi * 46., u = an * nl / 6.2832 + fi * 3.3, fat = floor(u), h2 = h1(vec3(fat, 1., 2. + fi)), h3 = h1(vec3(fat, 5., 3. + fi)), cor2 = fract(h2 * 7. + uTempo * (.8 + h3 * .7)), ini = .10 + cor2 * .75, co = .12 + .42 * h3 * h3, lg = (.0007 + .0009 * h2) * (1. + rs * 1.2), fo = .35 + .65 * h1(vec3(fat, 9., 4. + fi));
        float ds = abs(fract(u) - .5) * 6.2832 / nl * rs; linhas += fo * smoothstep(lg * 1.8, lg * .4, ds) * step(.45, h2) * smoothstep(ini, ini + .05, rs) * smoothstep(ini + co, ini + co * .5, rs); }
      float larg = smoothstep(.10, .3, rs) * smoothstep(1.2, .3, rs), le = pow(vn(vec3(an * 5., 3., uTempo * .7)), 3.);
      au = mix(au, au * .75 + mix(vec3(.62, .50, .56), vec3(.62, .60, .72), smoothstep(-.4, .5, d.x)) * .62, le * larg * uLinhas * .9);
      vec3 miolo = mix(mix(vec3(.31, .25, .50), vec3(.70, .34, .72), smoothstep(0., .5, uRosa)), vec3(.80, .46, .60), smoothstep(.5, 1., uRosa));
      au = mix(au, miolo * (1. + .10 * bn), uRoxo * smoothstep(.34, .06, rs * (1. - bn * .5)) * .93);
      au += vec3(1., .97, 1.) * linhas * uLinhas * .8; }
      c = mix(c, au, uAur); }
      // close final: arena escura e desfocada
      if(uFinal > 0.){ vec3 fi = ar * vec3(.07, .08, .08) + vec3(.022, .032, .030) + vec3(.05, .07, .13) * exp(-dot(p - vec2(0., .35), p - vec2(0., .35)) * 5.) * uVerde;
      c = mix(c, fi, uFinal); }
      gl_FragColor = vec4(lin(c), 1.); }` })); fundo.frustumCulled = false; fundo.renderOrder = -10; cena.add(fundo);

// ---------- Pokémon (sprite 40×30) e reflexo no chão ----------
const E = 8, PX = 1.15 / 40 * 2.75, pele = () => { const c = Object.assign(document.createElement('canvas'), { width: 52 * E, height: 42 * E }), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.NearestFilter; return t; };
const peles = [0, 1].map(() => [pele(), pele()]), pokeU = { uNormal: { value: peles[0][0] }, uBranco: { value: peles[0][1] }, uLuz: { value: 0 } };       // [base, mega] × [cores normais, todo aceso]
const poke = new THREE.Group(); poke.position.y = PES; cena.add(poke);
const plano = op => new THREE.Mesh(new THREE.PlaneGeometry(52 * PX, 42 * PX), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...pokeU, uOp: { value: op } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform sampler2D uNormal, uBranco; uniform float uLuz, uOp; void main(){ vec4 a = texture2D(uNormal, v), b = texture2D(uBranco, v); float al = mix(a.a, b.a, uLuz); if(al < .002) discard; vec3 c = mix(a.rgb * a.a, b.rgb * b.a, uLuz) / al; gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), al * uOp); }` }));
const corpo = plano(1), refl = plano(.2); corpo.position.y = 13 * PX; corpo.renderOrder = 4; refl.position.y = -13 * PX; refl.scale.y = -1; refl.renderOrder = 1; poke.add(corpo, refl);
let mon = null, tr = null;
// centro do corpo, medido nos pixels do sprite: média entre o centro de massa e o meio do contorno
let meio = [[0, 0], [0, 0]];
function centro(im){ const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }), g = c.getContext('2d'); g.drawImage(im, 0, 0, 40, 30); const d = g.getImageData(0, 0, 40, 30).data; let n = 0, sx = 0, sy = 0, x0 = 40, x1 = 0, y0 = 30, y1 = 0;
  for(let i = 0; i < 1200; i++) if(d[i * 4 + 3] > 127){ const x = i % 40 + .5, y = (i / 40 | 0) + .5; n++; sx += x; sy += y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return n ? [((sx / n + (x0 + x1) / 2) / 2 - 20) * PX, (28 - (sy / n + (y0 + y1) / 2) / 2) * PX] : [0, 0]; }
function pintarPoke(i, luz){ pokeU.uNormal.value = peles[i][0]; pokeU.uBranco.value = peles[i][1]; pokeU.uLuz.value = luz; }
function prepararPoke(){ peles.forEach((par, i) => par.forEach((t, luz) => { const g = t.image.getContext('2d'); g.clearRect(0, 0, 52 * E, 42 * E); tr.desenhar(g, { t: i, estilo: 'luz', x: 6 * E, y: 6 * E, escala: E, manual: { forma: i, mistura: i, luz } }); t.needsUpdate = true; })); }

// ---------- estrela da pedra, na barriga ----------
const estrela = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uG: { value: 0 }, uCor: { value: new THREE.Vector3(1, 1, .8) } },
  vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uA, uG; uniform vec3 uCor;
    float ra(vec2 p, float a, float w, float l){ float c = cos(a), s = sin(a); p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y); return exp(-abs(p.y) * w * (1. + abs(p.x) * 3.)) * pow(max(0., 1. - abs(p.x) / l), 2.); }
    void main(){ float r = length(v); vec3 c = vec3(1.) * exp(-r * r * 90.) + uCor * exp(-r * r * 14.) * .35;
      c += vec3(1., 1., .93) * (ra(v, uG, 60., 1.) + ra(v, uG + 1.571, 60., .95)) * 1.1;
      c += vec3(.45, 1., .8) * ra(v, uG + .55, 80., .75) * .8 + vec3(1., .72, .35) * ra(v, uG - .5, 80., .7) * .8;
      gl_FragColor = vec4(c * uA, 1.); }` })); estrela.renderOrder = 6; estrela.position.set(0, -.62, .1); cena.add(estrela);

// ---------- fitas de luz: tiras largas e translúcidas, com fios ao longo do comprimento ----------
function fita(pts, larg, cores, { fechada = false, ordem = 7, plana = false } = {}){
  const cv = new THREE.CatmullRomCurve3(pts, fechada), n = 120, pos = [], uv = [], idx = [];
  for(let i = 0; i <= n; i++){ const k = i / n, p = cv.getPoint(k), g = cv.getTangent(k), nx = plana ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(-g.y, g.x, 0).normalize(), w = (Array.isArray(larg) ? mix(larg[0], larg[1], k) : larg) / 2;
    pos.push(p.x - nx.x * w, p.y - nx.y * w, p.z, p.x + nx.x * w, p.y + nx.y * w, p.z); uv.push(k, 0, k, 1); if(i < n){ const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uA: { value: 0 }, uIni: { value: 0 }, uFim: { value: 1 }, uS: { value: Math.random() * 50 }, uFrente: { value: 0 }, c0: { value: cor(cores[0]) }, c1: { value: cor(cores[1]) }, c2: { value: cor(cores[2]) } },
    vertexShader: `varying vec2 v; varying float vZ; void main(){ v = uv; vZ = (modelMatrix * vec4(position, 1.)).z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v; varying float vZ; uniform float uA, uIni, uFim, uS, uFrente; uniform vec3 c0, c1, c2; ${RUIDO}
      void main(){ float b = smoothstep(0., .18, v.y) * smoothstep(1., .55, v.y), fio = .45 + .55 * vn(vec3(v.x * 2.5, v.y * 6., uS)) + .6 * crista(vn(vec3(v.x * 1.2, v.y * 8., uS + 4.)), 5.);
        float q = uFim > uIni ? smoothstep(uIni, uIni + .22, v.x) * smoothstep(uFim, uFim - .10, v.x) : 0.;
        vec3 c = v.x < .5 ? mix(c0, c1, v.x * 2.) : mix(c1, c2, v.x * 2. - 1.); float a = b * q * fio * uA * smoothstep(0., .14, v.x) * smoothstep(1., .9, v.x) * mix(1., smoothstep(.2, 1., vZ), uFrente); gl_FragColor = vec4(c * a * .8 + a * a * .06, a * .34); }` })); m.renderOrder = ordem; m.frustumCulled = false; return m; }
// ---------- a bola: energia -> pedra -> placas ----------
// Rachaduras traçadas sobre quatro quadros do jogo alinhados na mesma esfera; pontos em pixels, centro (410, 410), raio 398.
// Cada trecho: pontos e camadas [cor, de, até, força], medidas a partir da linha (+ = para cima ou para a esquerda):
// r = vão escuro, g = brasa, b = parede clara da pedra
const LIN = [
  [[[72, 170], [96, 206], [120, 244]], ['g', -3.5, 2.5, 1], ['b', 2.5, 7, .5]],
  [[[120, 244], [162, 240], [205, 242], [248, 243], [290, 256]], ['r', 0, 6.5, 1], ['g', -5, 1, 1]],
  [[[290, 256], [322, 300], [360, 354]], ['r', 3, 6, 1], ['r', -6, -3, 1], ['g', -4, 4.5, 1]],
  [[[360, 354], [378, 296], [398, 215], [420, 166], [444, 112]], ['r', 0, 6, 1], ['g', -5.5, 1, 1]],
  [[[390, 94], [345, 150], [312, 192], [290, 256]], ['r', -4.5, 4.5, 1]], [[[299, 228], [290, 256]], ['g', -5, 0, 1]],
  [[[164, 96], [196, 82], [240, 69], [292, 68], [340, 82], [390, 94], [444, 111], [472, 104]], ['r', -3.5, 4, 1]],
  [[[472, 104], [490, 68], [514, 32]], ['r', -1, 7.5, 1]], [[[472, 104], [488, 74], [500, 52]], ['g', -5, 0, 1]],
  [[[472, 104], [512, 125]], ['r', -3.5, 4.5, 1]], [[[505, 126], [520, 121], [552, 110]], ['g', -4, 1.5, 1]],
  [[[512, 122], [550, 104], [595, 94], [656, 96]], ['r', -1, 6.5, 1]],
  [[[512, 125], [560, 160], [600, 206], [634, 254]], ['r', -3, 3, 1]], [[[634, 254], [662, 302], [690, 372], [712, 460]], ['r', -2, 2, .45]],
  [[[360, 350], [368, 388], [374, 416], [383, 443]], ['r', -6, -2, 1], ['g', -3, 4.5, 1]],
  [[[383, 443], [322, 464], [258, 487], [158, 518]], ['b', -7, 0, .85], ['g', -1, 5, 1]],
  [[[383, 443], [430, 468], [482, 492], [570, 528]], ['b', -7, 0, .85], ['g', -1, 5, 1]],
  [[[570, 528], [612, 509], [655, 488], [708, 460]], ['b', -5, 3, .95], ['g', 2, 4.5, .6]],
  [[[708, 460], [738, 465], [774, 468]], ['b', -4, 0, .8], ['g', -1, 4, 1]],
  [[[774, 468], [786, 425], [798, 370], [801, 320], [790, 262]], ['b', -3, 2, 1]],
  [[[158, 518], [140, 548], [122, 577]], ['b', 2, 6, .6], ['g', -3, 3, 1]], [[[122, 577], [92, 588], [56, 602]], ['g', -1, 3.5, .9], ['b', -5, 0, .7]], [[[122, 577], [146, 636], [176, 706]], ['b', -3, 3, .75]],
  [[[570, 528], [552, 566]], ['g', -1, 4, .9]], [[[570, 528], [546, 580], [512, 645], [482, 706]], ['b', -5, 3, .8]],
  [[[770, 468], [764, 548], [742, 628], [716, 706]], ['b', -2.5, 2.5, .7]],
  [[[120, 244], [112, 300], [114, 366], [124, 432], [158, 518]], ['b', -3, 2.5, .38]]];
const LASCAS = [[[126, 436], [104, 500], [142, 512], 'r', .42], [[124, 420], [128, 446], [146, 494], 'b', .3], [[374, 296], [350, 338], [362, 344], 'r', .4], [[402, 176], [387, 214], [393, 246], 'b', .5]];
// câmera do vídeo: a esfera aparece virada 7,5° para cima em relação ao traçado; a beirada e a base ficam no lugar
const virar = q => { const x = (q[0] - 410) / 398, y = (410 - q[1]) / 398, r = Math.hypot(x, y), w = (1 - suave(faixa(r, .84, .985))) * suave(faixa(y, -.73, -.5)); if(w > 0){ const z = Math.sqrt(Math.max(0, 1 - r * r)), a = .131 * w; q[1] = 410 - 398 * (y * Math.cos(a) + z * Math.sin(a)); } };
LIN.forEach(([l]) => l.forEach(virar)); LASCAS.forEach(l => l.slice(0, 3).forEach(virar));
const S = 2048, fx = x => ((x - 410) / 398 * .5 + .5) * S, fy = y => ((y - 410) / 398 * .5 + .5) * S, tom = (c, f) => c === 'r' ? `rgb(${Math.round(255 * f)},0,0)` : c === 'g' ? `rgb(0,${Math.round(255 * f)},0)` : `rgb(0,0,${Math.round(255 * f)})`;
const racho = pintar(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; let s = 11; const rn = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
  LIN.forEach(([p, ...cam]) => {
    // quebra cada reta em pedaços curtos e irregulares; a linha é a mesma para todas as camadas
    const l = [p[0]]; for(let i = 1; i < p.length; i++){ const a = p[i - 1], b = p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 21)); for(let k = 1; k <= n; k++) l.push(k < n || i < p.length - 1 ? [mix(a[0], b[0], k / n) + rn() * 2.6, mix(a[1], b[1], k / n) + rn() * 2.6] : b); }
    const nor = l.map((_, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], h = Math.hypot(dx, dy) || 1; let n = [dy / h, -dx / h]; if(Math.abs(dx) > Math.abs(dy) * .8 ? n[1] > 0 : n[0] > 0) n = [-n[0], -n[1]]; return n; });
    cam.forEach(([c, de, ate, f]) => { g.fillStyle = tom(c, f); g.beginPath(); const A = l.map((q, i) => { const o = de * (1 + rn() * .5); return [q[0] + nor[i][0] * o, q[1] + nor[i][1] * o]; }), B = l.map((q, i) => { const o = ate * (1 + rn() * .5); return [q[0] + nor[i][0] * o, q[1] + nor[i][1] * o]; }).reverse(); [...A, ...B].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x), fy(y))); g.closePath(); g.fill(); }); });
  LASCAS.forEach(([a, b, d, c, f]) => { g.fillStyle = tom(c, f); g.beginPath(); [a, b, d].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x), fy(y))); g.closePath(); g.fill(); }); }, false);
const brilhoR = pintar(512, 512, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgb(17,17,17)';
  LIN.forEach(([p, ...cam]) => { if(cam.some(c => c[0] === 'g')) for(let w = 1; w <= 10; w++){ g.lineWidth = w * 2.6; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x) / 4, fy(y) / 4)); g.stroke(); } }); }, false);
// Distância de cada ponto até o centro andando pelas próprias rachaduras (vermelho) e afastamento da linha (verde)
const nos = []; const no = q => { let i = nos.findIndex(n => Math.hypot(n[0] - q[0], n[1] - q[1]) < 10); if(i < 0) i = nos.push([q[0], q[1], 1e9]) - 1; return i; };
const elos = LIN.flatMap(([l]) => l.slice(1).map((b, i) => { const a = l[i]; return [no(a), no(b), Math.hypot(b[0] - a[0], b[1] - a[1]), a, b]; }));
nos[no(LIN[12][0][3])][2] = 0; for(let k = 0; k < nos.length; k++) elos.forEach(([a, b, d]) => { nos[b][2] = Math.min(nos[b][2], nos[a][2] + d); nos[a][2] = Math.min(nos[a][2], nos[b][2] + d); });
const longe = Math.max(...nos.map(n => n[2]));
const caminho = pintar(1024, 1024, g => { g.fillStyle = 'rgb(255,255,0)'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round';
  const pc = elos.flatMap(([i, j, d, a, b]) => { const n = Math.max(1, Math.ceil(d / 7)), A = nos[i][2], B = nos[j][2]; return Array.from({ length: n }, (_, k) => { const m = (k + .5) / n; return [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[0], b[0], (k + 1) / n), mix(a[1], b[1], (k + 1) / n), Math.min(A + m * d, B + (1 - m) * d) / longe]; }); }).sort((a, b) => b[4] - a[4]);
  for(const m of [22, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1]){ g.lineWidth = m * 2 * 1024 / 796; pc.forEach(([x, y, u, v, d]) => { g.strokeStyle = `rgb(${Math.round(d * 255)},${Math.round(Math.min(1, m / 9) * 255)},0)`; g.beginPath(); g.moveTo(fx(x) / 2, fy(y) / 2); g.lineTo(fx(u) / 2, fy(v) / 2); g.stroke(); }); } }, false);
const alcance = pintar(512, 512, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.lineCap = g.lineJoin = 'round';
  for(let m = 120; m >= 2; m -= m > 30 ? 3 : 1){ g.strokeStyle = `rgb(${Math.round(m / 120 * 255)},0,0)`; g.lineWidth = m * 2 * 512 / 796; LIN.forEach(([p, ...cam]) => { if(!cam.some(c => c[0] === 'g')) return; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x) / 4, fy(y) / 4)); g.stroke(); }); } }, false);
const LONGE = (() => { const n = 128, d = new Uint16Array(n * n), seg = LIN.filter(([, ...c]) => c.some(q => q[0] === 'g')).flatMap(([l]) => l.slice(1).map((b, i) => [l[i], b])), k = 8;
  for(let j = 0, o = 0; j < n; j++) for(let i = 0; i < n; i++, o++){ const x = 410 + ((i + .5) / n * 2 - 1) * 398, y = 410 - ((j + .5) / n * 2 - 1) * 398; let s = 0; for(const [a, b] of seg){ const ux = b[0] - a[0], uy = b[1] - a[1], t = lim(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy)); s += Math.exp(-Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t) / k); } d[o] = THREE.DataUtils.toHalfFloat(Math.max(0, -k * Math.log(s))); }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
// cor entre as faixas de luz: 19 quadros (107 a 161, de 3 em 3) por 8 alturas, de baixo para cima, medida no vídeo
const VALES = "1006194e34685f2e5886467ba38ecb7b55a143194b380f2b 2c2a47706ba08a609f95549d8c5fa59159a1843c756f2352 6881a5a7d2ede6f0f9cdccefa374ba9c54a4a541859e3d85 93dae490d1ecb7e8f9ebfafcbebef7aa77e1a980d58e4590 b0fcf2d1fefccdfcfcb6f9fb96c7f7b4c7f6a690f9a56bca a9fff2ccfefcd7fdfdc8fefbb1fdfc87c2fba6c2f5a48af0 99fdcfcdfefddffefdb8fdfcb5fefca9fefd8ac6f8a8c1fa 96febdabfee9cefefcbffdfdadfdfda8fefd98ecfc81b8f4 adfdb6b5fde4b5fdf6c0fdfdb6fdfdb1fdfda9fefdb2f4f7 c3fcb6b8fdc2befeefa9fde8befdfdb5fdfdb0fdfe91e4f7 e7fdb3d1fdc1b6fec1aefad297f8d1affefbbbfdfec5fdfd bcbc88b7cb9dd0fdc4b5f7c3aff7d59be1c9b1fcfac2fdfd a28e6fc2b697c8d2b4c1edb8b8f0cea3dbc0b4e9de9cd5d5 79555aaa8e83ac9c86afaea1adb8a1a3bea9aed4bd9cbcba 4f283f865e6e876c6b98887da89495b0a7a7abb6aaacbebb 26061f6136516245547255649b758089737da6939cb2a7aa 15000c42273b44293f4d32466d4b54664d5b8c74839b8392 0e00053c273340293b422a39563b43644c57866e7b927a87 0c0001301e253e2c34462e384f3a3a6b555c856e78917a86".split(' '), paleta = (() => { const d = new Uint8Array(19 * 8 * 4); VALES.forEach((l, x) => { for(let y = 0; y < 8; y++){ const c = parseInt(l.substr(y * 6, 6), 16); d.set([c >> 16, c >> 8 & 255, c & 255, 255], (y * 19 + x) * 4); } }); const t = new THREE.DataTexture(d, 19, 8, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
// cor da pedra nos quadros 160, 163 e 170: superfície de 4º grau ajustada aos pixels do vídeo
const PEDRAS = [[[0.385,0.314,0.338],[0.59,0.571,0.535],[0.654,0.609,0.707],[-0.57,-0.599,-0.467],[-0.529,-0.446,-0.633],[-0.113,-0.121,-0.143],[-0.324,-0.303,-0.367],[-0.097,-0.042,0.027],[0.556,0.471,0.556],[0.014,-0.092,-0.014],[-0.371,-0.369,-0.351],[-0.768,-0.604,-0.705],[0.094,0.104,0.12],[0.185,0.172,0.221],[-0.154,-0.047,-0.122]],[[0.522,0.379,0.381],[0.58,0.573,0.553],[0.551,0.689,0.755],[-0.343,-0.413,-0.349],[-0.742,-0.8,-0.922],[-0.141,-0.155,-0.168],[-0.438,-0.334,-0.361],[0.023,0.09,0.183],[0.678,0.485,0.508],[-0.149,-0.092,-0.041],[-0.416,-0.371,-0.358],[-0.676,-0.806,-0.742],[0.138,0.153,0.138],[0.284,0.182,0.207],[-0.034,-0.029,-0.08]],[[0.798,0.581,0.525],[0.534,0.575,0.594],[0.079,0.357,0.551],[-0.32,-0.37,-0.424],[-0.289,-0.563,-0.643],[-0.135,-0.154,-0.165],[-0.375,-0.437,-0.382],[0.081,0.092,0.138],[0.676,0.741,0.628],[-0.328,-0.299,-0.089],[-0.419,-0.502,-0.447],[-0.289,-0.451,-0.674],[0.104,0.132,0.129],[0.125,0.265,0.201],[-0.066,0.025,-0.1]]], pedraTex = (() => { const n = 64, d = new Uint16Array(n * n * 3 * 4), h = THREE.DataUtils.toHalfFloat; PEDRAS.forEach((C, k) => { for(let j = 0; j < n; j++) for(let i = 0; i < n; i++){ let x = (i + .5) / n * 2 - 1, y = Math.max(-.66, (j + .5) / n * 2 - 1); const r = Math.hypot(x, y); if(r > .95){ x *= .95 / r; y *= .95 / r; } const c = [0, 0, 0]; let q = 0; for(let a = 0; a < 5; a++) for(let b = 0; b < 5 - a; b++, q++) for(let m = 0; m < 3; m++) c[m] += C[q][m] * x ** a * y ** b; d.set([...c.map(v => h(Math.max(.02, v))), h(1)], ((k * n + j) * n + i) * 4); } }); const t = new THREE.DataTexture(d, n, n * 3, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const bolaU = { uFase: { value: 18 }, uQ: { value: 0 }, uPaleta: { value: paleta }, uPedraTex: { value: pedraTex },  uTempo: { value: 0 }, uA: { value: 0 }, uCor: { value: new THREE.Color() }, uPedra: { value: 0 }, uRacha: { value: 0 }, uCalor: { value: 0 }, uRes: { value: 1 }, uBase: { value: .72 }, uMapa: { value: racho }, uBrilho: { value: brilhoR }, uCaminho: { value: caminho }, uAlcance: { value: alcance }, uAbre: { value: 0 }, uEngole: { value: 0 }, uGiro: { value: 0 } };
const PEDRA = `uniform float uRacha, uCalor, uAbre, uEngole, uQ; uniform sampler2D uPedraTex; uniform sampler2D uMapa, uBrilho, uCaminho, uAlcance;
    // n só entra quando a placa gira
    vec3 fatia(vec2 p, float k){ vec2 u = clamp(p * .5 + .5, .01, .99); return texture2D(uPedraTex, vec2(u.x, (u.y + k) / 3.)).rgb; }
    vec3 pedraCor(vec2 p, vec3 n){ vec3 pe = mix(mix(fatia(p, 0.), fatia(p, 1.), smoothstep(161., 162.5, uQ)), fatia(p, 2.), smoothstep(163., 170., uQ));
      pe *= .96 + .08 * fbm(vec3(p * vec2(1.6, 3.2), 5.)); return pe * (1. + .5 * dot(n - vec3(p, sqrt(max(0., 1. - dot(p, p)))), vec3(-.16, .95, .10))); }
    // reflexos coloridos: a estrela corre para a direita, a linha de baixo vai do dourado ao verde-água
    float ch3(float a, float b){ return smoothstep(a, b, uQ); }
    vec2 seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float k = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return vec2(length(p - a - d * k), k); }
    vec3 reflexos(vec2 p){ if(uQ < 148. || uQ > 168.) return vec3(0.); float f = uQ - 156.; vec2 e = vec2(-.02 + f * .115, .11 + f * .011), d, h; p += .035 * vec2(sin(p.y * 9. + uQ * .2), sin(p.x * 8. + 1.)); d = p - e; d.y += .05 * d.x * d.x; vec3 c = vec3(0.);
      float viva = smoothstep(148., 152., uQ) * smoothstep(168., 161., uQ), am = smoothstep(152., 156.5, uQ), cedo = 1. - smoothstep(153., 157., uQ);
      vec3 ca = mix(vec3(.55, .75, .95), vec3(.80, .66, .38), am), cb = mix(vec3(.85, .38, .30), vec3(.72, .46, .14), am);
      h = seg(d, vec2(-.02, 0.), vec2(max(.18, .93 - e.x), .10)); c += mix(ca, cb, smoothstep(.1, .6, h.y)) * (exp(-h.x * 60.) * .8 + exp(-h.x * 16.) * .22) * (1. - h.y * .75) * mix(1., .45, smoothstep(157., 161., uQ));
      h = seg(d, vec2(-.24, .09), vec2(.12, -.09)); c += ca * (exp(-h.x * 55.) * .75 + exp(-h.x * 18.) * .2) * sin(3.14 * clamp(h.y, .02, .98)); c += ca * exp(-dot(d, d) * 260.) * .5;
      h = seg(p + vec2(.10 * sin(p.y * 5. + 1.), 0.), e, vec2(.02, -.55)); c += mix(vec3(.40, .48, .95), vec3(.75, .40, .30), h.y) * (exp(-h.x * 34.) * .45 + exp(-h.x * 10.) * .22) * cedo;
      vec2 q = p; q.y += .03 * sin(p.x * 4. + uQ * .12); h = seg(q, vec2(-.66, -.62), vec2(.62, -.46)); c += mix(vec3(.72, .52, .24), vec3(.22, .55, .50), smoothstep(.3, .6, h.y)) * (exp(-h.x * 40.) * .45 * (1. - ch3(158., 162.)) + exp(-h.x * 9.) * .24) * sin(3.14 * clamp(h.y, 0., 1.)) * smoothstep(168., 163., uQ) / max(viva, .3);
      h = seg(p, vec2(-.62, .66), vec2(-.12, .48)); c += vec3(.30, .26, .26) * exp(-h.x * 26.) * sin(3.14 * h.y) * smoothstep(154., 158., uQ); h = seg(p, vec2(-.45, .50), vec2(.05, .64)); c += vec3(.24, .20, .22) * exp(-h.x * 30.) * sin(3.14 * h.y) * smoothstep(154., 158., uQ);
      return c * viva; }
    // rachaduras: vão escuro, borda em brasa que clareia, brilho em volta; vao = quanto do vão escuro aparece
    vec3 rachar(vec3 c, vec2 p, float vao, out float dl, out float larg){ vec2 cm = texture2D(uCaminho, p * .5 + .5).rg; float idade = uRacha - cm.r, abre = uAbre; dl = texture2D(uAlcance, p * .5 + .5).r * 120. * (1. + .16 * (vn(vec3(p * 7., 2.)) - .5));
      float cresce = smoothstep(0., .02, idade) * smoothstep(abre * 1.15 + .24, abre * 1.15 + .08, cm.g);
      vec3 m = min(vec3(1.), texture2D(uMapa, p * .5 + .5).rgb) * cresce; float hal = min(1., texture2D(uBrilho, p * .5 + .5).r) * smoothstep(0., .02, idade);
      vec3 brasa = uCalor < .5 ? mix(vec3(1., .42, .20), vec3(1., .62, .42), uCalor * 2.) : mix(vec3(1., .62, .42), vec3(1., .90, .68), uCalor * 2. - 1.); float fr = smoothstep(.75, .1, uCalor);
      c = mix(c, vec3(.27, .14, .15), m.r * vao * (.25 + .75 * fr)); c = mix(c, brasa, m.r * vao * (1. - fr) * .30); c = mix(c, mix(mix(vec3(.80, .52, .46), vec3(.92, .84, .86), smoothstep(.62, .95, length(p))), vec3(1., .88, .74), uCalor), min(1., m.b * 1.25) * vao); c += brasa * hal * (.10 + uCalor * .07); c = mix(c, brasa * (1. + uCalor * .22), m.g * smoothstep(4.6, 2.2, dl));
      // a luz sobe pelas frestas, alarga e por fim engole as placas
      larg = uCalor * uCalor * .5 * (.55 + .9 * vn(vec3(p * 4.5, 6.))) + uEngole * uEngole * 20.;
      c += vec3(1., .52, .20) * exp(-max(0., dl - larg) / (3. + uCalor * 5. + uEngole * 12.)) * (uCalor * .10 + uEngole * .5);
      return mix(c, vec3(1., .95, .80), smoothstep(larg + 1.5, larg - 1.5, dl) * smoothstep(.4, 1., uCalor) * .8); }`;
const bola = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.8, R * 2.8), new THREE.ShaderMaterial({ uniforms: bolaU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uTempo, uA, uBase, uFase; uniform sampler2D uPaleta; ${RUIDO} ${PEDRA}
    float ch(float a, float b){ return smoothstep(a, b, uQ); }
    // faixa de luz num ponto da casca: ruído bem esticado no sentido do giro, inclinado, correndo da esquerda para a direita
    float faixas(vec2 p, out float fino){ float r2 = min(.999, dot(p, p)); vec3 q = vec3(p, sqrt(1. - r2)); q.xy = mat2(.93, -.37, .37, .93) * q.xy; q.yz = mat2(.988, .155, -.155, .988) * q.yz; float g = atan(q.x, q.z + .22), a = g - uTempo * 3.4 + uFase;
      float dob = vn(vec3(a * .7, q.y * 1.6, 4.)) - .5, ond = vn(vec3(a * 1.6, q.y * 4., 14.)) - .5, y = q.y + dob * .42 + ond * .10; float n = vn(vec3(a * .8, y * 3.4, 11.)) * .36 + vn(vec3(a * 1.2 + 3., y * 8., 23.)) * .36 + vn(vec3(a * 1.7, y * 19., 31.)) * .19 + vn(vec3(a * 2.6, y * 40., 41.)) * .09; fino = vn(vec3(a * 1.5, y * 6., 3.)) * .6 + vn(vec3(a * 2.6, y * 15., 8.)) * .4; return n; }
    void main(){
      vec2 p = v; float r = length(p); if(r > 1.4) discard; float px = fwidth(r) * 1.1;
      float pedra = ch(147., 155.), Rv = mix(1.045, 1., ch(144., 150.)), base = -uBase + .06 * pow(abs(p.x), 6.);
      float px2 = px + .022 * (1. - ch(143., 150.)), cheio = smoothstep(Rv + px2, Rv - px2, r), chao = smoothstep(base - px, base + px, p.y);
      float alt = p.y / 1.045; vec3 val = texture2D(uPaleta, vec2((clamp(uQ, 107., 161.) - 107.) / 3. / 19. + .5 / 19., clamp(alt * .5 + .5, .02, .98))).rgb;
      float fino, k = ch(134., 146.); vec2 pc = p / (1.05 + .055 * k); float n = r < 1.05 + .055 * k ? faixas(pc, fino) : 0.;
      // quanto da esfera a luz cobre, quadro a quadro; no começo ela sobe do chão
      float cob = uQ < 118. ? mix(.415, .36, ch(105., 118.)) : uQ < 128. ? mix(.36, .43, ch(118., 128.)) : uQ < 146. ? mix(.43, .47, ch(128., 146.)) : uQ < 152. ? mix(.47, .575, ch(146., 152.)) : mix(.575, .72, ch(152., 159.));
      float sobe = smoothstep(alt * .40 + .30, alt * .40 + .62, (uQ - 91.) / 15.); cob += (1. - sobe) * .62;
      float e = n - cob, luz = smoothstep(-.012, .05 + .09 * ch(146., 154.), e), alma = smoothstep(.02, .10 + .08 * ch(146., 152.), e) * (1. - .75 * ch(149., 154.)), bor = sqrt(max(0., 1. - dot(pc, pc)));
      float ponta = mix(1., smoothstep(0., .22, bor), k); luz *= mix(1., smoothstep(-.02, .10, e + bor * .25), k);
      // vales: antes de fechar, um azul-noite transparente; depois a cor medida, com fios finos por cima
      val *= 1. + (fino - .5) * .42 * (1. - pedra); vec3 azul = mix(vec3(.05, .09, .30), vec3(.16, .07, .28), ch(104., 109.)); val = mix(azul, val, ch(106., 114.));
      float av = mix(.55 * sobe, 1., ch(107., 115.));
      vec3 pe = pedraCor(p, vec3(p, sqrt(max(0., 1. - r * r)))) + reflexos(p); val = mix(val, pe, pedra);
      if(uRacha > 0.){ float dl, larg; val = rachar(val, p, 1., dl, larg); }
      // embaixo do chão sobra só o reflexo roxo
      float poca = ch(146., 151.); vec3 rx = mix(vec3(.30, .08, .32), vec3(.12, .02, .15), smoothstep(base, -1., p.y)) * (.75 + .6 * crista(fbm(vec3(p.x * 1.6, p.y * 5., uTempo * 1.4)), 2.5)); rx *= 1. - .85 * ch(152., 161.);
      val = mix(val, rx, poca * (1. - chao)); av *= mix(1., mix(1. - ch(160., 162.), 1., chao), poca);
      // cor da luz: branca, com beirada rosada no começo e no fim
      vec3 rosa = mix(mix(vec3(.86, .62, .95), mix(val, vec3(1.), .45), ch(110., 118.)), vec3(.97, .74, .94), ch(140., 147.)), lz = mix(rosa, vec3(1.02), alma); luz *= (1. - .93 * ch(151., 159.)) * (1. - ch(159., 161.)) * mix(1., .35, poca * (1. - chao));
      float cl = smoothstep(1.05 + .055 * k + px2 * .6, 1.05 + .055 * k - px2, r), al = cheio * av;
      vec3 pre = lin(val) * al; float fl = luz * cl * mix(.92, 1., ch(100., 106.)); pre = mix(pre, lin(lz) * (1. + .25 * alma), fl); al = mix(al, 1., fl);
      // contorno arroxeado em volta
      float halo = exp(-max(0., r - Rv) * 13.) * ch(103., 110.) * mix(1., .35, ch(120., 132.)) * (1. - ch(148., 156.)) * smoothstep(1.4, 1.15, r); pre += vec3(.10, .03, .16) * halo * (1. - al); al = max(al, halo * .35);
      gl_FragColor = vec4(pre, al) * uA; }` })); bola.position.set(0, CENTRO, .05); bola.renderOrder = 5; cena.add(bola);

// ---------- explosão: as placas se soltam pelas rachaduras e voam, com a luz saindo do meio ----------
const arco = (a, b) => { let u = Math.atan2(a[1] - 410, a[0] - 410), v = Math.atan2(b[1] - 410, b[0] - 410); if(v - u > Math.PI) v -= 6.2832; if(u - v > Math.PI) v += 6.2832; const n = Math.max(2, Math.ceil(Math.abs(v - u) / .09)); return Array.from({ length: n + 1 }, (_, i) => { const k = mix(u, v, i / n); return [410 + Math.cos(k) * 398, 410 + Math.sin(k) * 398]; }); };
const PA = [72, 170], PB = [120, 244], PC = [290, 256], PD = [360, 354], PE_ = [383, 443], PK = [158, 518], PL = [570, 528], PJ = [708, 460], PM = [774, 468], PF = [390, 94], PG = [472, 104], PI_ = [444, 112], PH = [512, 125], PQ = [122, 577], PR = [634, 254], TE = [164, 96], TD = [656, 96], TC = [514, 28], LD = [790, 262], BE = [138, 697], BD = [682, 697];
const PLACAS = [[PB, PC, PD, PE_, PK, [124, 432], [113, 340]], [PF, PI_, [398, 215], PD, PC, [345, 150]], [PA, PB, PC, [345, 150], PF, [292, 68], TE, ...arco(TE, PA)], [TE, [240, 69], [340, 82], PF, PI_, PG, TC, ...arco(TC, TE)], [PG, TC, ...arco(TC, TD), [595, 94], PH],
  [PD, [398, 215], PI_, PG, PH, [600, 206], PR, [690, 372], PJ, PL, PE_], [PH, [595, 94], TD, ...arco(TD, LD), [801, 320], PM, PJ, [690, 372], PR, [600, 206]], [PE_, PL, [512, 645], [482, 697], [176, 697], PQ, PK], [PL, PJ, PM, [742, 628], [716, 690], [482, 697], [512, 645]], [PA, PB, [113, 340], [124, 432], PK, PQ, [56, 602], ...arco([56, 602], PA)], [PQ, [56, 602], ...arco([56, 602], BE), [176, 697]], [PM, [801, 320], ...arco([801, 320], BD), [716, 690], [742, 628]]];
const placaU = { uS: { value: 0 }, uLonge: { value: LONGE }, ...Object.fromEntries(['uRacha', 'uCalor', 'uAbre', 'uEngole', 'uQ', 'uPedraTex', 'uMapa', 'uBrilho', 'uCaminho', 'uAlcance'].map(k => [k, bolaU[k]])) }, placas = new THREE.Group(); placas.position.set(0, CENTRO, .06); cena.add(placas);
new Set(PLACAS.flat()).forEach(virar);
PLACAS.forEach((l, i) => { const u = l.map(([x, y]) => new THREE.Vector2((x - 410) / 398, (410 - y) / 398)), cx = u.reduce((a, q) => a + q.x, 0) / u.length, cy = u.reduce((a, q) => a + q.y, 0) / u.length, z = Math.sqrt(Math.max(.05, 1 - cx * cx - cy * cy));
  // casca esférica: cada triângulo é dividido e encurvado; a borda ganha parede para dentro
  const sg = new THREE.ShapeGeometry(new THREE.Shape(u)), sp = sg.attributes.position, tri = [], O = [], S = [], B = [], beira = q => { let m = 9; u.forEach((a, k) => { const b = u[(k + 1) % u.length], ux = b.x - a.x, uy = b.y - a.y, t = lim(((q[0] - a.x) * ux + (q[1] - a.y) * uy) / (ux * ux + uy * uy)); m = Math.min(m, Math.hypot(q[0] - a.x - ux * t, q[1] - a.y - uy * t)); }); return m; }, sub = (a, b, d, n) => { if(!n){ tri.push(a, b, d); return; } const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bd = [(b[0] + d[0]) / 2, (b[1] + d[1]) / 2], da = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2]; sub(a, ab, da, n - 1); sub(ab, b, bd, n - 1); sub(da, bd, d, n - 1); sub(ab, bd, da, n - 1); };
  for(let k = 0; k < sg.index.count; k += 3) sub(...[0, 1, 2].map(o => [sp.getX(sg.index.getX(k + o)), sp.getY(sg.index.getX(k + o))]), 3);
  tri.forEach(q => { O.push(...q); S.push(0); B.push(beira(q)); });
  const fio = []; u.forEach((a, k) => { const b = u[(k + 1) % u.length]; for(let q = 0; q < 8; q++) fio.push([mix(a.x, b.x, q / 8), mix(a.y, b.y, q / 8)]); }); fio.forEach((a, k) => { const b = fio[(k + 1) % fio.length]; [[a, 0], [b, 0], [a, 1], [b, 0], [b, 1], [a, 1]].forEach(([q, f]) => { O.push(...q); S.push(f + 1); B.push(0); }); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(S.length * 3), 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(O, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { ...placaU, uC: { value: new THREE.Vector3(cx, cy, z) } }, vertexShader: `attribute vec2 aO; attribute float aS, aB; uniform vec3 uC; uniform float uS; varying vec2 p; varying float vS, vB; varying vec3 vN; void main(){ p = aO; vS = aS; vB = aB; float cv = smoothstep(0., .25, uS); vec3 q = vec3(aO, sqrt(1.32 - min(1.02, dot(aO, aO))) - .15); vN = normalMatrix * vec3(aO, sqrt(max(.02, 1. - dot(aO, aO)))); vec3 w = q * (1. - step(1.5, aS) * .10); w -= uC; w.z = w.z * cv - step(1.5, aS) * .02 * (1. - cv); gl_Position = projectionMatrix * modelViewMatrix * vec4(w * ${R.toFixed(2)}, 1.); }`,
    fragmentShader: `varying vec2 p; varying float vS, vB; varying vec3 vN; uniform float uS; uniform vec3 uC; uniform sampler2D uLonge; ${RUIDO} ${PEDRA}
      void main(){ float r2 = min(.9999, dot(p, p)), r = sqrt(r2), s1 = smoothstep(0., .16, uS); vec3 n = mix(vec3(p, sqrt(1. - r2)), normalize(vN), smoothstep(0., .3, uS)); float dl, larg;
        vec3 c = pedraCor(p, n); c = mix(c, vec3(.56, .39, .46), s1 * .6); c += reflexos(p) * (1. - s1); c = rachar(c, p, 1. - s1, dl, larg);
        c = mix(c, vec3(.47, .39, .46), smoothstep(.70, .98, r) * s1 * .85);
        // a luz dobra em volta da borda, de cantos arredondados: branco, amarelo-claro, pêssego, rosado; a pedra continua inteira
        float d = max(0., mix(dl, texture2D(uLonge, p * .5 + .5).r, s1) - larg * (1. - s1 * .8) - uS * 3. - s1 * (78. - uS * 78.) * smoothstep(.92, .0, length(p - vec2(-.06, .02)))), bo = smoothstep(1., .86, r) * s1, u2 = uS * uS;
        c = mix(c, mix(vec3(.80, .57, .63), vec3(.84, .68, .68), smoothstep(.2, .6, uS)), smoothstep(.70, .10, r) * .85 * s1); c = mix(c, vec3(.90, .76, .75), smoothstep(.45, .9, uS) * .6);
        c = mix(c, mix(vec3(.97, .70, .64), vec3(.94, .78, .66), smoothstep(.2, .6, uS)), exp(-d / (6. + min(46., u2 * 170.))) * .9 * bo); c = mix(c, mix(vec3(1., .87, .54), vec3(.95, .92, .72), smoothstep(.2, .6, uS)), exp(-d / (3. + min(22., u2 * 90.))) * bo); c = mix(c, vec3(1., .995, .97), smoothstep(5., 0., d) * bo);
        // espessura: a parede virada para o meio recebe a luz em cheio, a de fora fica na sombra
        float lado = smoothstep(-.35, .05, dot(normalize(p - uC.xy + 1e-4), -normalize(p + 1e-4))); vec3 pa = mix(vec3(1., .90, .76), vec3(1., .99, .95), max(smoothstep(1., 1.35, vS), smoothstep(.95, .7, r)));
        c = mix(c, pa, smoothstep(.02, .3, vS) * s1);
        gl_FragColor = vec4(lin(c), 1.); }` })); m.renderOrder = 5.5; m.frustumCulled = false; m.position.set(cx * R, cy * R, 0);
  const h = Math.hypot(cx, cy) || 1; m.userData = { c: [cx * R, cy * R], v: [cx * .66 + cx / h * .30, cy * .66 + cy / h * .30, .5 + z * 2.0], e: new THREE.Vector3(-cy, cx, (i % 3 - 1) * .5).normalize(), g: -[.16, .7, .3, .6, .55, .16, .4, .14, .3, .45, .6, .5][i], f: [1, 1.15, .95, 1.1, 1.15, 1, .95, 1.05, 1.1, .95, 1.1, 1][i], j: [.78, 1, 1, 1, 1, .82, 1, .45, .85, .9, .9, .9][i] }; placas.add(m); });
const miolo = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uS: placaU.uS }, vertexShader: `varying vec2 p; void main(){ p = position.xy / ${R.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 p; uniform float uS; ${RUIDO}
    void main(){ float r = length(p), a = atan(p.y, p.x), fim = smoothstep(.70, 1.05, uS), s1 = smoothstep(0., .22, uS);
      float on = sin(a * 3. + .9) * .5 + sin(a * 7. + 2.2) * .32 + sin(a * 13. + .4) * .18, g6 = 1.0472, pol = .866 / cos(mod(a + .30, g6) - g6 * .5);
      float nuc = (.90 + uS * .40) * mix(1., pol * 1.10, .75 * s1) + .05 * uS * on + fim * fim * 3.4, cl = .012 + uS * .035 + fim * 1.2;
      float b = smoothstep(nuc + cl, nuc - cl, r);
      float lx = abs(p.x) / (1.05 + uS * 1.3), ly = abs(p.y + .24 + .05 * sin(p.x * 5.)), lin2 = .30 * pow(max(0., 1. - lx), .8); b = max(b, smoothstep(lin2 + .03, lin2 - .03, ly) * step(lx, 1.) * smoothstep(.12, .4, uS));
      float lar = .05 + .03 / max(r, .3), fa = smoothstep(.56, .56 + lar * 3., on) * exp(-max(0., r - nuc) * (3.2 - uS * 1.6)) * s1;
      float df = max(0., r - nuc), o = exp(-df * (4.8 - uS * 2.2)) * uS * .55, am = exp(-df * 15.) * s1;
      float fx = smoothstep(.9, 1.25, abs(p.x)) * smoothstep(4., 1.5, abs(p.x)) * uS, fy = exp(-pow((p.y + .30) * 2.1, 2.));
      float ris = pow(vn(vec3(3. + sign(p.x) * 5. + uS * .8, p.y * 26., 20.)), 5.) * 2.6 + pow(vn(vec3(9. + sign(p.x) * 3. + uS * .8, p.y * 60., 4.)), 8.) * 3.;
      b *= smoothstep(mix(-.66, -6., s1), mix(-.62, -5.95, s1), p.y); vec3 c = vec3(1., .985, .94) * b + (vec3(1., .86, .42) * am * .8 + vec3(1., .55, .20) * o + mix(vec3(1., .62, .22), vec3(1., .97, .88), fa) * fa * .8 + vec3(.16, .08, .07) * fx * fy) * (1. - b); gl_FragColor = vec4(c, b); }` })); miolo.position.set(0, CENTRO, 0); miolo.renderOrder = 5; miolo.frustumCulled = false; miolo.onBeforeRender = q => q.clearDepth(); cena.add(miolo);
function soltar(dd){ const vis = dd > 0, k = Math.min(1, dd); placas.scale.setScalar(bola.scale.x); miolo.scale.setScalar(bola.scale.x); pedras.material.emissive.setRGB(1, .86, .74).multiplyScalar(.34 + .5 * Math.min(1, k * 2.2)); placas.visible = miolo.visible = vis; if(!vis) return; const d = dd; placaU.uS.value = Math.min(1, d); placas.children.forEach(m => { const { c, v, e, g, f, j } = m.userData, d = dd * (.6 + .4 * f) * 1.3, w = d * j; m.position.set(c[0] + v[0] * w, c[1] + v[1] * w, v[2] * d); m.quaternion.setFromAxisAngle(e, g * d); }); }

// ---------- feixes dourados atrás da bola ----------
const raios = new THREE.Group(); raios.position.set(0, CENTRO, -.2); cena.add(raios);
[167, 201, 111, 91, 73, 52, 6, 1.5, -3.5, -11.5, 187].forEach((g, i) => { const w = [.085, .10, .075, .10, .08, .075, .055, .085, .075, .09, .04][i], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -w * .55, 0, 0, w * .55, 0, 5.5, -w * 1.7, 0, 5.5, w * 1.7, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2)); geo.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v; uniform float uA; void main(){ float w = 1. - abs(v.y - .5) * 2., d = smoothstep(1.25, .25, v.x); vec3 c = mix(vec3(.30, .10, .03), vec3(.80, .38, .12), smoothstep(.05, .5, w)); c = mix(c, vec3(1., .72, .30), smoothstep(.42, .75, w)); c += vec3(.35, .32, .22) * smoothstep(.72, 1., w); gl_FragColor = vec4(c * smoothstep(0., .5, w) * d * smoothstep(0., .02, v.x) * uA, 1.); }` })); m.rotation.z = g * Math.PI / 180; m.renderOrder = 2; m.userData.f = i * 1.7; raios.add(m); });
// Feixes curvos em volta da esfera de energia: [ângulo onde nasce, curva, acende, apaga, largura], nos quadros do vídeo
const FEIXES = [[91, -4, 106, 112, .5], [37, 14, 110.5, 114, .5], [158, 34, 116.5, 120, .5], [8, 34, 116.5, 120, .5], [212, -16, 116.5, 120.5, .4], [92, 4, 118, 120, .3], [-14, -22, 120.5, 123.5, .5], [2, -16, 124.5, 127.5, .46], [208, 30, 124.5, 127.5, .4], [27, 26, 128.5, 132, .5], [-17, 12, 129, 132.5, .5], [152, 38, 133.5, 139.5, .62], [98, 6, 133.5, 137, .34], [33, 24, 135.5, 140, .66], [118, 6, 140.5, 143.5, .4], [36, 10, 140.5, 142, .4], [213, -14, 140.5, 144.3, .4]];
const giro = new THREE.Group(); giro.position.set(0, CENTRO, -.2); cena.add(giro);
FEIXES.forEach(([ang, cv, q0, q1, lw]) => { const n = 40, pos = [], uv = [], idx = [], a0 = ang * Math.PI / 180; let x = Math.cos(a0) * R * .96, y = Math.sin(a0) * R * .96; for(let i = 0; i <= n; i++){ const k = i / n, a = a0 + cv * Math.PI / 180 * (k * 2.2), w = lw * (.26 + .74 * Math.min(1, k * 1.9)) * 1.15; pos.push(x + Math.sin(a) * w, y - Math.cos(a) * w, 0, x - Math.sin(a) * w, y + Math.cos(a) * w, 0); uv.push(k, 0, k, 1); x += Math.cos(a) * 4.6 / n; y += Math.sin(a) * 4.6 / n; if(i < n){ const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uA: { value: 0 }, uB: { value: 0 }, uC: { value: 0 }, uD: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    // aceso: miolo branco-creme; ao apagar encolhe do nascedouro para fora e vira um véu dourado transparente
    fragmentShader: `varying vec2 v; uniform float uA, uB, uC, uD; ${RUIDO} void main(){ float w = abs(v.y - .5) * 2., n = vn(vec3(v.x * 3., v.y * 4., uB)); float m = smoothstep(1., .55, w + (n - .5) * .25), nu = smoothstep(.80, .42, w), pt = smoothstep(uC * 1.1 - .05, uC * 1.1 + .12, v.x) * smoothstep(0., .02, v.x) * smoothstep(uD, uD - .3, v.x);
      float f = m * pt, al = f * mix(.42, 1., uA); vec3 c = mix(vec3(.42, .28, .09), mix(vec3(.90, .72, .36), vec3(1.3, 1.27, 1.1), nu), uA); gl_FragColor = vec4(lin(c) * al, al) * uB; }` })); m.renderOrder = 2; m.frustumCulled = false; m.userData = { q0, q1 }; giro.add(m); });

// ---------- pedregulhos ----------
cena.add(new THREE.HemisphereLight(0xffeedd, 0x4a3040, 1.6)); const sol = new THREE.DirectionalLight(0xffe2c0, 2.2); sol.position.set(-2, 4, 4); cena.add(sol);
const NP = 60, gp = new THREE.IcosahedronGeometry(1, 0); { const a = gp.attributes.position, mm = {}; for(let i = 0; i < a.count; i++){ const k = [a.getX(i), a.getY(i), a.getZ(i)].map(x => x.toFixed(2)).join(), f = mm[k] ||= [sorte(.65, 1.2), sorte(.6, 1.1), sorte(.6, 1.1)]; a.setXYZ(i, a.getX(i) * f[0], a.getY(i) * f[1], a.getZ(i) * f[2]); } gp.computeVertexNormals(); }
const pedras = new THREE.InstancedMesh(gp, new THREE.MeshLambertMaterial({ color: 0xe8cfc4, flatShading: true, depthTest: false, transparent: true }), NP); pedras.renderOrder = 6; pedras.frustumCulled = false; cena.add(pedras);
const dadosP = Array.from({ length: NP }, (_, i) => { const a = i % 3 ? sorte(-.35, 3.5) : sorte(.2, 2.9), r = i % 4 ? sorte(.96, 1.06) : sorte(.3, .95); return { x: Math.cos(a) * r * R, y: Math.max(-CHAO, Math.sin(a) * r) * R, vx: Math.cos(a) * sorte(.5, 1.7), vy: Math.sin(a) * sorte(.5, 1.5) + sorte(.2, .9), e: sorte(.014, .042) * (i % 9 ? 1 : 1.5), g: sorte(-7, 7), d: Math.random() ** 1.5 * .7 }; }), mat4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), es = new THREE.Vector3();
function moverPedras(q){ pedras.visible = q > 161.6 && q < 182; if(!pedras.visible) return; const s = (q - 161.6) / 30, imp = Math.max(0, q - 170.4) / 30; dadosP.forEach((p, i) => { const m = (1 - Math.exp(-s * 7)) * .07 + imp * 5; mat4.compose(v3.set(p.x + p.vx * m, CENTRO + p.y + p.vy * m, .2), qt.setFromEuler(eu.set(p.g * s, p.g * .7 * s + i, i)), es.setScalar(p.e * Math.min(1, s * 25))); pedras.setMatrixAt(i, mat4); }); pedras.instanceMatrix.needsUpdate = true; }
// estilhaços que passam pela câmera quando o branco abre
const estilhas = new THREE.InstancedMesh(gp, new THREE.MeshLambertMaterial({ color: 0xb9b2b8, flatShading: true, depthTest: false, transparent: true }), 26); estilhas.renderOrder = 10; estilhas.frustumCulled = false; cena.add(estilhas);
const dadosE = Array.from({ length: 26 }, (_, i) => { const a = i / 26 * 6.283 + sorte(-.1, .1); return { x: Math.cos(a), y: Math.sin(a), r: sorte(1.0, 1.45), v: sorte(3, 6), e: sorte(.12, .36), g: sorte(-6, 6) }; });
function moverEstilhas(q){ estilhas.visible = q > 182 && q < 190; if(!estilhas.visible) return; const s = (q - 182) / 30; estilhas.material.opacity = 1 - faixa(q, 184.5, 188.5); dadosE.forEach((p, i) => { const d = p.r + p.v * s; mat4.compose(v3.set(p.x * d * 1.45, CENTRO + p.y * d * .85, .6), qt.setFromEuler(eu.set(p.g * s + i, p.g * s * .8, i)), es.set(p.e, p.e * .8, p.e * .35)); estilhas.setMatrixAt(i, mat4); }); estilhas.instanceMatrix.needsUpdate = true; }

// ---------- pontos de luz: posição calculada pelo tempo, então dá para avançar e voltar ----------
function pontos(n, gera, frag, vert, ordem){ const a = { position: [], aV: [], aR: [] }; for(let i = 0; i < n; i++){ const [x, y, z, vx, vy, vz] = gera(i); a.position.push(x, y, z); a.aV.push(vx, vy, vz); a.aR.push(Math.random(), Math.random(), Math.random()); }
  const g = new THREE.BufferGeometry(); Object.entries(a).forEach(([k, d]) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uH: { value: 450 } }, vertexShader: `attribute vec3 aV, aR; uniform float uT, uH; varying vec3 vR; varying float vB, vE; void main(){ vE = 0.; vR = aR; vB = 1.; vec3 p; float tam; ${vert} vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, tam * uH / -mv.z); }`, fragmentShader: `uniform float uA, uT; varying vec3 vR; varying float vB, vE; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; vec3 c; float a; ${frag} gl_FragColor = vec4(c * a * uA * vB, 1.); }` })); m.frustumCulled = false; m.renderOrder = ordem; cena.add(m); return m; }
const lascas = pontos(110, i => { const a = sorte(-.75, 3.9), r = R * (i % 5 ? sorte(.985, 1.075) : sorte(.3, .95)); return [Math.cos(a) * r, CENTRO + Math.max(-CHAO * R, Math.sin(a) * r), .3, Math.cos(a) * sorte(.1, .9), Math.sin(a) * sorte(.1, .8) + .1, 0]; }, `float g = vR.x * 6.28 + uT * 5.; float am = step(.42, vR.y); q = mat2(cos(g), sin(g), -sin(g), cos(g)) * q; r = length(q * vec2(1., mix(1., mix(3., 1.3, smoothstep(0., .15, uT)), am))) * 2.; c = mix(vec3(1., .95, .88), mix(vec3(.98, .93, .22), vec3(1., 1., .62), smoothstep(.4, .1, r)), am); a = smoothstep(.62, .40, r) + pow(max(0., 1. - r), 2.) * .35;`, `p = position + aV * (1. - exp(-uT * 7.)) * .10 + aV * max(0., uT - .30) * 9.; tam = .036 + aR.z * .055;`, 7);
// bolinhas brancas soltas no ar enquanto a energia gira
const flocos = pontos(22, () => [sorte(-3.2, 3.2), sorte(-1.6, 1.5), sorte(-.4, 1.1), sorte(-.15, .15), sorte(-.1, .2), 0], `c = vec3(1.); a = smoothstep(.36, .24, r) + pow(max(0., 1. - r), 2.) * .30;`, `float ci = uT * (.7 + aR.x * .5) + aR.y; float f = fract(ci); p = position + aV * f + vec3(fract(floor(ci) * .37 + aR.x) - .5, 0., 0.); tam = .07 + aR.z * aR.z * .16; vB = smoothstep(0., .15, f) * smoothstep(1., .75, f);`, 7);
const neve = pontos(230, () => [sorte(-3.4, 3.4), sorte(-2.4, 2.6), sorte(-1.6, 1.9), 0, 0, 0], `q.y *= 1. + vR.z * .5; r = length(q) * 2.; c = mix(vec3(1.), vec3(.86, 1., .90), vR.x); a = smoothstep(1., .62, r) * (.35 + .65 * vR.y);`, `p = position; vec2 d = normalize(position.xy - vec2(0., -.3) + .001); p.xy += d * (1. - exp(-uT * 1.5)) * (.6 + aR.x * 1.3) + vec2(sin(uT * 1.3 + aR.y * 9.) * .08, uT * (.03 + .10 * aR.z)); tam = .022 + pow(aR.y, 3.) * .075; vB = smoothstep(0., .15, uT);`, 6);
const glitter = pontos(120, () => [sorte(-3.2, 3.2), sorte(-2.2, 2), sorte(-1.5, 1.8), sorte(-.12, .12), sorte(.03, .2), 0], `c = vR.x < .25 ? vec3(.55, 1., .45) : vR.x < .5 ? vec3(1., .45, .95) : vec3(1., 1., .92); a = smoothstep(1., .1, r) * (.5 + .5 * sin(uT * 7. + vR.y * 30.));`, `p = position + aV * uT; tam = .026 + aR.z * aR.z * .06;`, 6);
const poeira = pontos(36, () => { const a = sorte(0, 6.28), r = sorte(.02, .3); return [SIMB.x + Math.cos(a) * r, SIMB.y + Math.sin(a) * r * 1.4, 0, Math.cos(a) * sorte(.2, 1.5), Math.sin(a) * sorte(.2, 1.2) - .1, 0]; }, `c = mix(vec3(.42, .62, 1.), vec3(.95, .85, 1.), vR.x); a = smoothstep(1., .2, r);`, `p = position + aV * (1. - exp(-uT * 2.2)) + vec3(0., -.25, 0.) * uT * uT; tam = .03 + aR.z * .06; vB = smoothstep(1.1, .3, uT) * (.6 + .4 * sin(uT * 22. + aR.y * 40.));`, 7);

const vaga = [[640, 285, 1.1], [544, 341, .72], [209, 241, .66], [179, 296, .4], [576, 798, .8], [337, 838, .6], [120, 640, .34]];           // brilhos em volta do símbolo, também medidos no quadro
const brilhos = pontos(vaga.length, i => [(vaga[i][0] - 352) * 1.45 / 836, (484 - vaga[i][1]) * 1.45 / 836, 0, vaga[i][2], 0, 0], `c = vec3(1., .86, 1.); a = smoothstep(.62, .4, r) + smoothstep(1., 0., r) * .45;`, `p = position + vec3(0., sin(uT * 2.5 + aR.x * 6.) * .012, 0.); tam = .115 * aV.x; vB = .85 + .15 * sin(uT * 13. + aR.y * 9.);`, 9);
// lascas pontudas que voam quando ele se desfaz
const cacos = pontos(15, () => { const e = Math.random() < .3; return [SIMB.x + (e ? sorte(.02, .16) : sorte(-.12, .2)), SIMB.y + (e ? sorte(-.2, .1) : sorte(-.05, .28)), .1, sorte(-.25, .75), sorte(-.6, .3), e ? 1 : 0]; }, `float g = vR.x * 6.28 + uT * (vR.y - .5) * 9.; q = mat2(cos(g), sin(g), -sin(g), cos(g)) * q; float l = .16 + vR.z * .14; a = step(abs(q.x) / l + abs(q.y + q.x * .4) / .48, 1.); c = vE > .5 ? vec3(1., .86, .38) : mix(vec3(.20, .55, 1.), vec3(.55, .98, 1.), vR.y);`, `vE = aV.z; p = position + vec3(aV.xy, 0.) * (1. - exp(-uT * 2.6)); tam = .06 + aR.z * aR.z * .13; vB = smoothstep(aR.x * .15, aR.x * .15 + .05, uT) * smoothstep(.65 + aR.y * .15, .35, uT);`, 9);

const fagulhas = pontos(46, i => { const l = LIN[(i * 7) % 15][0], k = 1 + Math.floor(Math.random() * (l.length - 1)), m = Math.random(); return [(mix(l[k - 1][0], l[k][0], m) - 410) / 398 * R, CENTRO - (mix(l[k - 1][1], l[k][1], m) - 410) / 398 * R, .12, sorte(-.1, .1), sorte(-.02, .16), 0]; },
  `c = mix(vec3(1., .72, .38), vec3(1., .97, .88), smoothstep(.5, .1, r)); a = smoothstep(1., 0., r) * .55 + smoothstep(.42, .22, r);`, `float s = (uT - aR.x * .55) / (.16 + aR.y * .16); vB = s > 0. && s < 1. ? sin(s * 3.1416) : 0.; p = position + aV * uT; tam = (.05 + aR.z * aR.z * .15) * (.5 + .5 * vB);`, 6);

// ---------- símbolo da Mega ----------
// Contorno, vãos e cores traçados sobre quadros do Champions (coordenadas em pixels do quadro ampliado, 792×936).
// É uma folha curvada em 3D: o laço fica de frente e a lâmina de perfil; ao girar, o laço estreita e a lâmina se abre.
const FORA = [[385, 63], [400, 72], [397, 106], [380, 166], [366, 226], [361, 271], [371, 311], [401, 351], [452, 388], [511, 428], [564, 478], [599, 532], [621, 586], [631, 636], [621, 688], [594, 728], [549, 776], [489, 816], [447, 850], [419, 878], [379, 904], [347, 911], [313, 902], [296, 871], [295, 831], [279, 784], [259, 736], [234, 701], [189, 656], [139, 611], [99, 566], [87, 524], [104, 474], [139, 421], [179, 366], [214, 306], [244, 248], [281, 198], [321, 134], [359, 81]];
const VAOS = [[[253, 378], [289, 373], [349, 393], [407, 434], [460, 474], [409, 478], [329, 463], [228, 431]], [[187, 504], [249, 516], [379, 537], [516, 537], [527, 586], [536, 642], [409, 633], [319, 617], [243, 596], [173, 534]], [[344, 696], [409, 696], [495, 701], [474, 730], [424, 770], [381, 788], [364, 746]]];
const TINTAS = [[377, 106, '#c4f6c8'], [339, 186, '#b4f8d4'], [327, 266, '#7ff5ea'], [349, 321, '#7ef6ee'], [384, 371, '#a4f2f4'], [274, 266, '#e4f8c0'], [264, 331, '#f8fbcc'], [219, 366, '#fcfa86'], [169, 436, '#fbf86a'], [139, 506, '#f8f45c'], [117, 551, '#e6fa8c'], [167, 581, '#74fdf0'], [217, 636, '#6cfff6'], [269, 678, '#84fdf6'], [317, 661, '#b4e4ff'], [289, 728, '#e4b0ff'], [311, 778, '#f29cff'], [329, 838, '#ff8cf0'], [364, 878, '#ff7cdc'], [409, 838, '#ff6cc4'], [461, 778, '#ff70a8'], [511, 744, '#ff7c80'], [559, 696, '#ff8e6c'], [587, 626, '#ff965a'], [574, 556, '#ff8664'], [539, 504, '#ff6e94'], [489, 451, '#ff78d2'], [439, 408, '#f4a0ff'], [269, 488, '#7efdf0'], [329, 502, '#8cfaf4'], [429, 508, '#ff8ce8'], [489, 508, '#ff7ed0'], [389, 666, '#ff94e4'], [469, 668, '#ff86bc'], [294, 354, '#fffff0']];
const simTex = pintar(792, 936, (g, W, H) => {
  const cam2 = (p, liso) => { const n = p.length; g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); p.forEach((a, i) => { const b = p[(i + 1) % n]; if(liso) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.arcTo(a[0], a[1], b[0], b[1], 5); }); g.closePath(); };
  // cores: média pelos pontos medidos mais próximos
  const w = 132, h = 156, m = Object.assign(document.createElement('canvas'), { width: w, height: h }), mg = m.getContext('2d'), im = mg.createImageData(w, h), cs = TINTAS.map(([x, y, c]) => { const k = parseInt(c.slice(1), 16); return [x, y, k >> 16, k >> 8 & 255, k & 255]; });
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ let r = 0, v = 0, b = 0, t = 0; for(const c of cs){ const d = (c[0] - x * 6) ** 2 + (c[1] - y * 6) ** 2 + 900, q = 1 / (d * d); r += c[2] * q; v += c[3] * q; b += c[4] * q; t += q; } im.data.set([r / t, v / t, b / t, 255], (y * w + x) * 4); }
  mg.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(m, 0, 0, W, H);
}); simTex.anisotropy = 8;
// distância de cada ponto até a borda do desenho: dela saem o volume arredondado, o contorno e a luz
const SW = 396, SH = 468, borda = (() => {
  const c = Object.assign(document.createElement('canvas'), { width: SW, height: SH }), g = c.getContext('2d', { willReadFrequently: true }); g.scale(.5, .5);
  const via = (p, liso) => { const n = p.length; g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); p.forEach((a, i) => { const b = p[(i + 1) % n]; if(liso) g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); else g.arcTo(a[0], a[1], b[0], b[1], 9); }); g.closePath(); };
  g.beginPath(); via(FORA, true); VAOS.forEach(v => via(v)); g.fill('evenodd'); const px = g.getImageData(0, 0, SW, SH).data;
  const edt = alvo => { const D = new Float32Array(SW * SH); for(let i = 0; i < D.length; i++) D[i] = (px[i * 4 + 3] > 127) === alvo ? 1e9 : 0;
    const linha = (n, ini, passo) => { const f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1); for(let q = 0; q < n; q++) f[q] = D[ini + q * passo]; let k = 0; z[0] = -1e20; z[1] = 1e20;
      for(let q = 1; q < n; q++){ let x; do { const u = v[k]; x = ((f[q] + q * q) - (f[u] + u * u)) / (2 * q - 2 * u); } while(x <= z[k] && --k > -1); k++; v[k] = q; z[k] = x; z[k + 1] = 1e20; }
      k = 0; for(let q = 0; q < n; q++){ while(z[k + 1] < q) k++; D[ini + q * passo] = (q - v[k]) ** 2 + f[v[k]]; } };
    for(let x = 0; x < SW; x++) linha(SH, x, SW); for(let y = 0; y < SH; y++) linha(SW, y * SW, 1); return D; };
  const a = edt(true), b = edt(false); let d = Float32Array.from(a, (v, i) => (Math.sqrt(v) - Math.sqrt(b[i])) * 2);
  for(let k = 0; k < 2; k++) d = d.map((v, i) => { const x = i % SW, y = i / SW | 0; return x && y && x < SW - 1 && y < SH - 1 ? (v * 4 + (d[i - 1] + d[i + 1] + d[i - SW] + d[i + SW]) * 2 + d[i - SW - 1] + d[i - SW + 1] + d[i + SW - 1] + d[i + SW + 1]) / 16 : v; });
  return d; })();
const bordaTex = (() => { const h = new Uint16Array(SW * SH); for(let y = 0; y < SH; y++) for(let x = 0; x < SW; x++) h[(SH - 1 - y) * SW + x] = THREE.DataUtils.toHalfFloat(borda[y * SW + x]); const t = new THREE.DataTexture(h, SW, SH, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const simU = { uMapa: { value: simTex }, uBorda: { value: bordaTex }, uDes: { value: 0 }, uAzul: { value: 0 }, uLuz: { value: 0 }, uCedo: { value: 0 }, uOp: { value: 1 } };
const simEsc = 1.45 / 836, dna = (() => { const nx = 198, ny = 234, pos = [], uv = [], idx = [], aN = [], aT = [], lado = [];
  // fita curvada em hélice: o laço é uma calha funda e a lâmina sai de perfil
  const Z = (x, y) => { const b = 1 - suave(faixa(y, 235, 420)), xc = y < 205 ? mix(389, 346, faixa(y, 66, 205)) : mix(346, 318, faixa(y, 205, 300)), d = x - xc, lamina = -66 * Math.tanh(d * 2.2 / 66) * mix(.10, 1, faixa(y, 66, 300) ** .8), laco = -105 + 145 * ((x - 360) / 271) ** 2 + (y - 640) * .12; return mix(laco, lamina, b); };
  const dist = (x, y) => borda[Math.min(SH - 1, y >> 1) * SW + Math.min(SW - 1, x >> 1)], CANTO = 36, GROSSO = 33;
  for(const l of [1, -1]){ const base = pos.length / 3; for(let j = 0; j <= ny; j++) for(let i = 0; i <= nx; i++){ const x = i * 4, y = j * 4, zx = (Z(x + 3, y) - Z(x - 3, y)) / 6, zy = (Z(x, y + 3) - Z(x, y - 3)) / 6; let n = [-zx, zy, 1]; const h = Math.hypot(...n); n = n.map(v => v / h); const q = 1 - lim(dist(x, y) / CANTO), e = l * GROSSO * Math.sqrt(1 - q * q);
      pos.push((x - 352 + n[0] * e) * simEsc, (484 - y + n[1] * e) * simEsc, (Z(x, y) + n[2] * e) * simEsc); uv.push(x / 792, 1 - y / 936); aN.push(...n); const ht = Math.hypot(1, zx); aT.push(1 / ht, 0, zx / ht); lado.push(l);
      if(i < nx && j < ny && Math.max(dist(x, y), dist(x + 4, y), dist(x, y + 4), dist(x + 4, y + 4)) > -4){ const a = base + j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } } }
  const g = new THREE.BufferGeometry(); [['position', pos, 3], ['uv', uv, 2], ['aN', aN, 3], ['aT', aT, 3], ['aL', lado, 1]].forEach(([k, d, n]) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, n))); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: simU,
    vertexShader: `attribute vec3 aN, aT; attribute float aL; varying vec2 v; varying vec3 vN, vT, vB, vP; varying float vL; uniform float uDes; void main(){ v = uv; vL = aL; vN = normalMatrix * aN; vT = normalMatrix * aT; vB = normalMatrix * cross(aN, aT); vec3 p = position; float solto = smoothstep(.72, .40, uv.y) * uDes; p.xy += vec2((uv.x - .42) * .55, -.10) * solto; vec4 mv = modelViewMatrix * vec4(p, 1.); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 v; varying vec3 vN, vT, vB, vP; varying float vL; uniform sampler2D uMapa, uBorda; uniform float uDes, uAzul, uLuz, uCedo, uOp; ${RUIDO}
      float sd(vec2 u){ return texture2D(uBorda, u).r; }
      void main(){ float d = sd(v), ka = smoothstep(-2., mix(-1.2, 2.2, smoothstep(.35, .8, abs(dot(normalize(vN), normalize(vP))))), d); if(ka < .06) discard;
        float barra = smoothstep(.20, .25, v.x) * smoothstep(.60, .55, v.x) * smoothstep(.60, .57, v.y) * smoothstep(.15, .2, v.y);
        // estilhaça: primeiro as barras e o laço, por último a lâmina
        float resiste = smoothstep(.45, .74, v.y) * .62 + .30 * smoothstep(.10, .02, length(v - vec2(.17, .38))) + .16 * smoothstep(.55, .66, v.x) - barra * .30;
        float limite = uDes * 1.42 - .22, vivo = vn(vec3(v * vec2(9., 11.), 3.)) * .36 + vn(vec3(v * 26., 8.)) * .12 + resiste - limite + .12;
        float a = ka * (uDes > 0. ? smoothstep(0., .035, vivo) : 1.); if(a < .06) discard;
        // superfície arredondada
        vec2 e = vec2(4. / 792., 4. / 936.), gr = vec2(sd(v + vec2(e.x, 0.)) - sd(v - vec2(e.x, 0.)), sd(v + vec2(0., e.y)) - sd(v - vec2(0., e.y))) / 8.; float m = 1. - clamp(d / 36., 0., 1.);
        vec3 N = normalize(vN), F = normalize(N * vL * sqrt(max(0., 1. - m * m)) - (normalize(vT) * gr.x + normalize(vB) * gr.y) * m + N * vL * .001), V = normalize(-vP), L = normalize(vec3(-.45, .62, .66));
        float nv = max(0., dot(F, V)), face = abs(dot(N, V)), dif = max(0., dot(F, L)), esp = pow(max(0., dot(F, normalize(L + V))), 42.), contra = pow(max(0., dot(F, normalize(vec3(.75, -.35, .35)))), 3.);
        vec3 k = texture2D(uMapa, v).rgb; k = mix(k, mix(vec3(1., .90, .22), vec3(.35, .95, 1.), smoothstep(.40, .60, v.x + (v.y - .5) * -.35)), uCedo); vec3 c = k * mix(vec3(.62, .46, .84), vec3(1.10), smoothstep(-.02, .56, dif)); c += k * contra * .22 + vec3(1.) * esp * .55;
        float frente = smoothstep(12.5, 8.5, d), perfil = smoothstep(.42, .22, nv); c = mix(c, vec3(1., .985, 1.), mix(perfil, frente, smoothstep(.45, .75, face)) * .96);
        c = mix(c, vec3(1.), uDes > 0. ? smoothstep(.10, .0, vivo) * .85 : 0.);
        float claro = dot(c, vec3(.33)); c = mix(c, mix(vec3(.02, .22, .88), vec3(.10, .80, .90), smoothstep(.62, .85, v.y)) * (.55 + claro * .6), uAzul * smoothstep(.62, .40, v.x));
        c = mix(c, vec3(1.), max(uLuz, smoothstep(0., .22, uDes) * exp(-dot((v - vec2(.13, .44)) * vec2(1., 1.18), (v - vec2(.13, .44)) * vec2(1., 1.18)) * 70.)));
        gl_FragColor = vec4(c * .97 * a, a) * uOp; }` })); m.renderOrder = 8; m.frustumCulled = false; m.onBeforeRender = r => r.clearDepth(); return m; })();
const ecoU = { ...simU, uDes: { value: 0 }, uAzul: { value: 0 }, uLuz: { value: .25 }, uCedo: { value: 1 }, uOp: { value: 0 } }, eco = new THREE.Mesh(dna.geometry, dna.material.clone()); eco.material.uniforms = ecoU; eco.renderOrder = 7.5; eco.frustumCulled = false; eco.onBeforeRender = r => r.clearDepth();
const simb = new THREE.Group(); simb.position.copy(SIMB); simb.add(dna, eco); dna.add(brilhos); cena.add(simb);
const estouro = estrela.clone(); estouro.material = estrela.material.clone(); estouro.renderOrder = 9; estouro.position.set(0, 0, .3); simb.add(estouro);
const redemoinho = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uG: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uA, uG; ${RUIDO} void main(){ float r = length(v), a = atan(v.y, v.x); float s = pow(max(0., sin(a * 2. + r * 7. - uG)), 5.) * smoothstep(1., .1, r) * smoothstep(0., .12, r); gl_FragColor = vec4(vec3(.93, 1., .96) * (s * .75 + exp(-r * r * 30.) * .8) * uA, 1.); }` })); redemoinho.renderOrder = 8; simb.add(redemoinho);

// ---------- quadro no instante t (t < 0: parado) ----------
const PARADO = [5.6, -.12, 0], clarao = palco.querySelector('.flash'), pontosQ = (q, l) => curva1(q, l.map(k => k[0]), l.map(k => k[1]));
function desenhar(real, megaParada, agora){
  const on = real >= 0, t = on ? tempo(real) : real, q = on ? t * 30 + 82 : -1, mega = on ? t >= T.branco : megaParada, U = fundoU;
  // câmera: [distância, altura do centro da tela, desvio lateral]
  let c = PARADO; if(on) c = q < 176 ? curva(q, [[87, [5.35, -.24, 0]], [97, [5.15, -.29, 0]], [107, [5.1, -.30, 0]], [161, [5.1, -.30, 0]], [170, [4.4, -.29, 0]], [176, [4.0, -.30, 0]]])
    : q < 268 ? curva(q, [[176, [3.7, -.40, 0]], [189, [3.95, -.34, 0]], [202, [4.4, -.12, 0]], [207, [6.6, .50, 0]], [223, [6.9, .58, 0]], [250, [7.4, .70, 0]], [268, [7.9, .80, 0]]]) : curva(q, [[268, [4.0, -.33, .1]], [284, [4.35, -.30, .05]], [298, PARADO]]);
  const ap = Math.max(1, 1.5 / cam.aspect), trem = on && !calmo && q > 161.7 && q < 176 ? .012 * (1 - faixa(q, 162, 165)) + .010 * faixa(q, 166, 170) + .03 * faixa(q, 170, 171) : 0;
  cam.position.set(c[2] + Math.sin(real * 121) * trem, c[1] + (on && q >= 268 ? -.18 * (1 - faixa(q, 284, 298)) : .08) + Math.cos(real * 97) * trem, c[0] * ap); cam.lookAt(0, c[1], 0); cam.updateMatrixWorld();
  // luz da arena
  const ta = on ? t : agora, corte = on && q >= 268, ch = (a, b) => faixa(q, a, b);
  U.uTempo.value = ta; U.uAsp.value = cam.aspect; U.uAur.value = on && q >= 176 && !corte ? 1 : 0; U.uFinal.value = corte ? 1 - suave(ch(282, 297)) : 0;
  U.uEsc.value = on && q < 176 ? pontosQ(q, [[87, 1], [98, .96], [107, .80], [113, .62], [119, .47], [128, .32], [137, .27], [146, .19], [158, .15], [162, .16], [170, .28], [176, .30]]) : 1; U.uNoite.value = on && q < 176 ? 1 - .97 * suave(ch(100, 128)) : 1; U.uRoxoAr.value = on && q < 176 ? pontosQ(q, [[98, 0], [116, 1], [128, 1], [140, .35], [150, .2], [161, .2]]) : 0; U.uMorno.value = on && q < 176 ? suave(ch(161, 163)) * .35 + .5 * ch(163, 170) + .5 * ch(170, 173) : 0;
  U.uCentro.value = on && q >= 176 ? pontosQ(q, [[185, 1], [187, .85], [189, .5], [192, .26], [196, .10], [200, 0]]) : 0; U.uFeixe.value = on ? pulso(q, 184, 188, 191, 201) : 0; U.uNuvem.value = suave(ch(199, 207)) * (1 - .75 * suave(ch(244, 262))); U.uVerde.value = corte ? 1 - ch(268, 276) : suave(ch(242, 264)); U.uBurst.value = on ? pontosQ(q, [[207.5, 0], [209, .10], [213, .62], [215, 1], [217, 1], [220, .66], [224, .40], [230, .12], [238, 0]]) : 0; U.uClara.value = on ? pulso(q, 212, 218, 224, 250) : 0; U.uBaixa.value = 0;
  v3.set(0, PES, 0).project(cam); U.uPe.value = (v3.y + 1) / 2; U.uZoom.value = 5.6 * ap / cam.position.z * (1 / ap); v3.set(0, CENTRO, 0).project(cam); U.uMeio.value = (v3.y + 1) / 2; v3.set(0, CENTRO + R, 0).project(cam); U.uRaioB.value = (v3.y + 1) / 2 - U.uMeio.value;
  v3.copy(SIMB).project(cam); U.uSim.value.set((v3.x + 1) / 2, (v3.y + 1) / 2); U.uRoxo.value = on ? pontosQ(q, [[222, 0], [232, .7], [240, 1], [256, 1], [267, .55]]) : 0; U.uRosa.value = 1 - .5 * ch(240, 247) - .5 * suave(ch(248, 256)); U.uLinhas.value = on ? pontosQ(q, [[211, 0], [215, 1], [246, 1], [257, 0]]) : 0;
  // esfera: some da frente das placas quando a pedra se solta
  const k = on ? faixa(q, 170.4, 176.2) : 0; bola.visible = on && q > 91 && q <= 170.4; soltar(on && q < 183 ? pontosQ(q, [[170.4, 0], [171, .34], [172, .44], [173, .53], [174, .63], [175, .75], [176, .92]]) : 0); bolaU.uQ.value = q; bolaU.uTempo.value = t; bolaU.uA.value = 1;
  bolaU.uRacha.value = on && q > 161.6 ? 1.04 : 0; bolaU.uCalor.value = Math.pow(ch(162, 170.2), 1.2); bolaU.uAbre.value = 1; bolaU.uEngole.value = ch(170.2, 171);
  // Pokémon: some assim que a bola fecha; volta branco e ganha cor aos poucos
  const luz = on ? (q < 176 ? suave(ch(92, 104)) : q < 190 ? 1 : pontosQ(q, [[190, 1], [195, .62], [200, .34], [207, .20], [222, .15], [250, .10], [267.9, .06], [268.1, 0]])) : 0;
  poke.visible = !on || q < 111 || q >= 176; corpo.renderOrder = on && q < 176 ? 5.6 : 4; corpo.material.uniforms.uOp.value = on && q < 176 ? 1 - ch(107, 111) : 1; pintarPoke(mega ? 1 : 0, luz); refl.visible = !on || q < 96 || q > 207;
  const resp = calmo ? 0 : Math.sin(agora * 2.1) * .009, sal = on && q >= 176 ? 1 + .07 * (1 - suave(ch(188, 200))) : 1; poke.scale.set(sal * (1 - resp * .5), sal * (1 + resp), 1);
  // flutua até o centro da esfera enquanto ela se forma; a Mega nasce ali e pousa
  const alto = !on ? 0 : q < 176 ? suave(ch(87, 100)) : 1 - suave(ch(190, 206)), [mx, my] = meio[mega ? 1 : 0], sobe = (CENTRO - PES - my * poke.scale.y) * alto;
  poke.position.set(-mx * poke.scale.x * alto, PES + sobe, 0); refl.position.y = -13 * PX - 2 * sobe / poke.scale.y; estrela.position.y = mix(-.62, CENTRO, suave(ch(87, 100)));
  // estrela da pedra
  const es1 = on ? pulso(q, 87, 91, 100, 107) : 0; estrela.visible = es1 > 0; estrela.material.uniforms.uA.value = es1; estrela.material.uniforms.uG.value = .35 + t * .9; estrela.scale.setScalar(.45 + .9 * es1 + ch(96, 106) * .7);
  // feixes: os curvos da energia e os retos das rachaduras
  giro.visible = on && q > 105 && q < 152; giro.children.forEach(m => { const { q0, q1 } = m.userData, u = m.material.uniforms; m.visible = q > q0 - .6 && q < q1 + 5; u.uA.value = 1 - faixa(q, q1, q1 + 1.2); u.uD.value = faixa(q, q0 - .6, q0 + 2.2) * 1.3; u.uB.value = suave(faixa(q, q0 - .6, q0 + 1.4)) * (1 - faixa(q, q1 + 1.5, q1 + 5)); u.uC.value = faixa(q, q1 - 1, q1 + 6) * .45; });
  const f2 = on && q > 161.2 && q < 177 ? faixa(q, 161.2, 162.4) : 0; raios.visible = f2 > 0; raios.children.forEach((m, i) => { m.material.uniforms.uA.value = f2 * (.92 + .10 * Math.sin(real * 30 + m.userData.f)); m.scale.x = mix(.55, 1, faixa(q, 161.2, 165)); });
  moverPedras(q);
  const pt = (m, q0, op) => { m.visible = on && op > 0; m.material.uniforms.uT.value = (q - q0) / 30; m.material.uniforms.uA.value = op; m.material.uniforms.uH.value = palco.clientHeight * renderer.getPixelRatio() * 1.45; };
  pt(flocos, 84, on ? pulso(q, 86, 90, 153, 158) : 0); pt(lascas, 161.5, on ? pulso(q, 161.5, 162.3, 174, 177) : 0); pt(neve, 183, on ? pulso(q, 184, 189, 262, 268) : 0); pt(glitter, 268, corte ? 1 - ch(286, 298) : 0); pt(poeira, 250, on ? pulso(q, 250, 252, 264, 268) : 0);
  pt(brilhos, 226, on ? pulso(q, 228, 232, 249, 253) : 0); pt(cacos, 249, on ? pulso(q, 249, 251, 264, 268) : 0); pt(fagulhas, 162, on && q > 162 && q < 171 ? 1 : 0); moverEstilhas(q);
  // clarão
  clarao.style.opacity = (calmo ? .5 : 1) * (!on || q < 173 || q > 190 ? 0 : q < 176.2 ? ch(173.6, 176.1) ** 1.5 : q < 182 ? 1 : (1 - ch(182, 187)) ** 1.5);
  // símbolo
  simb.visible = on && q >= 208 && q < 267; const nasce = suave(ch(211.5, 213)), des = ch(249, 266); dna.visible = nasce > 0; dna.rotation.y = 2.6 * (1 - ch(212, 236)) ** 1.6 + .16 - .84 * ch(224, 248) - 1.0 * ch(248, 264);
  dna.scale.setScalar(Math.max(.001, pontosQ(q, [[211, .66], [216, .80], [224, .80], [234, .72], [250, .62], [265, .46]]) * nasce)); simU.uDes.value = des; simU.uAzul.value = ch(251, 257); simU.uLuz.value = Math.max(0, pontosQ(q, [[211, .1], [213, .25], [215, 1], [217, .95], [224, .1], [228, 0]])); simU.uCedo.value = 1 - suave(ch(228, 246));
  // eco: uma cópia grande e clara que encolhe até o símbolo
  const ec = on ? pulso(q, 219, 223, 226, 236) : 0; eco.visible = ec > 0; ecoU.uOp.value = ec * .55; eco.rotation.y = dna.rotation.y; eco.scale.setScalar(pontosQ(q, [[219, 1.7], [224, 2.2], [230, 2.05], [236, 1.8]])); eco.position.set(0, .25, -.3);
  const eo = on ? pulso(q, 208, 210, 212, 216) : 0; estouro.material.uniforms.uA.value = eo * .8; estouro.material.uniforms.uG.value = t * 1.2; estouro.scale.setScalar(.6 + 1.6 * ch(208, 214)); redemoinho.visible = false;
  halo.strength = on && q < 176 ? (q > 170 ? .10 : .07) : on && q < 268 ? .16 : .30; comp.render();
}
cena.traverse(o => { if(o.material?.fragmentShader?.includes('uRu')) o.material.uniforms.uRu = ruido; });
let nitidez = renderer.getPixelRatio();
return { aliviar(){ if(nitidez <= 1.25) return false; nitidez = Math.max(1.25, nitidez * .8); renderer.setPixelRatio(nitidez); medir(); return true; }, T: { ...T, fim: FIM }, real: q => ((q - 82) / 30 - INI) / RITMO, desenhar, trocar(m){ mon = m; meio = m.forms.slice(0, 2).map(f => centro(f.im)); tr = Transicao2D.criar(m.forms[0].im, m.forms[1].im, '#fffaf0', '#ffffff'); prepararPoke(); } };
};
