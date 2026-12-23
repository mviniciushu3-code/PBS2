// Mega Evolução no estilo do Pokémon Champions, com sprites 2D.
// Script comum: a página chama CenaMega(THREE, addons, palco, opções) depois de carregar o Three.js.
window.CenaMega = (THREE, { EffectComposer, RenderPass, UnrealBloomPass, OutputPass }, palco, calmo) => {
// ---------- linha do tempo (segundos) ----------
const T = { fita: .42, bola: .5, fechada: .92, azul: 1.08, ciano: 1.42, agua: 1.79, desbota: 1.98, pedra: 2.17, racha: 2.64, clarao: 2.958, branco: 3.125, branco2: 3.21, revela: 3.42, aurora: 3.67, simbolo: 4.25, pico: 4.46, roxo: 5.3, desfaz: 5.48, corte: 6.167, volta: 7.3, fim: 8.1 };
const PES = -1.5, R = 1.55, CHAO = .41, CENTRO = PES + CHAO * R, SIMB = new THREE.Vector3(0, 2.05, 0);
const lim = x => Math.max(0, Math.min(1, x)), faixa = (t, a, b) => lim((t - a) / (b - a)), suave = x => x * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k, sorte = (a, b) => a + Math.random() * (b - a);
const pulso = (t, a, b, c, d) => Math.min(faixa(t, a, b), 1 - faixa(t, c, d));
const chaves = (t, l) => { let i = 0; while(i < l.length - 2 && t >= l[i + 1][0]) i++; const [a, x] = l[i], [b, y] = l[i + 1], k = suave(faixa(t, a, b)); return Array.isArray(x) ? x.map((v, j) => mix(v, y[j], k)) : mix(x, y, k); };
const cor = h => new THREE.Color(h), sr = c => c.clone().convertLinearToSRGB();
function pintar(w, h, f, srgb = true){ const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); palco.prepend(renderer.domElement);
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 16 / 9, .1, 100); cena.add(cam);
const comp = new EffectComposer(renderer); comp.addPass(new RenderPass(cena, cam)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(800, 450), .34, .5, .88)); comp.addPass(new OutputPass());
const medir = () => { const w = palco.clientWidth, h = palco.clientHeight; if(!w) return; renderer.setSize(w, h, false); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); };
new ResizeObserver(medir).observe(palco); medir();
const RUIDO = `
  float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
  float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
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
const fundoU = { uArena: { value: arena }, uTempo: { value: 0 }, uAsp: { value: 1.78 }, uPe: { value: .15 }, uZoom: { value: 1 }, uEsc: { value: 0 }, uAur: { value: 0 }, uFinal: { value: 0 }, uRoxo: { value: 0 }, uRosa: { value: 0 }, uLinhas: { value: 0 }, uSim: { value: new THREE.Vector2(.5, .8) }, uBola: { value: new THREE.Color(0) }, uTinta: { value: new THREE.Color(0) } };
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: fundoU, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .999, 1.); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D uArena; uniform float uTempo, uAsp, uPe, uZoom, uEsc, uAur, uFinal, uRoxo, uRosa, uLinhas; uniform vec2 uSim; uniform vec3 uBola, uTinta; ${RUIDO}
    void main(){
      vec2 s = vec2((vUv.x - .5) * uAsp, vUv.y - uPe);                       // y = 0 na linha dos pés
      vec2 q = vec2(s.x / uZoom / 1.7778 + .5, .235 + s.y / uZoom);
      vec3 ar = texture2D(uArena, q).rgb; float chao = smoothstep(.305, .28, q.y);
      vec3 c = ar * .92;
      // durante a esfera: quase preto, chão roxo-azulado e o reflexo da bola
      vec3 esc = ar * vec3(.07, .045, .06) + uTinta * mix(.35, 1., chao);
      float cau = crista(fbm(vec3(s.x * 1.6, s.y * 9., uTempo * .7)), 7.);
      esc += uBola * chao * (exp(-s.x * s.x * 2.6) * .16 + cau * .5 * exp(-s.x * s.x * 1.4));
      c = mix(c, esc, uEsc);
      // revelação: arena atrás de uma névoa verde-acinzentada, véus de luz e manchas magenta
      vec2 p = (vUv - vec2(.5, .52)) * vec2(uAsp, 1.); float r = length(p);
      float cz = dot(ar, vec3(.33)); vec3 au = mix(vec3(cz), ar, .8) * .30 + vec3(.215, .262, .222);
      vec2 w = p * mat2(.97, .24, -.24, .97); w += .12 * vec2(fbm(vec3(p * 1.4, uTempo * .22)), fbm(vec3(p * 1.4 + 9., uTempo * .22)));
      float v1 = crista(fbm(vec3(w.x * .75, w.y * 2.2, uTempo * .30)), 3.), v2 = crista(fbm(vec3(w.x * .6 + 4., w.y * 4.4 - 2., uTempo * .36)), 9.), v3 = fbm(vec3(w * 1.25 + 20., uTempo * .15));
      au += vec3(.50, .74, .66) * v1 * .20 + vec3(.80, 1., .95) * v2 * .26;
      au += vec3(1., .86, .56) * crista(fbm(vec3(w.x * .55 - 7., w.y * 3.6 + 5., uTempo * .33)), 10.) * .42 * smoothstep(-.2, .7, p.x - p.y * .5);
      au = mix(au, vec3(.47, .22, .47) + v1 * .25, smoothstep(.40, .66, v3) * smoothstep(.4, .95, r + p.y * .35) * .75);
      au += vec3(.75, .95, .85) * exp(-r * r * 5.) * .13;
      // brilho roxo e linhas radiais do símbolo
      vec2 d = (vUv - uSim) * vec2(uAsp, 1.); float rs = length(d), an = atan(d.y, d.x), fat = floor(an * 34.), cel = h1(vec3(fat, 1., 2.));
      // riscos curtos que correm para fora do miolo, mais dois feixes largos (rosa à esquerda, azul à direita)
      float anda = fract(cel * 7. + uTempo * (.9 + cel)), ini = .13 + anda * .42, comp = .05 + .13 * h1(vec3(fat, 5., 3.));
      float raio = smoothstep(.5, .1, abs(fract(an * 34.) - .5) * (1. + rs * 5.)) * step(.45, cel) * smoothstep(ini, ini + .02, rs) * smoothstep(ini + comp, ini + comp * .4, rs) * (1. - anda * .7);
      float larg = smoothstep(.10, .24, rs) * smoothstep(.95, .3, rs), fR = smoothstep(.20, .02, abs(an - 2.05)) * larg, fA = smoothstep(.22, .02, abs(an - .85)) * larg;
      vec3 miolo = mix(vec3(.31, .25, .53), vec3(.70, .32, .76), uRosa) + vec3(.10, .05, .12) * exp(-rs * rs * 260.);
      au = mix(au, miolo, uRoxo * exp(-pow(rs / .20, 3.)) * .93);
      au += (vec3(.60, .36, .52) * fR + vec3(.34, .40, .66) * fA) * .55 * uLinhas;
      au += vec3(.92, .95, 1.) * raio * uLinhas * .75;
      c = mix(c, au, uAur);
      // close final: arena escura e desfocada
      vec3 fi = ar * vec3(.10, .12, .19) + vec3(.022, .026, .052) + vec3(.12, .06, .24) * crista(fbm(vec3(p.x * .7, p.y * 5., uTempo * .3)), 6.) * .35;
      c = mix(c, fi, uFinal);
      gl_FragColor = vec4(lin(c), 1.); }` })); fundo.frustumCulled = false; fundo.renderOrder = -10; cena.add(fundo);

// ---------- Pokémon (sprite 40×30) e reflexo no chão ----------
const E = 8, PX = 1.15 / 40 * 2.75, tela = Object.assign(document.createElement('canvas'), { width: 52 * E, height: 42 * E }), tg = tela.getContext('2d'), tt = new THREE.CanvasTexture(tela); tt.colorSpace = THREE.SRGBColorSpace; tt.generateMipmaps = false; tt.minFilter = THREE.LinearFilter; tt.magFilter = THREE.NearestFilter;
const poke = new THREE.Group(); poke.position.y = PES; cena.add(poke);
const plano = op => new THREE.Mesh(new THREE.PlaneGeometry(52 * PX, 42 * PX), new THREE.MeshBasicMaterial({ map: tt, transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
const corpo = plano(1), refl = plano(.2); corpo.position.y = 13 * PX; corpo.renderOrder = 4; refl.position.y = -13 * PX; refl.scale.y = -1; refl.renderOrder = 1; poke.add(corpo, refl);
let mon = null, tr = null, ultimo = '', pesPx = 0;
function pintarPoke(i, luz){ const k = i + ',' + luz.toFixed(3); if(!tr || k === ultimo) return; ultimo = k; tg.clearRect(0, 0, tela.width, tela.height); tr.desenhar(tg, { t: i, estilo: 'luz', x: 6 * E, y: 6 * E, escala: E, manual: { forma: i, mistura: i, luz } }); tt.needsUpdate = true; }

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
// as que fecham a bola
const casulo = new THREE.Group(); casulo.position.set(0, CENTRO, 0); cena.add(casulo);
for(let i = 0; i < 9; i++){ const a0 = i * 2.4, inc = -.75 + (i % 5) * .36, pts = Array.from({ length: 15 }, (_, k) => { const a = a0 - k / 14 * 4.2, y = Math.max(-.6, inc + (k / 14 - .5) * .75), r = Math.sqrt(Math.max(.12, 1 - Math.min(.95, y * y))) * R * 1.04; return new THREE.Vector3(Math.cos(a) * r, y * R + Math.sin(a) * .22, Math.sin(a) * r); });
  const m = fita(pts, [.12, .34 + (i % 3) * .16], i % 2 ? ['#ffffff', '#ffd3f4', '#e58be0'] : ['#ff9fe0', '#ffffff', '#c9a2ff'], { plana: true, ordem: 6 }); m.material.uniforms.uFrente.value = 1; m.userData = { d: i * .035, v: 1.6 + (i % 3) * .5 }; casulo.add(m); }
// as do close final, presas à câmera (medidas: tela de -1,78 a 1,78 por -1 a 1)
const arcos = new THREE.Group(); arcos.position.z = -3; cam.add(arcos); const V2 = l => l.map(([x, y]) => new THREE.Vector3(x, y, 0));
[[[[-1.28, 1.15], [-1.02, .55], [-.55, .08], [.1, -.28], [.9, -.6], [2.1, -.88]], [.05, .34], ['#5fd6ff', '#7f86ff', '#f2b6e6'], 7, 0], [[[-.78, .02], [-.74, -.35], [-.6, -.75], [-.32, -1.2]], [.05, .2], ['#c78be8', '#f3c9e8', '#fff3cf'], 7, .06],
 [[[.55, .3], [.85, .17], [1.15, .11], [1.6, .12]], [.07, .02], ['#8fe6ff', '#6fb4e8', '#5a7fd0'], 2, .1], [[[.55, 1.15], [.92, .7], [1.0, .2], [.82, -.4]], .03, ['#8f8bff', '#a58be8', '#7fd6d0'], 2, .02], [[[-2.0, .28], [-1.3, .42], [-.7, .72], [-.35, 1.15]], .035, ['#9f7be0', '#7fa6e8', '#7fd6d0'], 2, .04]
].forEach(([p, l, c, o, d]) => { const m = fita(V2(p), l, c, { ordem: o }); m.userData.d = d; arcos.add(m); });
// as que orbitam a Mega antes do corte
const orbitas = new THREE.Group(); orbitas.position.set(0, PES + .75, 0); cena.add(orbitas);
[[1.75, .5, .16, ['#e9ffd8', '#9fe8c0', '#7fd0ff']], [1.95, .42, -.3, ['#ffd9f0', '#e59be8', '#a58bff']], [1.55, .36, .42, ['#fff0c0', '#f0c890', '#ff9fc0']]].forEach(([r, ac, inc, c], i) => { const m = fita(Array.from({ length: 40 }, (_, k) => { const a = k / 40 * 6.283; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * ac, 0); }), .13, c, { fechada: true, ordem: i ? 7 : 3 }); m.rotation.z = inc; orbitas.add(m); });

// ---------- a bola: energia -> pedra -> placas ----------
// Rachaduras traçadas sobre os quadros do jogo; pontos em pixels do quadro, centro (402, 390), raio 298
const LIN = [[1, [150, 200], [165, 222], [190, 262], [312, 265], [365, 335], [380, 407]], [.12, [262, 128], [280, 125], [385, 150], [430, 155], [452, 156]], [.75, [452, 156], [466, 128], [482, 104]], [.15, [385, 150], [345, 205], [312, 265]], [.7, [430, 155], [398, 218], [385, 300], [365, 335]], [.25, [452, 156], [482, 170], [525, 150], [578, 143]], [.05, [482, 170], [535, 215], [565, 265], [606, 330], [628, 420]],
  [1, [380, 407], [300, 436], [215, 462], [188, 502]], [1, [380, 407], [450, 440], [518, 470], [498, 520]], [.8, [518, 470], [560, 448], [622, 420], [670, 428]], [.3, [670, 428], [668, 500]], [.25, [670, 428], [692, 380], [690, 290], [672, 222]], [.2, [190, 262], [184, 320], [190, 405], [215, 462]], [.3, [215, 462], [236, 510]], [.1, [262, 128], [205, 168], [165, 222]]];
const S = 1024, fx = x => ((x - 402) / 298 * .5 + .5) * S, fy = y => ((y - 390) / 298 * .5 + .5) * S;
const racho = pintar(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; g.lineCap = 'round'; let s = 11; const rn = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
  LIN.forEach(([q, ...p]) => { const pp = []; p.forEach((a, i) => { if(i){ const b = p[i - 1], n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 26)); for(let k = 1; k < n; k++) pp.push([mix(b[0], a[0], k / n) + rn() * 5, mix(b[1], a[1], k / n) + rn() * 5]); } pp.push(a); });
    const risca = (c, w, dy, bl) => { g.filter = bl ? `blur(${bl}px)` : 'none'; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pp.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x), fy(y) + dy)); g.stroke(); };
    risca('rgb(255,0,0)', 9, 0, 0); risca(`rgb(0,${Math.round(255 * q)},0)`, 6.5, 3, 0); risca(`rgb(0,0,${Math.round(210 * q)})`, 22, 2, 14); }); g.filter = 'none'; }, false);
const bolaU = { uTempo: { value: 0 }, uA: { value: 0 }, uCor: { value: new THREE.Color() }, uPedra: { value: 0 }, uRacha: { value: 0 }, uCalor: { value: 0 }, uRes: { value: 1 }, uFim: { value: 0 }, uBase: { value: .72 }, uMapa: { value: racho } };
const bola = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.8, R * 2.8), new THREE.ShaderMaterial({ uniforms: bolaU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uTempo, uA, uPedra, uRacha, uCalor, uRes, uFim, uBase; uniform vec3 uCor; uniform sampler2D uMapa; ${RUIDO}
    void main(){
      vec2 p = v; float r = length(p), px = fwidth(r) * 1.2, base = -uBase + .11 * pow(abs(p.x), 6.);
      float dentro = smoothstep(1. + px, 1. - px, r) * smoothstep(base - px, base + px, p.y);
      vec3 n = vec3(p, sqrt(max(0., 1. - r * r)));
      // energia: véus finos e inclinados correndo em volta da bola
      vec3 q = n; q.xy = mat2(.92, -.39, .39, .92) * q.xy; float g = atan(q.x, q.z + .35);
      float dob = fbm(vec3(g * 1.3 - uTempo * 1.9, q.y * 2.4, uTempo * .5));
      float veu = fbm(vec3(g * .6 - uTempo * 2.6, q.y * 5. + dob * 1.2, 3.)), fino = crista(vn(vec3(g * .7 - uTempo * 2.1, q.y * 2.6 + dob * 1.5, 8.)), 16.) * smoothstep(.35, .7, vn(vec3(g * 1.6 - uTempo * 2., q.y * 2., 30.)));
      float largo = smoothstep(.42, .72, veu), borda = pow(1. - n.z, 2.);
      vec3 en = mix(uCor * vec3(.62, .62, .78), uCor, smoothstep(.3, .65, dob)); en = mix(en, vec3(.97), largo * .55); en = mix(en, vec3(1.), fino * .5); en = mix(en, vec3(.96), borda * .4); en *= .93;
      // pedra: lilás-acinzentada, clara em cima, amarronzada embaixo
      float luz = smoothstep(-.62, .95, n.y * .95 - n.x * .16 + n.z * .10 - .06);
      vec3 pe = mix(vec3(.27, .19, .21), vec3(.60, .50, .57), luz); pe = mix(pe, vec3(.74, .65, .74), smoothstep(.62, 1., luz) * .8); pe *= .93 + .14 * fbm(vec3(p * vec2(1.6, 3.2), 5.)); pe = mix(pe, vec3(.36, .25, .36), borda * .55);
      vec3 ouro = mix(vec3(1., .80, .90), vec3(1., .78, .42), smoothstep(-.35, .3, p.x));
      pe += (vec3(.70, .52, .68) * largo * .30 + ouro * fino * .85) * uRes;
      vec3 c = mix(en, pe, uPedra);
      // reflexos parados: uma estrela suave à direita e um risco à esquerda
      vec2 e = p - vec2(.70, .21), f = p - vec2(-.36, .66); e = mat2(.97, -.24, .24, .97) * e; f = mat2(.95, -.3, .3, .95) * f;
      float gl = exp(-abs(e.y) * 34. - abs(e.x) * 5.) + .7 * exp(-abs(e.x + e.y * .9) * 34. - abs(e.y) * 7.) + .5 * exp(-dot(e, e) * 60.);
      c += (vec3(1., .88, .62) * gl * .62 + vec3(1., .86, .95) * exp(-abs(f.y) * 26. - abs(f.x) * 5.) * .34) * smoothstep(.5, 1., uPedra);
      // rachaduras: vão escuro, borda em brasa que clareia, brilho em volta
      float cresce = smoothstep(uRacha * 1.7, uRacha * 1.7 - .25, length(p - vec2(-.08, -.05)));
      vec3 m = texture2D(uMapa, p * .5 + .5).rgb * cresce, ac = texture2D(uMapa, (p + vec2(.004, .017)) * .5 + .5).rgb * cresce;
      vec3 brasa = mix(vec3(1., .33, .10), vec3(1., .84, .42), uCalor);
      c += vec3(.26, .22, .22) * max(0., ac.r - m.r); c = mix(c, vec3(.15, .095, .10), m.r * .94); c = mix(c, brasa * (1.05 + uCalor * .5), clamp(m.g * 1.15, 0., 1.)); c += brasa * m.b * (.26 + uCalor * .55);
      c += vec3(1., .85, .6) * uFim * .5;
      // véus que escapam da silhueta
      float fora = smoothstep(1.17, 1.03, r) * smoothstep(.99, 1.01, r) * smoothstep(base, base + .1, p.y);
      vec2 k = mat2(.92, -.39, .39, .92) * p; k.y += .10 * k.x * k.x;
      float fi = crista(fbm(vec3(k.x * .8 - uTempo * 2.6, k.y * 4.2, 12.)), 7.) * smoothstep(.35, .6, vn(vec3(k.x * 1.2 - uTempo * 2.6, k.y * 2., 40.))) * fora * mix(1.3, 1.1 * uRes, uPedra);
      vec3 cf = mix(uCor, vec3(.62, .40, .62), uPedra);
      float halo = exp(-max(0., r - 1.) * 9.) * smoothstep(1.38, 1.1, r) * (1. - uPedra) * .4 * smoothstep(base - .05, base + .1, p.y);
      vec3 pre = lin(c) * dentro + lin(cf) * (fi * 1.2 + halo) * (1. - dentro); float al = max(dentro, fi * .5 * (1. - dentro));
      gl_FragColor = vec4(pre, al) * uA; }` })); bola.position.set(0, CENTRO, .05); bola.renderOrder = 5; cena.add(bola);

// ---------- feixes dourados atrás da bola ----------
const raios = new THREE.Group(); raios.position.set(0, CENTRO, -.2); cena.add(raios);
[122, 104, 84, 74, 66, 36, 27, 17, 3, 150, 161, 196].forEach((g, i) => { const w = .085 + (i * 7 % 5) * .03, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -w * .55, 0, 0, w * .55, 0, 5.5, -w * 1.7, 0, 5.5, w * 1.7, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2)); geo.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v; uniform float uA; void main(){ float b = smoothstep(0., .3, v.y) * smoothstep(1., .7, v.y); float d = smoothstep(1., .2, v.x); gl_FragColor = vec4(mix(vec3(.80, .34, .05), vec3(1., .66, .16), b * d) * b * d * uA, 1.); }` })); m.rotation.z = g * Math.PI / 180; m.renderOrder = 2; m.userData.f = i * 1.7; raios.add(m); });
const feixes = raios.children.filter((_, i) => i % 6 === 0).map(m => { const c = new THREE.Mesh(m.geometry, m.material.clone()); c.scale.y = 1.6; c.renderOrder = 2; return c; }); const giro = new THREE.Group(); giro.position.copy(raios.position); feixes.forEach((f, i) => { f.rotation.z = i * 2.1; giro.add(f); }); cena.add(giro);

// ---------- pedregulhos ----------
cena.add(new THREE.HemisphereLight(0xffeedd, 0x4a3040, 1.6)); const sol = new THREE.DirectionalLight(0xffe2c0, 2.2); sol.position.set(-2, 4, 4); cena.add(sol);
const NP = 60, gp = new THREE.IcosahedronGeometry(1, 0); { const a = gp.attributes.position, mm = {}; for(let i = 0; i < a.count; i++){ const k = [a.getX(i), a.getY(i), a.getZ(i)].map(x => x.toFixed(2)).join(), f = mm[k] ||= [sorte(.65, 1.2), sorte(.6, 1.1), sorte(.6, 1.1)]; a.setXYZ(i, a.getX(i) * f[0], a.getY(i) * f[1], a.getZ(i) * f[2]); } gp.computeVertexNormals(); }
const pedras = new THREE.InstancedMesh(gp, new THREE.MeshLambertMaterial({ color: 0xcdb8b4, flatShading: true, depthTest: false, transparent: true }), NP); pedras.renderOrder = 6; pedras.frustumCulled = false; cena.add(pedras);
const dadosP = Array.from({ length: NP }, (_, i) => { const a = i % 3 ? sorte(-.35, 3.5) : sorte(.2, 2.9), r = i % 4 ? sorte(.96, 1.06) : sorte(.3, .95); return { x: Math.cos(a) * r * R, y: Math.max(-CHAO, Math.sin(a) * r) * R, vx: Math.cos(a) * sorte(.5, 1.7), vy: Math.sin(a) * sorte(.5, 1.5) + sorte(.2, .9), e: sorte(.018, .062) * (i % 9 ? 1 : 1.5), g: sorte(-7, 7), d: sorte(0, .1) }; }), mat4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), es = new THREE.Vector3();
function moverPedras(t){ const k = t - T.racha; pedras.visible = k > 0 && t < T.branco2 + .5; if(!pedras.visible) return; const imp = Math.max(0, t - T.clarao); dadosP.forEach((p, i) => { const s = Math.max(0, k - p.d), z = s > 0 ? p.e : 0, m = s + imp * 3; mat4.compose(v3.set(p.x + p.vx * m, CENTRO + p.y + p.vy * m - 1.1 * m * m, .2), qt.setFromEuler(eu.set(p.g * s, p.g * .7 * s + i, i)), es.setScalar(z)); pedras.setMatrixAt(i, mat4); }); pedras.instanceMatrix.needsUpdate = true; }

// ---------- pontos de luz: posição calculada pelo tempo, então dá para avançar e voltar ----------
function pontos(n, gera, frag, vert, ordem){ const a = { position: [], aV: [], aR: [] }; for(let i = 0; i < n; i++){ const [x, y, z, vx, vy, vz] = gera(i); a.position.push(x, y, z); a.aV.push(vx, vy, vz); a.aR.push(Math.random(), Math.random(), Math.random()); }
  const g = new THREE.BufferGeometry(); Object.entries(a).forEach(([k, d]) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uH: { value: 450 } }, vertexShader: `attribute vec3 aV, aR; uniform float uT, uH; varying vec3 vR; varying float vB; void main(){ vR = aR; vB = 1.; vec3 p; float tam; ${vert} vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, tam * uH / -mv.z); }`, fragmentShader: `uniform float uA, uT; varying vec3 vR; varying float vB; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; vec3 c; float a; ${frag} gl_FragColor = vec4(c * a * uA * vB, 1.); }` })); m.frustumCulled = false; m.renderOrder = ordem; cena.add(m); return m; }
const lascas = pontos(130, () => { const a = sorte(-.4, 3.55), r = R * sorte(.7, 1.05); return [Math.cos(a) * r, CENTRO + Math.max(-CHAO * R, Math.sin(a) * r), .3, Math.cos(a) * sorte(.6, 2.8), Math.sin(a) * sorte(.6, 2.4) + .5, sorte(-.4, .4)]; }, `float g = vR.x * 6.28; q = mat2(cos(g), sin(g), -sin(g), cos(g)) * q; float l = vR.y > .45 ? 3.6 : 1.; r = length(q * vec2(1., l)) * 2.; c = mix(vec3(1., .95, .75), vec3(.95, .85, .10), step(.45, vR.y)); a = smoothstep(1., .55, r);`, `p = position + aV * uT + vec3(0., -.7, 0.) * uT * uT; tam = .04 + aR.z * .04; vB = step(aR.x * .12, uT) * smoothstep(.95, .3, uT);`, 7);
const neve = pontos(230, () => [sorte(-3.4, 3.4), sorte(-2.4, 2.6), sorte(-1.6, 1.9), 0, 0, 0], `q.y *= 1. + vR.z * .5; r = length(q) * 2.; c = mix(vec3(1.), vec3(.86, 1., .90), vR.x); a = smoothstep(1., .62, r) * (.35 + .65 * vR.y);`, `p = position; vec2 d = normalize(position.xy - vec2(0., -.3) + .001); p.xy += d * (1. - exp(-uT * 1.5)) * (.6 + aR.x * 1.3) + vec2(sin(uT * 1.3 + aR.y * 9.) * .08, uT * (.03 + .10 * aR.z)); tam = .022 + pow(aR.y, 3.) * .075; vB = smoothstep(0., .15, uT);`, 6);
const glitter = pontos(120, () => [sorte(-3.2, 3.2), sorte(-2.2, 2), sorte(-1.5, 1.8), sorte(-.12, .12), sorte(.03, .2), 0], `c = vR.x < .25 ? vec3(.55, 1., .45) : vR.x < .5 ? vec3(1., .45, .95) : vec3(1., 1., .92); a = smoothstep(1., .1, r) * (.5 + .5 * sin(uT * 7. + vR.y * 30.));`, `p = position + aV * uT; tam = .02 + aR.z * aR.z * .045;`, 6);
const poeira = pontos(70, () => { const a = sorte(0, 6.28), r = sorte(.02, .3); return [SIMB.x + Math.cos(a) * r, SIMB.y + Math.sin(a) * r * 1.4, 0, Math.cos(a) * sorte(.2, 1.5), Math.sin(a) * sorte(.2, 1.2) - .1, 0]; }, `c = mix(vec3(.42, .62, 1.), vec3(.95, .85, 1.), vR.x); a = smoothstep(1., .2, r);`, `p = position + aV * (1. - exp(-uT * 2.2)) + vec3(0., -.25, 0.) * uT * uT; tam = .03 + aR.z * .06; vB = smoothstep(1.1, .3, uT) * (.6 + .4 * sin(uT * 22. + aR.y * 40.));`, 7);

const vaga = [[.24, .10, 1], [.40, .08, 1.35], [.33, .17, .5], [-.17, .2, .45], [.30, .0, .6], [-.20, -.02, .4]];           // brilhos ao lado da lâmina
const brilhos = pontos(vaga.length, i => [SIMB.x + vaga[i][0] * .68, SIMB.y + vaga[i][1], .2, vaga[i][2], 0, 0], `c = vec3(1., .93, 1.); a = smoothstep(1., .35, r) + smoothstep(1., 0., r) * .4;`, `p = position + vec3(sin(uT * 2. + aR.x * 6.) * .012, uT * .03, 0.); tam = .09 * aV.x; vB = .8 + .2 * sin(uT * 14. + aR.y * 9.);`, 9);

// ---------- símbolo da Mega: duas fitas torcidas que se fecham nas pontas, com degraus ----------
// Um quarto de volta de torção no meio: de lado vira lâmina em cima e laço com degraus embaixo, como nos quadros do jogo.
const TORCE = 104 * Math.PI / 180, simU = { uDes: { value: 0 }, uAzul: { value: 0 } };
const simMat = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, uniforms: simU,
  vertexShader: `varying vec3 vC, vN, vP, vL; void main(){ vC = color; vL = position; vec4 m = modelViewMatrix * vec4(position, 1.); vP = m.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * m; }`,
  fragmentShader: `varying vec3 vC, vN, vP, vL; uniform float uDes, uAzul; ${RUIDO}
    void main(){ float corte = fbm(vL * 6.) * .75 + smoothstep(.55, -.45, vL.y) * .42; if(corte > 1.12 - uDes * 1.05) discard;
      float f = abs(dot(normalize(vN), normalize(-vP))), borda = pow(1. - f, 1.6);
      vec3 c = mix(vC, vec3(1., .97, 1.), clamp(borda * .95 + smoothstep(.95 - uDes * 1.05, 1.12 - uDes * 1.05, corte) * .5, 0., 1.)); c = mix(c, vec3(.36, .72, 1.) * (.6 + .6 * f), uAzul * .75);
      gl_FragColor = vec4(pow(c, vec3(2.2)) * 1.08, 1.); }` });
const simDeg = simMat.clone(); function helice(){ const grp = new THREE.Group(), H = 1.45;
  const abre = u => .42 * H * Math.pow(Math.sin(Math.PI * u), .8), meio = u => -.10 * H * Math.sin(2 * Math.PI * u), ang = u => (suave(faixa(u, .22, .74)) - .5) * TORCE;
  const ponto = (u, l) => { const w = abre(u) / 2 * l, a = ang(u); return new THREE.Vector3(meio(u) + Math.cos(a) * w, H / 2 - u * H, Math.sin(a) * w); };
  const cores = (u, l) => { const e = l < 0 ? [[0, '#e9ffff'], [.18, '#8cf3f4'], [.42, '#c9fbe6'], [.55, '#fff6bd'], [.72, '#c4f0ff'], [.88, '#ffc0f4'], [1, '#ff8fe6']] : [[0, '#e9ffff'], [.2, '#b8f7d8'], [.42, '#ffe27a'], [.62, '#ffb066'], [.8, '#ff9a72'], [1, '#ff8fe6']]; let i = 0; while(i < e.length - 2 && u > e[i + 1][0]) i++; return sr(cor(e[i][1]).lerp(cor(e[i + 1][1]), faixa(u, e[i][0], e[i + 1][0]))); };
  const malha = (pos, cs, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, simMat); };
  for(const l of [-1, 1]){ const n = 90, m = 12, pos = [], cs = [], idx = [];     // fita de seção oval: larga na tangente, fina no raio
    for(let i = 0; i <= n; i++){ const u = i / n, c = ponto(u, l), a = ang(u), afina = Math.pow(Math.sin(Math.PI * Math.min(.999, Math.max(.001, u))), .55), k = cores(u, l);
      for(let j = 0; j < m; j++){ const b = j / m * 6.2832, tg = Math.cos(b) * .098 * H * afina, ra = Math.sin(b) * .048 * H * afina; pos.push(c.x - Math.sin(a) * tg + Math.cos(a) * ra, c.y, c.z + Math.cos(a) * tg + Math.sin(a) * ra); cs.push(k.r, k.g, k.b); if(i < n){ const p = i * m + j, q = i * m + (j + 1) % m; idx.push(p, q, p + m, q, q + m, p + m); } } }
    grp.add(malha(pos, cs, idx)); }
  for(const u of [.24, .35, .46, .57, .68, .79]){ const p = ponto(u, -1), q = ponto(u, 1), d = p.distanceTo(q), g = new THREE.BoxGeometry(d, .042 * H, .075 * H), k = sr(cor('#ffe0fb')), nc = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: nc }, () => [k.r, k.g, k.b]).flat(), 3));
    g.rotateY(-ang(u)); g.translate((p.x + q.x) / 2, p.y, (p.z + q.z) / 2); grp.add(new THREE.Mesh(g, simDeg)); }
  grp.traverse(o => o.renderOrder = 8); return grp; }
const dna = helice(), simb = new THREE.Group(); simb.position.copy(SIMB); simb.add(dna); cena.add(simb);
const estouro = estrela.clone(); estouro.material = estrela.material.clone(); estouro.renderOrder = 9; estouro.position.set(0, 0, .3); simb.add(estouro);
const redemoinho = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uG: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uA, uG; ${RUIDO} void main(){ float r = length(v), a = atan(v.y, v.x); float s = pow(max(0., sin(a * 2. + r * 7. - uG)), 5.) * smoothstep(1., .1, r) * smoothstep(0., .12, r); gl_FragColor = vec4(vec3(.93, 1., .96) * (s * .75 + exp(-r * r * 30.) * .8) * uA, 1.); }` })); redemoinho.renderOrder = 8; simb.add(redemoinho);

// ---------- quadro no instante t (t < 0: parado) ----------
const ROSA = cor('#d6a2e3'), CIANO = cor('#92f0f4'), AGUA = cor('#87e5ce'), CINZA = cor('#c4c9c0'), CS = [ROSA, CIANO, AGUA, CINZA].map(sr), tmp = new THREE.Color();
const PARADO = [5.6, -.12, 0], clarao = palco.querySelector('.flash');
function desenhar(t, megaParada, agora){
  const on = t >= 0, mega = on ? t >= T.branco : megaParada, U = fundoU;
  // câmera: [distância, altura do centro da tela, desvio lateral]
  let c = PARADO; if(on) c = t < T.racha ? chaves(t, [[0, [5.0, -.35, 0]], [.5, [4.85, -.36, 0]], [1.15, [4.7, -.16, 0]], [2.2, [4.35, -.12, 0]], [T.racha, [4.25, -.10, 0]]])
    : t < T.clarao ? chaves(t, [[T.racha, [4.4, -.42, 0]], [T.clarao, [4.6, -.40, 0]]]) : t < T.corte ? chaves(t, [[T.clarao, [3.85, -.28, 0]], [3.75, [4.15, -.2, 0]], [4.1, [4.6, 0, 0]], [4.5, [6.7, .55, 0]], [5.2, [7.5, .72, 0]], [6.17, [7.9, .8, 0]]]) : chaves(t, [[T.corte, [4.0, -.33, .1]], [7.2, [4.35, -.30, .05]], [T.volta, [4.4, -.3, .05]], [T.fim, PARADO]]);
  const ap = Math.max(1, 1.5 / cam.aspect), trem = on && !calmo ? pulso(t, T.racha, T.racha + .03, T.clarao, T.branco) * .02 : 0;
  cam.position.set(c[2] + Math.sin(t * 121) * trem, c[1] + (on && t >= T.corte ? -.18 * (1 - faixa(t, T.volta, T.fim)) : .08) + Math.cos(t * 97) * trem, c[0] * ap); cam.lookAt(0, c[1], 0); cam.updateMatrixWorld();
  // luz da arena
  const ta = on ? t : agora, corte = on && t >= T.corte;
  U.uTempo.value = ta; U.uAsp.value = cam.aspect; U.uEsc.value = on && t < T.clarao ? faixa(t, .45, 1.0) : 0; U.uAur.value = on && t >= T.clarao && !corte ? 1 - faixa(t, 5.75, T.corte) * .35 : 0; U.uFinal.value = corte ? 1 - suave(faixa(t, T.volta, T.fim)) : 0;
  v3.set(0, PES, 0).project(cam); U.uPe.value = (v3.y + 1) / 2; U.uZoom.value = 5.6 * ap / cam.position.z * (1 / ap);
  v3.copy(SIMB).project(cam); U.uSim.value.set((v3.x + 1) / 2, (v3.y + 1) / 2); U.uRoxo.value = on ? pulso(t, T.pico, T.pico + .35, 5.95, T.corte) : 0; U.uRosa.value = 1 - faixa(t, 5.4, 5.78); U.uLinhas.value = on ? pulso(t, T.pico - .12, T.pico + .05, 5.5, 5.95) : 0;
  // cor da bola
  if(t < T.ciano) tmp.copy(CS[0]).lerp(CS[1], faixa(t, T.azul, T.ciano)); else if(t < T.desbota) tmp.copy(CS[1]).lerp(CS[2], faixa(t, T.agua, 1.96)); else tmp.copy(CS[2]).lerp(CS[3], faixa(t, T.desbota, T.pedra));
  const pedra = on ? suave(faixa(t, T.pedra - .1, 2.42)) : 0, a = on && t < T.branco ? faixa(t, T.bola, T.fechada) : 0;
  bola.visible = a > 0; bola.scale.setScalar(on ? mix(.82, 1, suave(faixa(t, T.bola, T.fechada))) + (t > T.racha ? .012 * faixa(t, T.racha, T.clarao) : 0) : 1); bolaU.uTempo.value = t; bolaU.uA.value = a; bolaU.uCor.value.copy(tmp); bolaU.uPedra.value = pedra; bolaU.uRes.value = 1 - faixa(t, 2.42, 2.66); bolaU.uRacha.value = on ? faixa(t, T.racha, T.racha + .11) : 0; bolaU.uCalor.value = suave(faixa(t, 2.74, T.clarao)); const bs = t < T.racha ? .72 : CHAO, cy = PES + bs * R; bolaU.uBase.value = bs; bola.position.y = casulo.position.y = giro.position.y = cy; bolaU.uFim.value = faixa(t, 2.9, T.branco);
  U.uBola.value.copy(tmp).multiplyScalar(a * (1 - pedra * .65)); U.uTinta.value.setRGB(.075, .042, .10).lerp(sr(cor('#2a1838')), faixa(t, T.racha, T.clarao) * .5);
  // Pokémon: some assim que a bola fecha; volta branco e ganha cor aos poucos
  const luz = on ? (t < T.branco ? suave(faixa(t, .5, .85)) : t < T.revela ? 1 : chaves(t, [[T.revela, 1], [3.75, .52], [4.2, .40], [5.2, .30], [T.corte, .12], [T.corte + .01, 0]])) : 0;
  poke.visible = !on || t < T.fechada || t >= T.branco; pintarPoke(mega ? 1 : 0, luz); refl.visible = !on || t < .6 || t > 4.1;
  const resp = calmo ? 0 : Math.sin(agora * 2.1) * .009, sal = on && t >= T.branco ? 1 + .07 * (1 - suave(faixa(t, T.revela - .1, 3.9))) : 1; poke.scale.set(sal * (1 - resp * .5), sal * (1 + resp), 1);
  // estrela da pedra
  const es1 = on ? pulso(t, .04, .22, .62, .85) : 0; estrela.visible = es1 > 0; estrela.material.uniforms.uA.value = es1; estrela.material.uniforms.uG.value = .35 + t * .9; estrela.scale.setScalar(.5 + 1.0 * es1 + faixa(t, .45, .8) * 1.6);
  // fitas do casulo
  casulo.visible = on && t > T.fita && t < 1.35; casulo.rotation.y = t * 4; casulo.children.forEach(m => { const k = faixa(t, T.fita + m.userData.d, T.fita + m.userData.d + .42); m.material.uniforms.uFim.value = k * 1.12; m.material.uniforms.uIni.value = -.22 + faixa(t, .85, 1.35) * 1.2; m.material.uniforms.uA.value = .55 * (1 - faixa(t, .95, 1.25)); });
  // feixes
  const f1 = on ? pulso(t, 1.05, 1.3, 1.95, 2.25) : 0; giro.visible = f1 > 0; giro.rotation.z = t * 1.6; feixes.forEach(f => f.material.uniforms.uA.value = f1 * .75);
  const f2 = on ? pulso(t, T.racha + .03, T.racha + .13, T.branco, T.branco2) : 0; raios.visible = f2 > 0; raios.children.forEach(m => m.material.uniforms.uA.value = f2 * Math.max(.12, .75 + .55 * Math.sin(t * 17 + m.userData.f)) * (1 + faixa(t, 2.85, 3) * .8));
  moverPedras(on ? t : -1);
  const pt = (m, t0, op) => { m.visible = on && op > 0; m.material.uniforms.uT.value = t - t0; m.material.uniforms.uA.value = op; m.material.uniforms.uH.value = palco.clientHeight * renderer.getPixelRatio() * 1.45; };
  pt(lascas, T.racha + .02, on ? pulso(t, T.racha, T.racha + .03, T.branco, T.branco2 + .3) : 0); pt(neve, T.branco2, on ? pulso(t, T.branco2, T.revela, 5.6, T.corte) : 0); pt(glitter, T.corte, corte ? 1 - faixa(t, T.volta, T.fim) : 0); pt(poeira, 5.46, on ? pulso(t, 5.46, 5.55, 6.0, T.corte) : 0);
  pt(brilhos, 5.0, on ? pulso(t, 5.05, 5.25, 5.72, 5.9) : 0);
  // clarão
  clarao.style.opacity = (calmo ? .5 : 1) * (!on || t < T.clarao ? 0 : t < T.branco ? mix(.72, 1, faixa(t, T.clarao, T.branco)) : t < T.branco2 ? 1 : t < T.revela ? mix(1, .5, suave(faixa(t, T.branco2, T.revela))) : mix(.5, 0, 1 - (1 - faixa(t, T.revela, 3.85)) ** 2));
  // símbolo
  simb.visible = on && t >= T.simbolo && t < 6; const ap2 = suave(faixa(t, T.pico - .06, T.pico + .1)), des = faixa(t, T.desfaz, 5.92); dna.visible = ap2 > 0; dna.rotation.y = Math.PI / 4 - Math.PI * 3 * (1 - faixa(t, T.simbolo, 5.3)) ** 2 - .35 * (1 - faixa(t, 5.1, 5.5)) + Math.max(0, t - 5.5) * .5; dna.scale.setScalar(Math.max(.001, mix(.95, .52, suave(faixa(t, T.pico, 5.1))) * ap2)); simU.uDes.value = des; simDeg.uniforms.uDes.value = lim(des * 2.6); simU.uAzul.value = faixa(t, 5.68, 5.84);
  const eo = on ? pulso(t, T.simbolo, T.pico, T.pico + .02, T.pico + .3) : 0; estouro.material.uniforms.uA.value = eo * 1.2; estouro.material.uniforms.uG.value = t * 1.2; estouro.scale.setScalar(.4 + 2.6 * faixa(t, T.simbolo, T.pico + .1)); redemoinho.material.uniforms.uA.value = on ? pulso(t, T.simbolo - .02, T.simbolo + .1, T.pico, T.pico + .25) : 0; redemoinho.material.uniforms.uG.value = t * 26; redemoinho.scale.setScalar(1.1 + faixa(t, T.simbolo, T.pico) * .7);
  // fitas do final
  const oo = on ? pulso(t, 5.1, 5.4, 5.95, T.corte) : 0; orbitas.visible = oo > 0; orbitas.children.forEach((m, i) => { const h = (t - 5.05) * (1.15 + i * .1); m.material.uniforms.uFim.value = Math.min(1, h); m.material.uniforms.uIni.value = Math.max(-.22, h - .62); m.material.uniforms.uA.value = oo; });
  const oa = corte ? 1 - faixa(t, 6.95, T.volta + .15) : 0; arcos.visible = oa > 0; arcos.scale.setScalar(3 * Math.tan(19 * Math.PI / 180)); arcos.rotation.z = corte ? (t - T.corte) * -.10 : 0; arcos.children.forEach(m => { const k = faixa(t, T.corte - .12 + m.userData.d, T.corte + .28 + m.userData.d); m.material.uniforms.uFim.value = k * 1.15; m.material.uniforms.uIni.value = -.22 + faixa(t, 6.75, T.volta + .1) * 1.2; m.material.uniforms.uA.value = oa * (m.renderOrder < 5 ? .6 : 1); });
  comp.render();
}
return { T, desenhar, trocar(m){ mon = m; ultimo = ''; tr = Transicao2D.criar(m.forms[0].im, m.forms[1].im, '#fffaf0', '#ffffff'); } };
};
