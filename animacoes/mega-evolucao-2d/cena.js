// Mega Evolução no estilo do Pokémon Champions, com sprites 2D.
// Script comum: a página chama CenaMega(THREE, addons, palco, opções) depois de carregar o Three.js.
window.CenaMega = (THREE, { EffectComposer, RenderPass, UnrealBloomPass, OutputPass }, palco, calmo) => {
// ---------- linha do tempo (segundos) ----------
const T = { fita: .42, bola: .5, fechada: .92, azul: 1.08, ciano: 1.42, agua: 1.79, desbota: 1.98, pedra: 2.17, racha: 2.64, clarao: 2.958, branco: 3.125, branco2: 3.21, revela: 3.42, aurora: 3.67, simbolo: 4.25, pico: 4.46, roxo: 5.3, desfaz: 5.48, corte: 6.167, volta: 7.3, fim: 8.1 };
// Relógio de verdade: [segundo da animação, ponto da linha do tempo acima]. A rachadura corre devagar; o resto anda mais ligeiro.
const TR = [[0, 0], [1.55, T.desbota], [2.5333, T.racha], [3.0, T.branco], [4.1, T.simbolo], [5.45, T.desfaz], [6.0665, T.corte], [7, T.fim]], RACHA = TR[2][0], SOLTA = 2.8333, RITMO = 1, FIM = TR[7][0];
// curva cúbica que passa por todas as chaves sem mudar de velocidade de repente
const curva1 = (t, x, y) => { const n = x.length; if(t <= x[0]) return y[0]; if(t >= x[n - 1]) return y[n - 1]; let i = 0; while(t >= x[i + 1]) i++; const s = k => (y[k + 1] - y[k]) / (x[k + 1] - x[k]), m = k => { if(k === 0) return s(0); if(k === n - 1) return s(n - 2); const a = s(k - 1), b = s(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = x[i + 1] - x[i], u = (t - x[i]) / h, u2 = u * u, u3 = u2 * u; return y[i] * (2 * u3 - 3 * u2 + 1) + m(i) * h * (u3 - 2 * u2 + u) + y[i + 1] * (3 * u2 - 2 * u3) + m(i + 1) * h * (u3 - u2); };
const curva = (t, l) => l[0][1].map((_, j) => curva1(t, l.map(k => k[0]), l.map(k => k[1][j])));
const TX = TR.map(k => k[0]), TY = TR.map(k => k[1]), tempo = r => curva1(r, TX, TY);
const PES = -1.5, R = 1.55, CHAO = .72, CENTRO = PES + CHAO * R, SIMB = new THREE.Vector3(0, 2.05, 0);
const lim = x => Math.max(0, Math.min(1, x)), faixa = (t, a, b) => lim((t - a) / (b - a)), suave = x => x * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k, sorte = (a, b) => a + Math.random() * (b - a);
const pulso = (t, a, b, c, d) => Math.min(faixa(t, a, b), 1 - faixa(t, c, d));
const chaves = (t, l) => { let i = 0; while(i < l.length - 2 && t >= l[i + 1][0]) i++; const [a, x] = l[i], [b, y] = l[i + 1], k = suave(faixa(t, a, b)); return Array.isArray(x) ? x.map((v, j) => mix(v, y[j], k)) : mix(x, y, k); };
const cor = h => new THREE.Color(h), sr = c => c.clone().convertLinearToSRGB();
function pintar(w, h, f, srgb = true){ const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); palco.prepend(renderer.domElement);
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
const arena = new THREE.Texture(); { const im = new Image(); im.onload = () => { arena.image = im; arena.needsUpdate = true; }; im.src = window.ARENA_FUNDO; }
arena.wrapS = THREE.MirroredRepeatWrapping; arena.wrapT = THREE.ClampToEdgeWrapping; arena.generateMipmaps = false; arena.minFilter = arena.magFilter = THREE.LinearFilter;
const fundoU = { uQuente: { value: 0 }, uVolta: { value: 1 }, uRisco: { value: 0 }, uNuvem: { value: 0 }, uArena: { value: arena }, uTempo: { value: 0 }, uAsp: { value: 1.78 }, uPe: { value: .15 }, uZoom: { value: 1 }, uEsc: { value: 0 }, uAur: { value: 0 }, uFinal: { value: 0 }, uRoxo: { value: 0 }, uLinhas: { value: 0 }, uSim: { value: new THREE.Vector2(.5, .8) }, uBola: { value: new THREE.Color(0) }, uTinta: { value: new THREE.Color(0) }, uMiolo: { value: new THREE.Vector3() } };
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: fundoU, depthTest: false, depthWrite: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .999, 1.); }`,
  fragmentShader: `varying vec2 vUv; uniform sampler2D uArena; uniform float uNuvem, uRisco, uVolta, uQuente, uTempo, uAsp, uPe, uZoom, uEsc, uAur, uFinal, uRoxo, uLinhas; uniform vec2 uSim; uniform vec3 uBola, uTinta, uMiolo; ${RUIDO}
    void main(){
      vec2 s = vec2((vUv.x - .5) * uAsp, vUv.y - uPe);                       // y = 0 na linha dos pés
      vec2 q = vec2(s.x / uZoom / 1.7778 + .5, .235 + s.y / uZoom);
      vec3 ar = texture2D(uArena, vec2(((q.x - .5) * 1.7778 + 1.60) / 3.20, (q.y - .524 + .75) / 1.78)).rgb; float chao = smoothstep(.43, .40, q.y);
      vec3 c = ar * .92 * mix(vec3(1.), vec3(1., .74, .60), uQuente);
      // durante a esfera: quase preto, chão roxo-azulado e o reflexo da bola
      vec3 esc = ar * vec3(.165, .056, .033) * mix(1., .30, chao) + uTinta * chao * .22;
      float cau = crista(fbm(vec3(s.x * 1.6, s.y * 9., uTempo * .7)), 7.);
      esc += uBola * chao * (exp(-s.x * s.x * 2.6) * .16 + cau * .02 * exp(-s.x * s.x * 1.4));
      c = mix(c, esc, uEsc);
      vec2 p = (vUv - vec2(.5, .52)) * vec2(uAsp, 1.); float r = length(p);
      if(uAur > 0.){
      // revelação: arena atrás de uma névoa verde-acinzentada, véus de luz e manchas magenta
            vec3 ar0 = ar; ar *= uVolta; float cz = dot(ar, vec3(.33)); float bd = smoothstep(.22, .78, r); vec3 au = mix(vec3(cz), ar, .8) * mix(vec3(.30), vec3(.36, .28, .26), bd) + mix(vec3(.235, .300, .248), vec3(.262, .205, .222), bd);
      vec2 w = p * mat2(.97, .24, -.24, .97); w += .12 * vec2(fbm(vec3(p * 1.4, uTempo * .22)), fbm(vec3(p * 1.4 + 9., uTempo * .22)));
      float v1 = crista(fbm(vec3(w.x * .75, w.y * 2.2, uTempo * .30)), 3.), v2 = crista(fbm(vec3(w.x * .6 + 4., w.y * 4.4 - 2., uTempo * .36)), 9.), v3 = fbm(vec3(w * 1.25 + 20., uTempo * .15));
      au += mix(vec3(.50, .74, .66), vec3(.66, .60, .66), bd) * v1 * .20 + vec3(.80, 1., .95) * v2 * .26;
      au += vec3(1., .86, .56) * crista(fbm(vec3(w.x * .55 - 7., w.y * 3.6 + 5., uTempo * .33)), 10.) * .42 * smoothstep(-.2, .7, p.x - p.y * .5);
      au = mix(au, vec3(.46, .30, .43) + v1 * .25, smoothstep(.40, .66, v3) * smoothstep(.4, .95, r + p.y * .35) * .75);
      au += vec3(.80, .95, .86) * exp(-r * r * 5.) * .19;
      // brilho roxo e linhas radiais do símbolo
      vec2 d = (vUv - uSim) * vec2(uAsp, 1.); float rs = length(d), an = atan(d.y, d.x), fat = floor(an * 34.), cel = h1(vec3(fat, 1., 2.));
      // riscos curtos que correm para fora do miolo, mais dois feixes largos (rosa à esquerda, azul à direita)
      float anda = fract(cel * 7. + uTempo * (.9 + cel)), ini = .13 + anda * .42, comp = .05 + .13 * h1(vec3(fat, 5., 3.));
      float raio = smoothstep(.5, .1, abs(fract(an * 34.) - .5) * (1. + rs * 5.)) * step(.45, cel) * smoothstep(ini, ini + .02, rs) * smoothstep(ini + comp, ini + comp * .4, rs) * (1. - anda * .7);
      float larg = smoothstep(.10, .24, rs) * smoothstep(.95, .3, rs), fR = smoothstep(.20, .02, abs(an - 2.05)) * larg, fA = smoothstep(.22, .02, abs(an - .85)) * larg;
      vec3 miolo = uMiolo + vec3(.10, .05, .12) * exp(-rs * rs * 260.);
      au = mix(au, miolo, uRoxo * exp(-pow(rs / .21, 3.)) * .96);
      au += (vec3(.60, .36, .52) * fR + vec3(.34, .40, .66) * fA) * .55 * uLinhas;
      au += vec3(.92, .95, 1.) * raio * uLinhas * .75;
      float f2 = floor(an * 92.), c2 = h1(vec3(f2, 8., 4.)), an2 = fract(c2 * 9. + uTempo * (.8 + c2 * .9)), i2 = .10 + an2 * 1.15;
      float r2 = smoothstep(.5, .08, abs(fract(an * 92.) - .5) * (1. + rs * 2.5)) * step(.52, c2) * smoothstep(i2, i2 + .03, rs) * smoothstep(i2 + .05 + .22 * an2 + .08 * c2, i2 + .04, rs) * smoothstep(1., .75, an2) * smoothstep(0., .12, an2);
      au += vec3(.95, 1., .97) * r2 * uRisco * .62; au = mix(au, vec3(.97, 1., .98), uNuvem * exp(-rs * rs * (15. + 9. * vn(vec3(an * 1.6, uTempo * 1.4, 3.)))));
      c = mix(c, au, uAur); }
      // close final: arena escura e desfocada
      if(uFinal > 0.){ vec3 fi = ar * vec3(.13, .13, .14) + vec3(.046, .054, .048) + vec3(.10, .11, .09) * crista(fbm(vec3(p.x * .7, p.y * 5., uTempo * .3)), 6.) * .35;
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
// as que fecham a bola
const molde = new THREE.Texture(); { const im = new Image(); im.onload = () => { molde.image = im; molde.needsUpdate = true; }; im.src = window.MOLDE_NASCE; } molde.minFilter = molde.magFilter = THREE.LinearFilter; molde.generateMipmaps = false;
const bolaT = { value: 0 }, nasceU = { uM: { value: molde }, uQ: { value: 0 }, uA: { value: 0 }, uF: { value: 0 }, uTempo: bolaT, uTr: { value: 0 } };
const nasce = new THREE.Mesh(new THREE.PlaneGeometry(2.28 * R, 2.28 * R), new THREE.ShaderMaterial({ uniforms: nasceU, transparent: true, depthWrite: false, depthTest: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D uM; uniform float uQ, uA, uF, uTempo, uTr; ${RUIDO}
    float qd(float i){ vec2 u = clamp(v, .004, .996); return texture2D(uM, vec2((mod(i, 5.) + u.x) / 5., 1. - (floor(i / 5.) + 1. - u.y) / 4.)).r; }
    void main(){ float i = floor(uQ), m = mix(qd(i), qd(min(19., i + 1.)), uQ - i), r = length(v - .5) * 2.28;
      vec3 c = mix(vec3(.95, .68, .98), vec3(1.), smoothstep(.30, .92, m)); float a = pow(min(1., m * mix(1.4, 1., smoothstep(4., 12., uQ))), 1.45) * uA, f = uF * (1. - smoothstep(.80, 1.02, r));
      // troca: os claros se abrem seguindo as mesmas faixas brancas da bola que está por trás
      if(uTr > 0.){ vec2 p = (v - .5) * 2.28; vec3 n = vec3(p, sqrt(max(0., 1. - r * r))); n.xy = mat2(.92, -.39, .39, .92) * n.xy; float g = atan(n.x, n.z + .35), dob = fbm(vec3(g * 1.3 - uTempo * 1.9, n.y * 2.4, uTempo * 0.342)), veu = fbm(vec3(g * .6 - uTempo * 2.6, n.y * 5. + dob * 1.2, 3.));
        float k = mix(-.02, .46, uTr); a *= pow(smoothstep(k, k + .28, veu), .7); }
      float t = a + f * (1. - a); if(t < .003) discard; gl_FragColor = vec4((lin(c) * a + lin(vec3(.13, .10, .42)) * f * (1. - a)) / t, t); }` })); nasce.position.set(-.036 * R, CENTRO, .05); nasce.scale.setScalar(1.0245); nasce.renderOrder = 6; cena.add(nasce);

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
const S = 2048, fx = x => ((x - 410) / 398 * .5 + .5) * S, fy = y => ((y - 410) / 398 * .5 + .5) * S, tom = (c, f) => c === 'r' ? `rgb(${Math.round(255 * f)},0,0)` : c === 'g' ? `rgb(0,${Math.round(255 * f)},0)` : `rgb(0,0,${Math.round(255 * f)})`;
const racho = pintar(S, S, g => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; let s = 11; const rn = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
  LIN.forEach(([p, ...cam]) => {
    // quebra cada reta em pedaços curtos e irregulares; a linha é a mesma para todas as camadas
    const l = [p[0]]; for(let i = 1; i < p.length; i++){ const a = p[i - 1], b = p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 21)); for(let k = 1; k <= n; k++) l.push(k < n || i < p.length - 1 ? [mix(a[0], b[0], k / n) + rn() * 2.6, mix(a[1], b[1], k / n) + rn() * 2.6] : b); }
    const nor = l.map((_, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], h = Math.hypot(dx, dy) || 1; let n = [dy / h, -dx / h]; if(Math.abs(dx) > Math.abs(dy) * .8 ? n[1] > 0 : n[0] > 0) n = [-n[0], -n[1]]; return n; });
    cam.forEach(([c, de, ate, f]) => { g.fillStyle = tom(c, f); g.beginPath(); const A = l.map((q, i) => { const o = de * (1 + rn() * .5); return [q[0] + nor[i][0] * o, q[1] + nor[i][1] * o]; }), B = l.map((q, i) => { const o = ate * (1 + rn() * .5); return [q[0] + nor[i][0] * o, q[1] + nor[i][1] * o]; }).reverse(); [...A, ...B].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x), fy(y))); g.closePath(); g.fill(); }); });
  LASCAS.forEach(([a, b, d, c, f]) => { g.fillStyle = tom(c, f * .5); g.beginPath(); [a, b, d].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x), fy(y))); g.closePath(); g.fill(); }); }, false);
const brilhoR = pintar(512, 512, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgb(17,17,17)';
  LIN.forEach(([p, ...cam]) => { if(cam.some(c => c[0] === 'g')) for(let w = 1; w <= 10; w++){ g.lineWidth = w * 2.6; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x) / 4, fy(y) / 4)); g.stroke(); } }); }, false);
// Distância de cada ponto até o centro andando pelas próprias rachaduras (vermelho) e afastamento da linha (verde)
const nos = []; const no = q => { let i = nos.findIndex(n => Math.hypot(n[0] - q[0], n[1] - q[1]) < 10); if(i < 0) i = nos.push([q[0], q[1], 1e9]) - 1; return i; };
const elos = LIN.flatMap(([l]) => l.slice(1).map((b, i) => { const a = l[i]; return [no(a), no(b), Math.hypot(b[0] - a[0], b[1] - a[1]), a, b]; }));
nos[no([383, 443])][2] = 0; for(let k = 0; k < nos.length; k++) elos.forEach(([a, b, d]) => { nos[b][2] = Math.min(nos[b][2], nos[a][2] + d); nos[a][2] = Math.min(nos[a][2], nos[b][2] + d); });
const longe = Math.max(...nos.map(n => n[2]));
const caminho = pintar(1024, 1024, g => { g.fillStyle = 'rgb(255,255,0)'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round';
  const pc = elos.flatMap(([i, j, d, a, b]) => { const n = Math.max(1, Math.ceil(d / 7)), A = nos[i][2], B = nos[j][2]; return Array.from({ length: n }, (_, k) => { const m = (k + .5) / n; return [mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[0], b[0], (k + 1) / n), mix(a[1], b[1], (k + 1) / n), Math.min(A + m * d, B + (1 - m) * d) / longe]; }); }).sort((a, b) => b[4] - a[4]);
  for(const m of [22, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1]){ g.lineWidth = m * 2 * 1024 / 796; pc.forEach(([x, y, u, v, d]) => { g.strokeStyle = `rgb(${Math.round(d * 255)},${Math.round(Math.min(1, m / 9) * 255)},0)`; g.beginPath(); g.moveTo(fx(x) / 2, fy(y) / 2); g.lineTo(fx(u) / 2, fy(v) / 2); g.stroke(); }); } }, false);
const alcance = pintar(512, 512, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.lineCap = g.lineJoin = 'round';
  for(let m = 120; m >= 2; m -= m > 30 ? 3 : 1){ g.strokeStyle = `rgb(${Math.round(m / 120 * 255)},0,0)`; g.lineWidth = m * 2 * 512 / 796; LIN.forEach(([p, ...cam]) => { if(!cam.some(c => c[0] === 'g')) return; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](fx(x) / 4, fy(y) / 4)); g.stroke(); }); } }, false);
const VQ = [0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.2], VC = [[[0.314, 0.133, 0.431], [0.361, 0.196, 0.549], [0.353, 0.204, 0.471], [0.306, 0.243, 0.51]], [[0.431, 0.196, 0.471], [0.549, 0.392, 0.706], [0.529, 0.306, 0.51], [0.353, 0.282, 0.49]], [[0.616, 0.337, 0.58], [0.565, 0.376, 0.643], [0.576, 0.341, 0.62], [0.463, 0.451, 0.667]], [[0.671, 0.286, 0.553], [0.596, 0.38, 0.675], [0.667, 0.686, 0.922], [0.576, 0.725, 0.871]], [[0.651, 0.435, 0.761], [0.686, 0.573, 0.941], [0.765, 0.882, 0.988], [0.659, 0.906, 0.973]], [[0.659, 0.549, 0.965], [0.667, 0.804, 0.98], [0.725, 0.961, 0.992], [0.745, 0.988, 0.988]], [[0.667, 0.729, 0.98], [0.647, 0.965, 0.992], [0.784, 0.988, 0.988], [0.745, 0.992, 0.988]], [[0.62, 0.831, 0.988], [0.678, 0.996, 0.992], [0.784, 0.992, 0.992], [0.714, 0.996, 0.961]], [[0.624, 0.992, 0.992], [0.686, 0.992, 0.992], [0.765, 0.992, 0.992], [0.663, 0.996, 0.871]], [[0.69, 0.992, 0.992], [0.714, 0.992, 0.992], [0.745, 0.996, 0.98], [0.706, 0.996, 0.871]], [[0.698, 0.992, 0.996], [0.725, 0.996, 0.992], [0.729, 0.996, 0.937], [0.749, 0.992, 0.769]], [[0.718, 0.992, 0.992], [0.667, 0.992, 0.918], [0.745, 0.992, 0.827], [0.871, 0.992, 0.757]], [[0.702, 0.988, 0.98], [0.659, 0.961, 0.816], [0.769, 0.988, 0.765], [0.757, 0.776, 0.596]], [[0.678, 0.894, 0.871], [0.706, 0.937, 0.796], [0.773, 0.914, 0.729], [0.737, 0.682, 0.541]], [[0.698, 0.839, 0.784], [0.714, 0.776, 0.698], [0.725, 0.69, 0.612], [0.62, 0.486, 0.482]], [[0.714, 0.765, 0.714], [0.71, 0.663, 0.659], [0.596, 0.514, 0.482], [0.443, 0.282, 0.365]], [[0.671, 0.6, 0.635], [0.573, 0.467, 0.498], [0.4, 0.286, 0.353], [0.243, 0.075, 0.192]]];       // cores do fundo dos véus: [instante] × [altura]
const tomU = { uTom: { value: new THREE.Vector3(1, 1, 1) }, uPe2: { value: new THREE.Vector3() } };
const BRX = [0, .6, .87, 1.0, 1.4, 1.75, 2.0, 2.2, 2.4], BRY = [0, .02, .085, .09, .075, .05, .05, .03, 0];
// do momento em que racha até o fim da revelação, o fundo são os quadros do próprio jogo, sem o Pokémon
const figura = src => { const x = new THREE.Texture(), im = new Image(); x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; im.src = src; espera.push(im.decode().then(() => { x.image = im; x.needsUpdate = true; renderer.initTexture(x); }).catch(() => {})); return x; }, espera = [];
const filmeU = { uR: { value: figura(window.FILME_RACHA) }, uV: { value: figura(window.FILME_REVELA) }, uD: { value: figura(window.FILME_DNA) }, uQ: { value: 162 }, uAsp: { value: 1.78 }, uLuz: { value: 1 } };
const filme = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: filmeU, depthTest: false, depthWrite: false, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D uR, uV, uD; uniform float uQ, uAsp, uLuz;
    vec3 peca(sampler2D a, vec2 u, float n, vec2 g, vec2 px){ vec2 c = vec2(mod(n, g.x), floor(n / g.x)), k = clamp(u, .5 / px, 1. - .5 / px); vec2 w = (c + vec2(k.x, 1. - k.y)) / g; return texture2D(a, vec2(w.x, 1. - w.y)).rgb; }
    vec3 cena(float q, vec2 u){ if(q < 175.5) return peca(uR, u, q - 162., vec2(4., 4.), vec2(640., 360.)); if(q < 181.5) return vec3(1.);
      q = min(q, 267.); vec3 c = peca(uV, u, q - 182., vec2(8., 11.), vec2(480., 270.)); if(q < 205.5) return c;
      vec2 d = (vec2(u.x * 648., (1. - u.y) * 364.) - vec2(240., 6.)) / 168.; vec2 e = min(d, 1. - d); float m = smoothstep(0., .1, min(e.x, e.y)); return m > 0. ? mix(c, peca(uD, vec2(d.x, 1. - d.y), q - 206., vec2(8., 8.), vec2(168.)), m) : c; }
    void main(){ vec2 u = vec2(.5 + (v.x - .5) * min(1., uAsp / 1.7802), v.y); float a = floor(uQ), f = uQ - a; if(a > 169.5 && a < 175.5) f = 0.;
      vec3 c = cena(a, u); if(f > .01) c = mix(c, cena(a + 1., u), f); c *= uLuz; gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 1.); }` }));
filme.renderOrder = 3; filme.frustumCulled = false; filme.visible = false; cena.add(filme);
const quadros = new THREE.Texture(); { const im = new Image(); im.onload = () => { quadros.image = im; quadros.needsUpdate = true; }; im.src = window.QUADROS_BOLA; } quadros.minFilter = quadros.magFilter = THREE.LinearFilter; quadros.generateMipmaps = false;
// graus que a bola gira de um quadro para o outro: serve para rodar liso entre dois quadros
const GRAUS = [1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 2.9, 7.42, 10.75, 11.5, 12.75, 13.88, 14.0, 13.88, 13.62, 13.12, 12.75, 12.88, 12.5, 11.62, 11.12, 11.62, 11.75, 10.25, 10.0, 11.5, 12.25, 12.0, 11.38, 11.0, 11.38, 12.0, 11.12, 9.38, 9.62, 10.62, 10.75, 9.75, 7.38, 5.88, 6.25, 7.12, 7.25, 6.38, 5.38, 5.12, 5.38, 5.25, 4.75, 4.62, 5.0, 5.38, 5.0];
const bolaU = { ...tomU, uVale: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, uTempo: { value: 0 }, uA: { value: 0 }, uCor: { value: new THREE.Color() }, uPedra: { value: 0 }, uRacha: { value: 0 }, uCalor: { value: 0 }, uRes: { value: 1 }, uBr: { value: 0 }, uQd: { value: quadros }, uQn: { value: 0 }, uOm: { value: 0 }, uVid: { value: 0 }, uFx: { value: 0 }, uBase: { value: .72 }, uMapa: { value: racho }, uBrilho: { value: brilhoR }, uCaminho: { value: caminho }, uAlcance: { value: alcance }, uAbre: { value: 0 }, uEngole: { value: 0 } };
const bola = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.8, R * 2.8), new THREE.ShaderMaterial({ uniforms: bolaU, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform sampler2D uQd; uniform float uQn, uOm, uVid; uniform float uTempo, uA, uPedra, uRacha, uCalor, uRes, uBase, uBr, uFx; uniform vec3 uCor, uVale[4], uTom, uPe2; uniform float uAbre, uEngole; uniform sampler2D uMapa, uBrilho, uCaminho, uAlcance; ${RUIDO}
    vec3 qd(float i, vec2 p){ vec2 u = clamp(p / 2.28 + .5, .004, .996); i = min(i, 56.); return texture2D(uQd, vec2((mod(i, 8.) + u.x) / 8., 1. - (floor(i / 8.) + 1. - u.y) / 8.)).rgb; }
    vec2 rola(vec2 p, float a){ float r2 = dot(p, p); if(r2 > .97) return p; vec2 q = vec2(.92 * p.x + .39 * p.y, .92 * p.y - .39 * p.x); float z = sqrt(1. - r2), c = cos(a), sn = sin(a); float x = q.x * c + z * sn, zz = z * c - q.x * sn; if(zz < 0.) return p; q.x = x; return vec2(.92 * q.x - .39 * q.y, .92 * q.y + .39 * q.x); }
    vec3 filme(vec2 p){ float i = floor(uQn), f = uQn - i, w = uOm * smoothstep(.985, .80, length(p)) * smoothstep(-.80, -.45, p.y); return mix(qd(i, rola(p, -f * w)), qd(i + 1., rola(p, (1. - f) * w)), f); }
    void main(){
      vec2 p = v; float r = length(p); if(r > 1.4) discard; if(uPedra < 1. && r > .9) r *= 1. + (1. - uPedra) * (1. - uVid) * .022 * (vn(vec3((p.x * .92 + p.y * .39) * 1.6 - uTempo * 2.6, (p.y * .92 - p.x * .39) * 15., 21.)) - .5); float px = fwidth(r) * 1.2, base = -uBase + .11 * pow(abs(p.x), 6.);
      float dentro = smoothstep(1. + px, 1. - px, r) * smoothstep(base - px, base + px, p.y);
      vec3 n = vec3(p, sqrt(max(0., 1. - r * r)));
      // energia: véus finos e inclinados correndo em volta da bola
      vec3 q = n; q.xy = mat2(.92, -.39, .39, .92) * q.xy; float g = atan(q.x, q.z + .35);
      float dob = fbm(vec3(g * 1.3 - uTempo * 1.9, q.y * 2.4, uTempo * 0.342));
      float veu = fbm(vec3(g * .6 - uTempo * 2.6, q.y * 5. + dob * 1.2, 3.)), fino = crista(vn(vec3(g * .7 - uTempo * 2.1, q.y * 2.6 + dob * 1.5, 8.)), 16.) * smoothstep(.35, .7, vn(vec3(g * 1.6 - uTempo * 2., q.y * 2., 30.)));
      float largo = smoothstep(.42 - uBr, .72 - uBr * 2.6, veu), borda = pow(1. - n.z, 2.);
      float al4 = clamp((.85 - p.y) * 2.58 - .5, 0., 3.); vec3 va = mix(mix(mix(uVale[0], uVale[1], clamp(al4, 0., 1.)), uVale[2], clamp(al4 - 1., 0., 1.)), uVale[3], clamp(al4 - 2., 0., 1.));
      vec3 en = va * mix(.93, 1.07, smoothstep(.3, .65, dob)); en = mix(en, vec3(1.), pow(largo, .7) * .96); en = mix(en, vec3(1.), fino * .7); en = mix(en, vec3(1.), borda * .35);
      // pedra: lilás-acinzentada, clara em cima, amarronzada embaixo
      float luz = smoothstep(-.62, .95, n.y * .95 - n.x * .16 + n.z * .10 - .06);
      vec3 pe = mix(vec3(.27, .19, .21), vec3(.60, .50, .57), luz); pe = mix(pe, vec3(.74, .65, .74), smoothstep(.62, 1., luz) * .8); pe *= .93 + .14 * fbm(vec3(p * vec2(1.6, 3.2), 5.)); pe = mix(pe, vec3(.36, .25, .36), borda * .55);
      vec3 ouro = mix(vec3(1., .80, .90), vec3(1., .78, .42), smoothstep(-.35, .3, p.x));
      pe = pe * uTom + uPe2 * (1. - luz); pe += (vec3(.84, .68, .78) * largo * .36 + ouro * fino * .85) * uRes + vec3(1., .88, .98) * pow(largo, .7) * uFx;
      vec3 c = mix(en, pe, uPedra);
      c = mix(c, vec3(.13, .03, .12), smoothstep(-.55, -.98, p.y) * smoothstep(0., .5, uPedra) * .85 * smoothstep(.75, .95, uBase));
      c = mix(c, vec3(0.), uVid);
      // reflexos parados: uma estrela suave à direita e um risco à esquerda
      vec2 e = p - vec2(.70, .21), f = p - vec2(-.36, .66); e = mat2(.97, -.24, .24, .97) * e; f = mat2(.95, -.3, .3, .95) * f;
      float gl = exp(-abs(e.y) * 34. - abs(e.x) * 5.) + .7 * exp(-abs(e.x + e.y * .9) * 34. - abs(e.y) * 7.) + .5 * exp(-dot(e, e) * 60.);
      c += (vec3(1., .88, .62) * gl * .62 + vec3(1., .86, .95) * exp(-abs(f.y) * 26. - abs(f.x) * 5.) * .34) * smoothstep(.5, 1., uPedra) * (1. - uVid);
      if(uVid > 0.) c += filme(p) * uVid;
      // rachaduras: vão escuro, borda em brasa que clareia, brilho em volta
      if(uRacha > 0.){ vec2 cm = texture2D(uCaminho, p * .5 + .5).rg; float idade = uRacha - cm.r, abre = uAbre, dl = texture2D(uAlcance, p * .5 + .5).r * 120. * (1. + .16 * (vn(vec3(p * 7., 2.)) - .5));
      float cresce = smoothstep(0., .02, idade) * smoothstep(abre * 1.15 + .24, abre * 1.15 + .08, cm.g);
      vec3 m = min(vec3(1.), texture2D(uMapa, p * .5 + .5).rgb) * cresce; float hal = min(1., texture2D(uBrilho, p * .5 + .5).r) * smoothstep(0., .02, idade);
      vec3 brasa = mix(vec3(1., .40, .20), vec3(1., .80, .54), uCalor);
      c = mix(c, vec3(.25, .17, .19), m.r); c = mix(c, mix(vec3(.66, .56, .60), vec3(.88, .82, .84), smoothstep(.8, .98, p.x)), m.b * .92); c += brasa * hal * (.09 + uCalor * .26); c = mix(c, brasa * (1. + uCalor * .22), m.g);
      // a luz sobe pelas frestas, alarga e por fim engole as placas
      float larg = uCalor * uCalor * 5.5 * (.55 + .9 * vn(vec3(p * 4.5, 6.))) + uEngole * uEngole * 20.;
      c += vec3(1., .52, .20) * exp(-max(0., dl - larg) / (3. + uCalor * 9. + uEngole * 12.)) * (uCalor * .55 + uEngole * .5);
      c = mix(c, vec3(1., .95, .80), smoothstep(larg + 1.5, larg - 1.5, dl) * smoothstep(.15, .5, uCalor));
      }
      // véus que escapam da silhueta
      float fora = smoothstep(1.17, 1.03, r) * smoothstep(.99, 1.01, r) * smoothstep(base, base + .1, p.y);
      vec2 k = mat2(.92, -.39, .39, .92) * p; k.y += .10 * k.x * k.x;
      float fi = crista(fbm(vec3(k.x * .8 - uTempo * 2.6, k.y * 4.2, 12.)), 7.) * smoothstep(.35, .6, vn(vec3(k.x * 1.2 - uTempo * 2.6, k.y * 2., 40.))) * fora * mix(1.3, .25 * uRes, uPedra);
      vec3 cf = mix(mix(uCor, vec3(1.), .6), vec3(.80, .60, .74), uPedra), ch = mix(uCor, vec3(1.), .35);
      float halo = exp(-max(0., r - 1.) * 9.) * smoothstep(1.38, 1.1, r) * (1. - uPedra) * .08 * smoothstep(base - .05, base + .1, p.y);
      vec3 pre = lin(c) * dentro + (lin(cf) * fi * 1.2 + lin(ch) * halo * .5) * (1. - dentro); float al = max(dentro, fi * .5 * (1. - dentro));
      if(uVid > 0.){ vec3 fo = filme(p) * smoothstep(1.13, 1.09, r); pre = mix(pre, lin(fo), uVid); al = mix(al, max(dentro, max(fo.r, max(fo.g, fo.b))), uVid); }
      gl_FragColor = vec4(pre, al) * uA; }` })); bola.position.set(0, CENTRO, .05); bola.renderOrder = 5; cena.add(bola);

// ---------- explosão: as placas se soltam pelas rachaduras e voam, com a luz saindo do meio ----------
const arco = (a, b) => { let u = Math.atan2(a[1] - 410, a[0] - 410), v = Math.atan2(b[1] - 410, b[0] - 410); if(v - u > Math.PI) v -= 6.2832; if(u - v > Math.PI) v += 6.2832; const n = Math.max(2, Math.ceil(Math.abs(v - u) / .09)); return Array.from({ length: n + 1 }, (_, i) => { const k = mix(u, v, i / n); return [410 + Math.cos(k) * 398, 410 + Math.sin(k) * 398]; }); };
const PA = [72, 170], PB = [120, 244], PC = [290, 256], PD = [360, 354], PE_ = [383, 443], PK = [158, 518], PL = [570, 528], PJ = [708, 460], PM = [774, 468], PF = [390, 94], PG = [472, 104], PI_ = [444, 112], PH = [512, 125], PQ = [122, 577], PR = [634, 254], TE = [164, 96], TD = [656, 96], TC = [514, 28], LD = [790, 262], BE = [138, 697], BD = [682, 697];
const PLACAS = [[PB, PC, PD, PE_, PK, [124, 432], [113, 340]], [PF, PI_, [398, 215], PD, PC, [345, 150]], [PA, PB, PC, [345, 150], PF, [292, 68], TE, ...arco(TE, PA)], [TE, [240, 69], [340, 82], PF, PI_, PG, TC, ...arco(TC, TE)], [PG, TC, ...arco(TC, TD), [595, 94], PH],
  [PD, [398, 215], PI_, PG, PH, [600, 206], PR, [690, 372], PJ, PL, PE_], [PH, [595, 94], TD, ...arco(TD, LD), [801, 320], PM, PJ, [690, 372], PR, [600, 206]], [PE_, PL, [512, 645], [482, 697], [176, 697], PQ, PK], [PL, PJ, PM, [742, 628], [716, 690], [482, 697], [512, 645]], [PA, PB, [113, 340], [124, 432], PK, PQ, [56, 602], ...arco([56, 602], PA)], [PQ, [56, 602], ...arco([56, 602], BE), [176, 697]], [PM, [801, 320], ...arco([801, 320], BD), [716, 690], [742, 628]]];
const placaU = { ...tomU, uAlcance: { value: alcance }, uS: { value: 0 }, uFim: { value: 0 }, uEngole: bolaU.uEngole, uCalor: bolaU.uCalor }, placas = new THREE.Group(); placas.position.set(0, CENTRO, .06); cena.add(placas);
PLACAS.forEach((l, i) => { const u = l.map(([x, y]) => new THREE.Vector2((x - 410) / 398, (410 - y) / 398)), cx = u.reduce((a, q) => a + q.x, 0) / u.length, cy = u.reduce((a, q) => a + q.y, 0) / u.length, z = Math.sqrt(Math.max(.05, 1 - cx * cx - cy * cy));
  // casca esférica: cada triângulo é dividido e encurvado; a borda ganha parede para dentro
  const sg = new THREE.ShapeGeometry(new THREE.Shape(u)), sp = sg.attributes.position, tri = [], O = [], S = [], sub = (a, b, d, n) => { if(!n){ tri.push(a, b, d); return; } const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bd = [(b[0] + d[0]) / 2, (b[1] + d[1]) / 2], da = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2]; sub(a, ab, da, n - 1); sub(ab, b, bd, n - 1); sub(da, bd, d, n - 1); sub(ab, bd, da, n - 1); };
  for(let k = 0; k < sg.index.count; k += 3) sub(...[0, 1, 2].map(o => [sp.getX(sg.index.getX(k + o)), sp.getY(sg.index.getX(k + o))]), 3);
  tri.forEach(q => { O.push(...q); S.push(0); });
  const fio = []; u.forEach((a, k) => { const b = u[(k + 1) % u.length]; for(let q = 0; q < 6; q++) fio.push([mix(a.x, b.x, q / 6), mix(a.y, b.y, q / 6)]); }); fio.forEach((a, k) => { const b = fio[(k + 1) % fio.length]; [[a, 0], [b, 0], [a, 1], [b, 0], [b, 1], [a, 1]].forEach(([q, f]) => { O.push(...q); S.push(f + 1); }); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(S.length * 3), 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(O, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { ...placaU, uC: { value: new THREE.Vector3(cx, cy, z) } }, vertexShader: `attribute vec2 aO; attribute float aS; uniform vec3 uC; uniform float uS; varying vec2 p; varying float vS; varying vec3 vN; void main(){ p = aO; vS = aS; float cv = smoothstep(0., .25, uS); vec3 q = vec3(aO, sqrt(1.32 - min(1.02, dot(aO, aO))) - .15); vN = normalMatrix * vec3(aO, sqrt(max(.02, 1. - dot(aO, aO)))); vec3 w = q * (1. - step(1.5, aS) * (.02 + .07 * cv)); w -= uC; w.z = w.z * cv - step(1.5, aS) * .02 * (1. - cv); gl_Position = projectionMatrix * modelViewMatrix * vec4(w * ${R.toFixed(2)}, 1.); }`,
    fragmentShader: `varying vec2 p; varying float vS; varying vec3 vN; uniform sampler2D uAlcance; uniform float uS, uEngole, uCalor, uFim; uniform vec3 uTom, uPe2; ${RUIDO}
      void main(){ float r2 = min(.98, dot(p, p)); vec3 n = mix(vec3(p, sqrt(1. - r2)), normalize(vN), smoothstep(0., .3, uS)); float luz = smoothstep(-.62, .95, n.y * .95 - n.x * .16 + n.z * .10 - .06);
        vec3 c = mix(vec3(.27, .19, .21), vec3(.60, .50, .57), luz); c = mix(c, vec3(.74, .65, .74), smoothstep(.62, 1., luz) * .8); c *= .93 + .14 * fbm(vec3(p * vec2(1.6, 3.2), 5.)); c = mix(c, vec3(.36, .25, .36), pow(1. - clamp(n.z, 0., 1.), 2.) * .55); c = c * uTom + uPe2 * (1. - luz); c = mix(c, vec3(.75, .62, .67), min(1., uS * 2.) * .5);
        float dl = texture2D(uAlcance, p * .5 + .5).r * 120. * (1. + .16 * (vn(vec3(p * 7., 2.)) - .5)), larg = uCalor * uCalor * 5.5 * (.55 + .9 * vn(vec3(p * 4.5, 6.))) + uEngole * uEngole * 20. * (1. - min(1., uS * 3.) * .6) + uS * 6. + uFim * 150.;
        // a luz do meio dobra em volta da borda: branco, dourado, e a pedra continua inteira
        float d = max(0., dl - larg), bo = smoothstep(.99, .84, sqrt(r2)); c = mix(c, mix(vec3(.98, .66, .34), vec3(1., .82, .62), smoothstep(.1, .5, uS)), exp(-d / (10. + uS * 20.)) * .85 * bo); c = mix(c, vec3(1., .90, .62), exp(-d / (4. + uS * 13.)) * bo); c = mix(c, vec3(1., .98, .93), smoothstep(larg + 2., larg - 2., dl) * bo);
        float par = smoothstep(.02, .3, vS); c = mix(c, mix(vec3(.90, .80, .76), vec3(1., .985, .94), clamp(smoothstep(.03, .22, uS) + exp(-d / 14.), 0., 1.)), par); c = mix(c, vec3(1., .98, .93), smoothstep(.10, .9, uFim));
        gl_FragColor = vec4(lin(c), 1.); }` })); m.renderOrder = 5.5; m.frustumCulled = false; m.position.set(cx * R, cy * R, 0);
  const h = Math.hypot(cx, cy) || 1; m.userData = { c: [cx * R, cy * R], v: [cx * .85 + cx / h * .32, cy * .85 + cy / h * .32, .5 + z * 1.75], e: new THREE.Vector3(-cy, cx, (i % 3 - 1) * .5).normalize(), g: -[.16, .6, .3, .55, .5, .2, .4, .16, .3, .45, .55, .45][i % 12], f: [1, 1.12, .95, 1.08, 1.12, 1, .95, 1.05, 1.1, .95, 1.1, 1][i % 12], j: [.85, 1, 1, 1, 1, .95, 1, .5, .85, .9, .9, .9][i % 12] }; placas.add(m); });
const miolo = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uS: placaU.uS, uFim: { value: 0 }, uEnt: { value: 0 } }, vertexShader: `varying vec2 p; void main(){ p = position.xy / ${R.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 p; uniform float uS, uEnt, uFim; ${RUIDO}
    void main(){ float r = length(p), a = atan(p.y, p.x); vec2 q = p / max(r, .001); float rai = clamp(.42 + .30 * sin(a * 2. + 1.3) + .18 * sin(a * 5. + 2.6) + .14 * sin(a * 11. + .4), 0., 1.), ate = .90 + uS * (.25 + 1.5 * smoothstep(.25, .9, rai)) + uFim * 3.2;
      float b = smoothstep(ate + .02 + uS * .25, ate - .03 - uS * .5, r), o = exp(-max(0., r - ate) * (5. - uS * 2.6)) * (.25 + uS * .75);
      float vio = smoothstep(.55, .85, vn(vec3(p.x * .35 + uS, p.y * 7., 20.))) * smoothstep(.9, 1.3, r) * smoothstep(3.4, 1.4, r) * uS;
      b *= smoothstep(-.76 - uS * 4., -.71 - uS * 4., p.y); vec3 c = vec3(1., .985, .94) * b + (vec3(1., .60, .20) * o * .7 + vec3(.45, .16, .62) * vio * .6) * (1. - b); gl_FragColor = vec4(c, b) * uEnt; }` })); miolo.position.set(0, CENTRO, 0); miolo.renderOrder = 5; miolo.frustumCulled = false; miolo.onBeforeRender = q => q.clearDepth(); cena.add(miolo);
const VOO = .38, VX = [0, .06, .20, .45, .68, .85, 1], VY = [0, .05, .33, .52, .78, 1.12, 1.6], voo = k => curva1(k, VX, VY);
function soltar(k){ const vis = k > 0; placas.visible = miolo.visible = vis; if(!vis) return; placaU.uS.value = Math.min(1, voo(k)); placaU.uFim.value = miolo.material.uniforms.uFim.value = faixa(k, .55, 1) ** 1.8;
  placas.children.forEach(m => { const { c, v, e, g, f, j } = m.userData, d = voo(k) * f, w = d * j; m.position.set(c[0] + v[0] * w, c[1] + v[1] * w, v[2] * d); m.quaternion.setFromAxisAngle(e, g * d); }); }
// lascas claras que saltam das frestas no estouro, e pedaços de pedra que ainda atravessam o branco
const cascos = new THREE.InstancedMesh(gc(), new THREE.MeshBasicMaterial({ color: 0xfff4e6, depthTest: false, transparent: true, side: THREE.DoubleSide }), 34); cascos.renderOrder = 5.7; cascos.frustumCulled = false; cena.add(cascos);
const blocos = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8a7f8c, flatShading: true, depthTest: false, transparent: true }), 18); blocos.renderOrder = 10; blocos.frustumCulled = false; cena.add(blocos);
function gc(){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.8, 0, .45, -.55, 0, .1, 1, 0], 3)); return g; }
const rs = (n => () => (n = n * 16807 % 2147483647) / 2147483647)(77), entre = (a, b) => a + rs() * (b - a);
const dadosC = Array.from({ length: 34 }, (_, i) => ({ a: entre(-.5, 3.64), r: entre(.80, 1.04), v: entre(.75, 1.7), z: entre(.1, 1.2), e: entre(.06, .15) * (i % 4 ? 1 : 1.7), g: entre(-7, 7), w: entre(.35, .8) }));
const dadosB = Array.from({ length: 18 }, (_, i) => { const l = i % 2 ? 0 : Math.PI, p = rs(); return { a: l + entre(-.85, .85), r: entre(1.35, 2.1), v: entre(2.6, 4.6), e: p * p * .24 + .05, g: entre(-6, 6) }; });
function moverCacos(k, s){ cascos.visible = k > 0; if(k > 0){ const d = voo(k); dadosC.forEach((p, i) => { const q = p.r + p.v * d; mat4.compose(v3.set(Math.cos(p.a) * q * R, CENTRO + Math.sin(p.a) * q * R, p.z * d), qt.setFromEuler(eu.set(p.g * d * .8, p.g * d * .6 + i, p.g * d + i)), es.set(p.e * p.w, p.e, p.e).multiplyScalar(Math.min(1, k * 9))); cascos.setMatrixAt(i, mat4); }); cascos.instanceMatrix.needsUpdate = true; }
  blocos.visible = s > 0 && s < 1; if(blocos.visible){ blocos.material.opacity = 1 - suave(faixa(s, .3, .95)); dadosB.forEach((p, i) => { const q = p.r + p.v * s * .42; mat4.compose(v3.set(Math.cos(p.a) * q, CENTRO + Math.sin(p.a) * q * .8, .5), qt.setFromEuler(eu.set(p.g * s * .5 + i, p.g * s * .4, i)), es.set(p.e * (.7 + i % 3 * .3), p.e * (1.1 - i % 4 * .15), p.e * .6)); blocos.setMatrixAt(i, mat4); }); blocos.instanceMatrix.needsUpdate = true; } }

// ---------- feixes dourados atrás da bola ----------
const raios = new THREE.Group(); raios.position.set(0, CENTRO, -.2); cena.add(raios);
[122, 104, 84, 74, 66, 36, 27, 17, 3, 150, 161, 196].forEach((g, i) => { const w = .085 + (i * 7 % 5) * .03, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -w * .55, 0, 0, w * .55, 0, 5.5, -w * 1.7, 0, 5.5, w * 1.7, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 1], 2)); geo.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 v; uniform float uA; void main(){ float b = smoothstep(0., .3, v.y) * smoothstep(1., .7, v.y); float d = smoothstep(1., .2, v.x); gl_FragColor = vec4(mix(vec3(1., .44, .12), vec3(1.75, 1.25, .46), b * d) * b * d * uA, 1.); }` })); m.rotation.z = g * Math.PI / 180; m.renderOrder = 2; m.userData.f = i * 1.7; raios.add(m); });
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
const pedras = new THREE.InstancedMesh(gp, new THREE.MeshLambertMaterial({ color: 0xcdb8b4, flatShading: true, depthTest: false, transparent: true }), NP); pedras.renderOrder = 6; pedras.frustumCulled = false; cena.add(pedras);
const dadosP = Array.from({ length: NP }, (_, i) => { const a = i % 3 ? sorte(-.35, 3.5) : sorte(.2, 2.9), r = i % 4 ? sorte(.96, 1.06) : sorte(.3, .95); return { x: Math.cos(a) * r * R, y: Math.max(-CHAO, Math.sin(a) * r) * R, vx: Math.cos(a) * sorte(.5, 1.7), vy: Math.sin(a) * sorte(.5, 1.5) + sorte(.2, .9), e: sorte(.018, .062) * (i % 9 ? 1 : 1.5), g: sorte(-7, 7), d: Math.random() ** 1.5 * .7 }; }), mat4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), es = new THREE.Vector3();
function moverPedras(t, k){ pedras.visible = k > 0 && t < T.branco2 + .5; if(!pedras.visible) return; const imp = Math.max(0, k - (SOLTA - RACHA)) * 1.3; dadosP.forEach((p, i) => { const s = Math.max(0, k - p.d), z = s > 0 ? p.e : 0, m = s + imp * 3; mat4.compose(v3.set(p.x + p.vx * m, CENTRO + p.y + p.vy * m - 1.1 * m * m, .2), qt.setFromEuler(eu.set(p.g * s, p.g * .7 * s + i, i)), es.setScalar(z)); pedras.setMatrixAt(i, mat4); }); pedras.instanceMatrix.needsUpdate = true; }

// ---------- pontos de luz: posição calculada pelo tempo, então dá para avançar e voltar ----------
function pontos(n, gera, frag, vert, ordem){ const a = { position: [], aV: [], aR: [] }; for(let i = 0; i < n; i++){ const [x, y, z, vx, vy, vz] = gera(i); a.position.push(x, y, z); a.aV.push(vx, vy, vz); a.aR.push(Math.random(), Math.random(), Math.random()); }
  const g = new THREE.BufferGeometry(); Object.entries(a).forEach(([k, d]) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, 3)));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uH: { value: 450 } }, vertexShader: `attribute vec3 aV, aR; uniform float uT, uH; varying vec3 vR; varying float vB, vE; void main(){ vE = 0.; vR = aR; vB = 1.; vec3 p; float tam; ${vert} vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, tam * uH / -mv.z); }`, fragmentShader: `uniform float uA, uT; varying vec3 vR; varying float vB, vE; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; vec3 c; float a; ${frag} gl_FragColor = vec4(c * a * uA * vB, 1.); }` })); m.frustumCulled = false; m.renderOrder = ordem; cena.add(m); return m; }
const lascas = pontos(130, () => { const a = sorte(-.4, 3.55), r = R * sorte(.7, 1.05); return [Math.cos(a) * r, CENTRO + Math.max(-CHAO * R, Math.sin(a) * r), .3, Math.cos(a) * sorte(.6, 2.8), Math.sin(a) * sorte(.6, 2.4) + .5, sorte(-.4, .4)]; }, `float g = vR.x * 6.28; q = mat2(cos(g), sin(g), -sin(g), cos(g)) * q; float l = vR.y > .45 ? 3.6 : 1.; r = length(q * vec2(1., l)) * 2.; c = mix(vec3(1., .95, .75), vec3(.95, .85, .10), step(.45, vR.y)); a = smoothstep(1., .55, r);`, `float s = uT - aR.x * .7; vB = step(0., s) * smoothstep(.75, .25, s); s = max(0., s); p = position + aV * s + vec3(0., -.7, 0.) * s * s; tam = .04 + aR.z * .04;`, 7);
const neve = pontos(430, () => [sorte(-3.4, 3.4), sorte(-2.4, 2.6), sorte(-1.6, 1.9), 0, 0, 0], `q.y *= 1. + vR.z * .5; r = length(q) * 2.; c = mix(vec3(1.), vec3(.86, 1., .90), vR.x); a = smoothstep(1., .62, r) * (.35 + .65 * vR.y);`, `p = position; vec2 d = normalize(position.xy - vec2(0., -.3) + .001); p.xy += d * (1. - exp(-uT * 1.5)) * (.6 + aR.x * 1.3) + vec2(sin(uT * 1.3 + aR.y * 9.) * .08, uT * (.03 + .10 * aR.z)); tam = .022 + pow(aR.y, 3.) * .075; vB = smoothstep(0., .15, uT);`, 6);
const flutua = pontos(46, () => [sorte(-3.1, 3.1), sorte(-1.75, 1.55), sorte(-.8, 1.2), sorte(-.10, .10), sorte(-.06, .14), 0], `c = vec3(1.); float ci = fract(uT * (.35 + vR.x * .3) + vR.y); a = (smoothstep(.34, .10, r) + smoothstep(1., 0., r) * .35) * sin(ci * 3.1416) * (.5 + .5 * vR.z);`, `p = position + aV * uT; tam = .035 + aR.z * aR.z * aR.z * aR.z * .15;`, 6);
const glitter = pontos(120, () => [sorte(-3.2, 3.2), sorte(-2.2, 2), sorte(-1.5, 1.8), sorte(-.12, .12), sorte(.03, .2), 0], `c = vR.x < .25 ? vec3(.55, 1., .45) : vR.x < .5 ? vec3(1., .45, .95) : vec3(1., 1., .92); a = smoothstep(1., .1, r) * (.5 + .5 * sin(uT * 7. + vR.y * 30.));`, `p = position + aV * uT; tam = .02 + aR.z * aR.z * .045;`, 6);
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
const simU = { uMapa: { value: simTex }, uBorda: { value: bordaTex }, uDes: { value: 0 }, uAzul: { value: 0 }, uLuz: { value: 0 } };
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
    fragmentShader: `varying vec2 v; varying vec3 vN, vT, vB, vP; varying float vL; uniform sampler2D uMapa, uBorda; uniform float uDes, uAzul, uLuz; ${RUIDO}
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
        vec3 k = texture2D(uMapa, v).rgb, c = k * mix(vec3(.62, .46, .84), vec3(1.10), smoothstep(-.02, .56, dif)); c += k * contra * .22 + vec3(1.) * esp * .55;
        float frente = smoothstep(12.5, 8.5, d), perfil = smoothstep(.42, .22, nv); c = mix(c, vec3(1., .985, 1.), mix(perfil, frente, smoothstep(.45, .75, face)) * .96);
        c = mix(c, vec3(1.), uDes > 0. ? smoothstep(.10, .0, vivo) * .85 : 0.);
        float claro = dot(c, vec3(.33)); c = mix(c, mix(vec3(.02, .22, .88), vec3(.10, .80, .90), smoothstep(.62, .85, v.y)) * (.55 + claro * .6), uAzul * smoothstep(.62, .40, v.x));
        c = mix(c, vec3(1.), max(uLuz, smoothstep(0., .22, uDes) * exp(-dot((v - vec2(.13, .44)) * vec2(1., 1.18), (v - vec2(.13, .44)) * vec2(1., 1.18)) * 70.)));
        gl_FragColor = vec4(c * .97 * a, a); }` })); m.renderOrder = 8; m.frustumCulled = false; m.onBeforeRender = r => r.clearDepth(); return m; })();
const simb = new THREE.Group(); simb.position.copy(SIMB); simb.add(dna); dna.add(brilhos); cena.add(simb);
const estouro = estrela.clone(); estouro.material = estrela.material.clone(); estouro.renderOrder = 9; estouro.position.set(0, 0, .3); simb.add(estouro);
const redemoinho = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uG: { value: 0 } }, vertexShader: `varying vec2 v; void main(){ v = (uv - .5) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 v; uniform float uA, uG; ${RUIDO} void main(){ float r = length(v), a = atan(v.y, v.x); float s = pow(max(0., sin(a * 2. + r * 7. - uG)), 5.) * smoothstep(1., .1, r) * smoothstep(0., .12, r); gl_FragColor = vec4(vec3(.93, 1., .96) * (s * .75 + exp(-r * r * 30.) * .8) * uA, 1.); }` })); redemoinho.renderOrder = 8; simb.add(redemoinho);

// ---------- quadro no instante t (t < 0: parado) ----------
const ROSA = cor('#d6a2e3'), CIANO = cor('#92f0f4'), AGUA = cor('#87e5ce'), CINZA = cor('#c4c9c0'), CS = [ROSA, CIANO, AGUA, CINZA].map(sr), tmp = new THREE.Color();
const PARADO = [5.6, -.12, 0], clarao = palco.querySelector('.flash');
const VQL = VQ.map((q, i) => [q, VC[i].flat()]);
const MIOLO = [[224, [1, .98, .99]], [234, [.97, .90, .95]], [243, [.93, .74, .83]], [253, [.88, .57, .74]], [264, [.83, .47, .81]], [272, [.72, .42, .80]], [284, [.52, .40, .72]], [300, [.44, .36, .64]]];
// a pedra escurece um pouco ao esfriar e depois esquenta com a luz de dentro
const TOM = [[100, [1.08, 1.10, 1.06, 0, 0, 0]], [111, [1.0, 1.01, .99, 0, 0, 0]], [118, [.86, .87, .87, 0, 0, 0]], [130, [.86, .88, .88, 0, 0, 0]], [142, [1.08, 1.06, 1.0, .05, .025, .02]], [150, [1.19, 1.17, 1.10, .075, .04, .037]], [157, [1.35, 1.31, 1.23, .125, .08, .078]]];
// giro da esfera: nasce devagar, ganha velocidade aos poucos e só então segue no ritmo cheio (ângulo = velocidade somada no tempo)
const GIRO = [[0, .20], [.55, .20], [.85, .34], [1.15, .80], [1.45, 1.30], [1.75, 1.55], [2.02, 1.50], [2.35, 1.0], [7, 1.0]], GX = GIRO.map(k => k[0]), GY = GIRO.map(k => k[1]), SOMA = (() => { const v = [0]; for(let i = 0; i < 840; i++) v.push(v[i] + curva1((i + .5) / 120, GX, GY) / 120); return v; })();
const fase = r => { const x = Math.max(0, Math.min(839.99, r * 120)), i = Math.floor(x); return SOMA[i] + (SOMA[i + 1] - SOMA[i]) * (x - i); };
let escondidos = [];
function desenhar(real, megaParada, agora){
  if(real > 0) real *= RITMO; const t = real < 0 ? real : tempo(real);
  for(const o of escondidos) o.visible = true; escondidos = [];
  const on = t >= 0, mega = on ? t >= T.branco : megaParada, U = fundoU;
  // câmera: [distância, altura do centro da tela, desvio lateral]
  let c = PARADO; if(on) c = t < T.racha ? chaves(t, [[0, [5.32, -.28, 0]], [.5, [5.2, -.29, 0]], [T.racha, [5.2, -.29, 0]]])
    : t < T.branco ? [mix(mix(5.2, 4.85, suave(faixa(real, RACHA + .1, RACHA + .5))), 4.7, suave(faixa(real, RACHA + .4, SOLTA))), -.28, 0] : t < T.corte ? curva(t, [[T.branco, [3.85, -.28, 0]], [3.75, [4.15, -.2, 0]], [4.1, [4.6, 0, 0]], [4.5, [6.7, .55, 0]], [5.2, [7.5, .72, 0]], [6.17, [7.9, .8, 0]]]) : chaves(t, [[T.corte, [4.0, -.33, .1]], [7.2, [4.35, -.30, .05]], [T.volta, [4.4, -.3, .05]], [T.fim, PARADO]]);
  const ap = mix(Math.max(1, 1.5 / cam.aspect), 1, on && t < T.corte && cam.aspect > 1.3 ? suave(faixa(real, 0, .8)) : 0), q0 = real - RACHA, trem = 0;
  cam.position.set(c[2] + Math.sin(real * 121) * trem, c[1] + (on && t >= T.corte ? -.18 * (1 - faixa(t, T.volta, T.fim)) : .08) + Math.cos(real * 97) * trem, c[0] * ap); cam.lookAt(0, c[1], 0); cam.updateMatrixWorld();
  // luz da arena
  const ta = on ? t : agora, corte = on && t >= T.corte;
  U.uTempo.value = ta; U.uNuvem.value = on ? .92 * suave(faixa(t, T.simbolo - .02, T.pico - .06)) * (1 - suave(faixa(t, T.pico - .03, T.pico + .22))) : 0; U.uRisco.value = on ? pulso(t, T.simbolo - .05, T.simbolo + .2, 5.1, 5.7) : 0; U.uVolta.value = on ? .16 * (1 - suave(faixa(real, 3.7, 4.1))) + .62 * suave(faixa(real, 5.0, 5.6)) : 1; U.uQuente.value = on && t < T.branco ? suave(faixa(real, .42, .85)) : 0; U.uAsp.value = cam.aspect; U.uEsc.value = on && t < T.clarao ? suave(faixa(real, .72, 1.50)) : 0; U.uAur.value = on && t >= T.clarao && !corte ? 1 - faixa(t, 5.75, T.corte) * .35 : 0; U.uFinal.value = corte ? 1 - suave(faixa(t, T.volta, T.fim)) : 0;
  v3.set(0, PES, 0).project(cam); U.uPe.value = (v3.y + 1) / 2; U.uZoom.value = 5.6 * ap / cam.position.z * (1 / ap); if(on && t >= T.branco && t < T.corte) U.uZoom.value = Math.max(.90, U.uZoom.value);
  v3.copy(SIMB).project(cam); U.uSim.value.set((v3.x + 1) / 2, (v3.y + 1) / 2); U.uRoxo.value = on ? pulso(t, T.pico, T.pico + .35, 5.95, T.corte) : 0; { const m = curva(real / 7 * 360, MIOLO); U.uMiolo.value.set(m[0], m[1], m[2]); } U.uLinhas.value = on ? pulso(t, T.pico - .12, T.pico + .05, 5.5, 5.95) : 0;
  // cor da bola
  if(t < T.ciano) tmp.copy(CS[0]).lerp(CS[1], faixa(t, T.azul, T.ciano)); else if(t < T.desbota) tmp.copy(CS[1]).lerp(CS[2], faixa(t, T.agua, 1.96)); else tmp.copy(CS[2]).lerp(CS[3], faixa(t, T.desbota, T.pedra));
  const pedra = on ? suave(faixa(real, 1.96, 2.36)) : 0, a = on && t < T.branco ? suave(faixa(real, .62, .72)) : 0;
  const solta = on && t < T.branco2 ? faixa(real, SOLTA, SOLTA + VOO) : 0; soltar(solta); moverCacos(solta, on ? faixa(t, T.branco2 - .02, T.revela + .10) : 0); const troca = faixa(solta, 0, .13); bola.visible = a > 0 && troca < 1; bola.renderOrder = solta > 0 ? 5.8 : 5; miolo.material.uniforms.uEnt.value = troca; bola.scale.setScalar(on ? 1 + (t > T.racha ? .012 * faixa(t, T.racha, T.clarao) : 0) : 1); bolaU.uTempo.value = fase(real); bolaU.uBase.value = mix(1.25, .72, suave(faixa(real, 2.28, 2.40))); { const fq = Math.max(0, Math.min(56, (real - .30) * 30 - 10)); bolaU.uQn.value = fq; bolaU.uOm.value = GRAUS[Math.floor(fq)] * Math.PI / 180; bolaU.uVid.value = real < SOLTA ? 1 - 0 : 0; } bolaU.uBr.value = curva1(real, BRX, BRY); bolaU.uFx.value = .50 * (1 - suave(faixa(real, 1.98, 2.24))); bolaU.uA.value = a * (1 - suave(troca)); bolaU.uCor.value.copy(tmp); bolaU.uPedra.value = pedra; { const q6 = curva(real, VQL); bolaU.uVale.value.forEach((v, i) => v.set(q6[i * 3], q6[i * 3 + 1], q6[i * 3 + 2])); const g = curva(real / 7 * 360, TOM); tomU.uTom.value.set(g[0], g[1], g[2]); tomU.uPe2.value.set(g[3], g[4], g[5]); } bolaU.uRes.value = .30 * (1 - suave(faixa(real, RACHA + .08, RACHA + .62))); const q = real - RACHA; bolaU.uRacha.value = on && q > 0 ? 1.04 * (1 - (1 - faixa(q, 0, .17)) ** 1.6) : 0; bolaU.uCalor.value = faixa(real, RACHA + .28, RACHA + .92) ** 1.35; bolaU.uAbre.value = suave(faixa(q, .04, .62)); bolaU.uEngole.value = faixa(real, SOLTA - .16, SOLTA + .10);
  U.uBola.value.copy(tmp).multiplyScalar(a * (1 - pedra * .65)); U.uTinta.value.setRGB(.075, .042, .10).lerp(sr(cor('#2a1838')), faixa(t, T.racha, T.clarao) * .5);
  // Pokémon: some assim que a bola fecha; volta branco e ganha cor aos poucos
  const luz = on ? (t < T.branco ? suave(faixa(t, .5, .85)) : t < T.revela ? 1 : t >= T.corte ? 0 : chaves(95 + (real - .30) * 30, [[176, 1], [190, 1], [199, .40], [212, .34], [240, .26], [267, .10]])) : 0;
  poke.visible = !on || real < .74 || t >= T.branco; pintarPoke(mega ? 1 : 0, luz); refl.visible = !on || t < .6 || corte;
  const resp = calmo ? 0 : Math.sin(agora * 2.1) * .009, sal = on && t >= T.branco ? 1 + .07 * (1 - suave(faixa(t, T.revela - .1, 3.9))) : 1; poke.scale.set(sal * (1 - resp * .5), sal * (1 + resp), 1);
  // flutua até o centro da esfera enquanto ela se forma; a Mega nasce ali e pousa
  const alto = !on ? 0 : t < T.branco ? suave(faixa(t, .12, .56)) : 1 - suave(faixa(t, T.revela - .06, 4.02)), [mx, my] = meio[mega ? 1 : 0], sobe = (CENTRO - PES - my * poke.scale.y) * alto;
  poke.position.set(-mx * poke.scale.x * alto, PES + sobe, 0); refl.position.y = -13 * PX - 2 * sobe / poke.scale.y; estrela.position.y = mix(-.62, CENTRO, suave(faixa(t, .12, .56)));
  // estrela da pedra
  const es1 = on ? pulso(t, .04, .22, .62, .85) : 0; estrela.visible = es1 > 0; estrela.material.uniforms.uA.value = es1; estrela.material.uniforms.uG.value = .35 + t * .9; estrela.scale.setScalar(.5 + 1.0 * es1 + faixa(t, .45, .8) * 1.6);
  // faixas de luz que nascem no chão e formam a esfera, no ritmo do jogo (30 quadros por segundo)
  const qn = (real - .30) * 30 + 3, an = 1 - suave(faixa(qn, 13.8, 16.5)); nasce.visible = on && qn > 0 && an > 0; nasceU.uQ.value = Math.max(0, Math.min(19, qn)); nasceU.uA.value = an; bolaT.value = fase(real); nasceU.uTr.value = 0; nasceU.uF.value = .55 * suave(faixa(qn, 5, 11)) * (1 - suave(faixa(qn, 11, 15)));
  // feixes
  { const q = 95 + (real - .30) * 30; giro.visible = on && q > 105 && q < 152; giro.children.forEach(m => { const { q0, q1 } = m.userData, u = m.material.uniforms; m.visible = q > q0 - 1.6 && q < q1 + 5; u.uA.value = 1 - faixa(q, q1, q1 + 1.2); u.uD.value = suave(faixa(q, q0 - 1.6, q0 + 2)) * 1.3; u.uB.value = suave(faixa(q, q0 - 1.6, q0 + 1.2)) * (1 - faixa(q, q1 + 1.5, q1 + 5)); u.uC.value = faixa(q, q1 - 1, q1 + 6) * .45; }); }
  const f2 = on ? Math.min(faixa(real, RACHA + .12, RACHA + .2), 1 - faixa(t, T.branco, T.branco2)) : 0; raios.visible = f2 > 0; raios.children.forEach((m, i) => m.material.uniforms.uA.value = f2 * suave(faixa(q0, .22 + (i * 5 % 12) * .035, .55 + (i * 5 % 12) * .035)) * Math.max(.2, .8 + .35 * Math.sin(real * 11 + m.userData.f)) * (1 + faixa(t, 2.85, 3) * .8));
  moverPedras(on ? t : -1, real - RACHA);
  const pt = (m, t0, op) => { m.visible = on && op > 0; m.material.uniforms.uT.value = t - t0; m.material.uniforms.uA.value = op; m.material.uniforms.uH.value = palco.clientHeight * renderer.getPixelRatio() * 1.45; };
  pt(flutua, -3, on && t < T.branco ? .9 * suave(faixa(real, .05, .25)) * (1 - suave(faixa(real, 1.95, 2.2))) : 0);
  pt(lascas, t - Math.max(0, real - RACHA - .1), on ? Math.min(faixa(real, RACHA + .1, RACHA + .5), 1 - faixa(t, T.branco, T.branco2 + .3)) : 0); pt(neve, T.branco2, on ? pulso(t, T.branco2, T.revela, 5.6, T.corte) : 0); pt(glitter, T.corte, corte ? 1 - faixa(t, T.volta, T.fim) : 0); pt(poeira, 5.46, on ? pulso(t, 5.46, 5.55, 6.0, T.corte) : 0);
  pt(brilhos, 4.5, on ? pulso(t, 4.6, 4.75, 5.72, 5.9) : 0); pt(cacos, T.desfaz + .06, on ? pulso(t, T.desfaz, T.desfaz + .08, 5.98, T.corte) : 0);
  pt(fagulhas, t - Math.max(0, real - RACHA - .03), on && real > RACHA ? 1 - faixa(real, RACHA + .75, RACHA + .9) : 0);
  // clarão
  clarao.style.opacity = (calmo ? .5 : 1) * (!on || t < T.branco ? (on ? faixa(real, SOLTA + .265, SOLTA + VOO) ** 1.8 : 0) : 1);
  if(on && t >= T.branco && t < 3.9 && !calmo){ const c = t < T.branco2 ? 1 : t < T.revela ? mix(1, .62, suave(faixa(t, T.branco2, T.revela))) : .62 * (1 - faixa(t, T.revela, 3.85)) ** 2, e = 1 - suave(faixa(t, T.branco2 - .03, T.revela - .02)); clarao.style.background = `radial-gradient(ellipse 72% 88% at 50% 46%, rgba(255,254,250,${c.toFixed(3)}) 22%, rgba(255,254,250,${e.toFixed(3)}) 100%)`; } else { clarao.style.background = ''; if(on && t >= T.branco) clarao.style.opacity = calmo ? .5 * (1 - faixa(t, T.branco2, 3.85)) : 0; }
  // símbolo
  simb.visible = on && t >= T.simbolo && t < 6; const ap2 = suave(faixa(t, T.pico - .12, T.pico + .02)), des = faixa(t, T.desfaz, 5.92); dna.visible = ap2 > 0; dna.rotation.y = 4.3 * (1 - faixa(t, 4.32, 5.2)) ** 1.7 + .16 - .84 * faixa(t, 4.5, 5.48) - .55 * faixa(t, 5.48, 5.95);
  dna.scale.setScalar(Math.max(.001, chaves(t, [[T.simbolo, .95], [4.6, .80], [5.2, .63], [5.9, .58]]) * ap2)); simU.uDes.value = des; simU.uAzul.value = faixa(t, 5.6, 5.82); simU.uLuz.value = 1 - faixa(t, T.pico - .05, T.pico + .1);
  const eo = on ? pulso(t, T.simbolo, T.pico, T.pico - .02, T.pico + .14) : 0; estouro.material.uniforms.uA.value = eo * 1.2; estouro.material.uniforms.uG.value = t * 1.2; estouro.scale.setScalar(.4 + 2.6 * faixa(t, T.simbolo, T.pico + .1)); redemoinho.material.uniforms.uA.value = on ? pulso(t, T.simbolo - .02, T.simbolo + .1, T.pico, T.pico + .25) : 0; redemoinho.material.uniforms.uG.value = t * 26; redemoinho.scale.setScalar(1.1 + faixa(t, T.simbolo, T.pico) * .7);
  const mac = on ? pulso(t, T.branco, T.branco + .01, 3.75, 4.15) : 0; halo.strength = .34 * (1 - .75 * (on ? Math.max(a * (1 - suave(faixa(real, 2.32, 2.6))), nasce.visible ? suave(faixa(qn, 1, 7)) : 0) : 0)); halo.threshold = .88 - .08 * mac; halo.highPassUniforms.smoothWidth.value = .01 + .15 * mac;
  // quadros do jogo: cobrem tudo menos o Pokémon
  const qj = 95 + (real - .30) * 30 + .0005; filme.visible = on && qj >= 162 && !corte;
  if(filme.visible){ filmeU.uQ.value = qj; filmeU.uAsp.value = cam.aspect; filmeU.uLuz.value = calmo ? 1 - .4 * pulso(qj, 170, 172, 186, 200) : 1; escondidos = cena.children.filter(o => o.visible && !o.isLight && o !== poke && o !== filme); for(const o of escondidos) o.visible = false; clarao.style.opacity = 0; clarao.style.background = ''; halo.strength = 0; }
  comp.render();
}
cena.traverse(o => { if(o.material?.fragmentShader?.includes('uRu')) o.material.uniforms.uRu = ruido; });
let nitidez = renderer.getPixelRatio();
return { pronto: Promise.all(espera), aliviar(){ if(nitidez <= 1.25) return false; nitidez = Math.max(1.25, nitidez * .8); renderer.setPixelRatio(nitidez); medir(); return true; }, T: { ...T, fim: FIM }, desenhar, trocar(m){ mon = m; meio = m.forms.slice(0, 2).map(f => centro(f.im)); tr = Transicao2D.criar(m.forms[0].im, m.forms[1].im, '#fffaf0', '#ffffff'); prepararPoke(); } };
};
