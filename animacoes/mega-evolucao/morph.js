// Metamorfose entre duas formas: cada imagem vira uma malha que se deforma em direção à outra.
// Os campos de deslocamento (grade 25×25, em dados.js) foram calculados casando a silhueta e as cores das duas artes.
// Script comum (não módulo): a página chama PDMorph(THREE) e recebe a classe pronta.
window.PDMorph = THREE => {

const G = 25;                       // pontos por lado da grade
const CEL = 128;                    // células por lado no estilo "Partículas"
const clamp01 = x => Math.max(0, Math.min(1, x));
const span = (t, a, b) => clamp01((t - a) / (b - a));
const ease = x => x * x * x * (x * (x * 6 - 15) + 10);

const decode = s => { const b = atob(s), out = new Float32Array(b.length); for(let i = 0; i < b.length; i++) out[i] = (b.charCodeAt(i) << 24 >> 24) / 127; return out; };
const carregar = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

function textura(img){
  const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = true;
  t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
// Distância com sinal até o contorno (positiva dentro), para o contorno mudar de forma como um corpo só
const SD = 160;
function distancia(img){
  const c = Object.assign(document.createElement('canvas'), { width: SD, height: SD }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, SD, SD);
  const px = g.getImageData(0, 0, SD, SD).data, INF = 1e9;
  const edt = dentro => { const d = new Float64Array(SD * SD); for(let i = 0; i < d.length; i++){ const a = px[i * 4 + 3] / 255, v = dentro ? a : 1 - a; d[i] = v >= 1 ? 0 : v <= 0 ? INF : Math.max(0, .5 - v) ** 2; }
    const f = new Float64Array(SD), v = new Int16Array(SD), z = new Float64Array(SD + 1);
    const um = (o, p) => { for(let q = 0; q < SD; q++) f[q] = d[o + q * p]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for(let q = 1; q < SD; q++){ let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while(s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      for(let q = 0, j = 0; q < SD; q++){ while(z[j + 1] < q) j++; d[o + q * p] = f[v[j]] + (q - v[j]) ** 2; } };
    for(let x = 0; x < SD; x++) um(x, SD); for(let y = 0; y < SD; y++) um(y * SD, 1); return d; };
  const fora = edt(true), den = edt(false), out = new Uint16Array(SD * SD * 4), H = THREE.DataUtils.toHalfFloat;
  for(let y = 0; y < SD; y++) for(let x = 0; x < SD; x++){ const i = y * SD + x, k = ((SD - 1 - y) * SD + x) * 4; out[k] = H((Math.sqrt(den[i]) - Math.sqrt(fora[i])) / SD + 1); out[k + 3] = H(1); }   // +1: zero no alvo significa "muito longe, fora"
  const t = new THREE.DataTexture(out, SD, SD, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const preMul = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

class Morph {
  // linear: true quando a cena passa por OutputPass (que converte para sRGB no fim)
  constructor(renderer, { linear = false, res = 768 } = {}){
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);          // y para baixo, como na imagem
    const alvo = (n = res, type = THREE.UnsignedByteType) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, colorSpace: THREE.NoColorSpace, type });
    this.lados = [0, 1].map(i => {
      const geo = new THREE.PlaneGeometry(1, 1, G - 1, G - 1), n = G * G, base = new Float32Array(n * 3);
      for(let k = 0; k < n; k++){ base[k * 3] = (k % G) / (G - 1); base[k * 3 + 1] = Math.floor(k / G) / (G - 1); }
      geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
      geo.setAttribute('aDes', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      const mat = new THREE.ShaderMaterial({
        ...preMul, blending: THREE.NoBlending, side: THREE.DoubleSide,
        uniforms: { map: { value: null }, uK: { value: 0 }, uLinha: { value: -9 }, uLado: { value: i } },
        vertexShader: `attribute vec2 aDes; varying vec2 vUv; uniform float uK, uLinha, uLado;
          void main(){ vUv = vec2(position.x, 1. - position.y);
            float k = uLinha > -5. ? uLado : uK;   // na varredura as duas ficam no lugar; só a faixa anda
            vec2 p = position.xy + aDes * mix(k, 1. - k, uLado);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0., 1.); }`,
        fragmentShader: `varying vec2 vUv; uniform sampler2D map; void main(){ vec4 c = texture2D(map, vUv); if(c.a < .01) discard; gl_FragColor = c; }`,
      });
      const cena = new THREE.Scene(), malha = new THREE.Mesh(geo, mat); malha.frustumCulled = false; cena.add(malha);
      return { geo, mat, cena, rt: alvo(), rtD: alvo(res / 2, THREE.HalfFloatType) };
    });
    const ordem = new Uint8Array(CEL * CEL);
    this.ordem = new THREE.DataTexture(ordem, CEL, CEL, THREE.RedFormat); this.ordem.minFilter = this.ordem.magFilter = THREE.NearestFilter; this.ordem.unpackAlignment = 1;
    for(let y = 0; y < CEL; y++) for(let x = 0; x < CEL; x++) ordem[y * CEL + x] = Math.round(255 * clamp01(.62 * (1 - y / CEL) + .38 * Math.random()));
    this.ordem.needsUpdate = true;

    this.grupo = new THREE.Group();                                        // quadrado 1×1, pés em y = 0
    this.mat = new THREE.ShaderMaterial({
      ...preMul,
      uniforms: { tA: { value: this.lados[0].rt.texture }, tB: { value: this.lados[1].rt.texture }, dA: { value: this.lados[0].rtD.texture }, dB: { value: this.lados[1].rtD.texture }, tO: { value: this.ordem }, uT: { value: 0 }, uM: { value: 0 }, uLuz: { value: 0 }, uHalo: { value: 0 }, uEstilo: { value: 0 }, uLinha: { value: -9 },
        uCor: { value: new THREE.Color() }, uTempo: { value: 0 }, uOp: { value: 1 }, uC: { value: 0 }, uLin: { value: linear ? 1 : 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tA, tB, dA, dB, tO; uniform float uT, uM, uLuz, uHalo, uLinha, uTempo, uOp, uLin, uC; uniform int uEstilo; uniform vec3 uCor;
        vec2 fl(vec2 p){ return vec2(p.x, 1. - p.y); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float mist(vec2 p){                                                // quanto da forma nova aparece neste ponto
          if(uEstilo == 3) return smoothstep(uLinha - .012, uLinha + .012, p.y + (ns(p * 22. + uTempo * 2.) - .5) * .05);
          return uM; }
        float corpo(vec2 p, float m){                                      // alfa do contorno intermediário
          float da = texture2D(dA, fl(p)).r - 1., db = texture2D(dB, fl(p)).r - 1.;
          return smoothstep(-.004, .004, mix(da, db, uEstilo == 3 ? m : uC)); }
        float alfa(vec2 p){ float m = mist(p); return uEstilo == 3 ? mix(texture2D(tA, fl(p)).a, texture2D(tB, fl(p)).a, m) : corpo(p, m); }
        void main(){
          vec4 A = texture2D(tA, fl(vUv)), B = texture2D(tB, fl(vUv));
          vec3 cor; float a, m = mist(vUv);
          if(uEstilo == 2){                                                // partículas: células somem e voltam em ordem
            float o = texture2D(tO, vUv).r;
            float va = step(uT, .02 + o * .30), vb = step(.66 + o * .30, uT);
            a = max(A.a * va, B.a * vb); cor = (vb > .5 ? B.rgb : A.rgb) / max(vb > .5 ? B.a : A.a, .001);
          } else {
            float am = mix(A.a, B.a, m);
            vec3 cA = A.rgb / max(A.a, .001), cB = B.rgb / max(B.a, .001);
            cor = mix(A.rgb, B.rgb, m) / max(am, .001); a = am;
            float w = uEstilo == 3 ? 0. : smoothstep(0., .12, uT) * smoothstep(1., .88, uT);
            if(w > 0.){                                                     // contorno intermediário; onde falta cor, puxa a dos vizinhos
              vec4 sA = A * 1.0, sB = B * 1.0;
              for(int i = 0; i < 12; i++){ float g = float(i) * .5236; vec2 d = vec2(cos(g), sin(g)); 
                sA += texture2D(tA, fl(vUv + d * .02)) * .25 + texture2D(tA, fl(vUv + d.yx * .055)) * .06 + texture2D(tA, fl(vUv + d * .12)) * .01;
                sB += texture2D(tB, fl(vUv + d * .02)) * .25 + texture2D(tB, fl(vUv + d.yx * .055)) * .06 + texture2D(tB, fl(vUv + d * .12)) * .01; }
              sA.rgb /= max(sA.a, .001); sB.rgb /= max(sB.a, .001);
              vec3 cheio = mix(mix(sA.rgb, cA, A.a), mix(sB.rgb, cB, B.a), m);
              if(sA.a < .01) cheio = sB.rgb; if(sB.a < .01) cheio = sA.rgb;
              cor = mix(cor, cheio, w); a = mix(am, corpo(vUv, m), w); }
          }
          float perto = 0., longe = 0.;
          if(uHalo > .001 || uLuz > .001) for(int i = 0; i < 12; i++){ float g = float(i) * .5236; vec2 d = vec2(cos(g), sin(g)); perto += alfa(vUv + d * .012); longe += alfa(vUv + d * .035) + alfa(vUv + d.yx * .07); }
          perto /= 12.; longe /= 24.;
          float borda = 1. - smoothstep(.45, 1., perto);
          cor = mix(cor, mix(vec3(1.), uCor * .7 + .3, borda * .75), uLuz);
          cor += uCor * borda * uHalo * .45;
          vec3 brilho = mix(uCor, vec3(1.), .25) * (longe * longe * .9 + perto * .35) * (1. - a) * uHalo;
          if(uEstilo == 3){
            float d = vUv.y - uLinha, f = exp(-abs(d) * 34.) * step(.001, uT) * step(uT, .999);
            cor += mix(uCor, vec3(1.), .55) * f * .95;
            brilho += mix(uCor, vec3(1.), .5) * exp(-abs(d) * 150.) * exp(-pow((vUv.x - .5) * 3.1, 2.)) * uHalo * (1. - a);
          }
          if(uLin > .5){ cor = pow(max(cor, 0.), vec3(2.2)) * (1. + uLuz * .2); brilho = pow(max(brilho, 0.), vec3(1.6)); }
          float bx = smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x) * smoothstep(0., .06, vUv.y);
          gl_FragColor = vec4(cor * a + brilho * bx, a) * uOp;
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); quad.position.y = .5 - .06; this.grupo.add(quad); this.quad = quad;
    this.par = null;
  }

  // formas: { img (HTMLImageElement), color }; campos em base64 nos dois sentidos
  definir(a, b, campoAB, campoBA){
    this.par = [a, b];
    [[a, campoAB], [b, campoBA]].forEach(([f, c], i) => { const L = this.lados[i]; f.tex ||= textura(f.img); f.dist ||= distancia(f.img); L.tex = f.tex; L.dist = f.dist; L.geo.attributes.aDes.array.set(decode(c)); L.geo.attributes.aDes.needsUpdate = true; });
    this.corA = new THREE.Color().setStyle(a.color, THREE.LinearSRGBColorSpace); this.corB = new THREE.Color().setStyle(b.color, THREE.LinearSRGBColorSpace);
    this.partOk = false;
  }

  // malha: progresso da deformação; o resto controla cor e luz
  desenhar({ malha = 0, mistura = 0, luz = 0, halo = 0, estilo = 0, linha = -9, t = malha, tempo = 0, contorno = malha }){
    const u = this.mat.uniforms; u.uM.value = mistura; u.uLuz.value = luz; u.uHalo.value = halo; u.uEstilo.value = estilo; u.uLinha.value = linha; u.uT.value = t; u.uC.value = contorno; u.uTempo.value = tempo;
    u.uCor.value.copy(this.corA).lerp(this.corB, clamp01(t));
    const antes = this.r.getRenderTarget(), cor = new THREE.Color(), al = this.r.getClearAlpha(); this.r.getClearColor(cor); this.r.setClearColor(0, 0);
    this.lados.forEach(L => { L.mat.uniforms.uK.value = malha; L.mat.uniforms.uLinha.value = linha; [[L.rt, L.tex], [L.rtD, L.dist]].forEach(([alvo, tex]) => { if(alvo === L.rtD && (estilo >= 2 || t <= 0 || t >= 1)) return; L.mat.uniforms.map.value = tex; this.r.setRenderTarget(alvo); this.r.clear(); this.r.render(L.cena, this.cam); }); });
    this.r.setRenderTarget(antes); this.r.setClearColor(cor, al);
    if(this.pontos) this.pontos.visible = estilo === 2 && t > 0 && t < 1;
    if(estilo === 2){ if(!this.partOk) this.montarParticulas(); this.pontos.material.uniforms.uT.value = t; }
  }

  // Quatro estilos prontos; t vai de 0 a 1
  estilo(n, t, tempo = 0){
    const arco = Math.sin(Math.PI * clamp01(t));
    if(n === 0) this.desenhar({ t, tempo, malha: t * t * (3 - 2 * t), mistura: ease(span(t, .22, .78)), halo: arco * .55, luz: arco ** 3 * .28 });
    if(n === 1){ const l = ease(span(t, 0, .3)) * (1 - ease(span(t, .7, 1))); this.desenhar({ t, tempo, estilo: 1, malha: ease(span(t, .18, .82)), mistura: span(t, .42, .58), luz: l, halo: l * 1.1 }); }
    if(n === 2) this.desenhar({ t, tempo, estilo: 2, malha: t < .5 ? 0 : 1, mistura: t < .5 ? 0 : 1 });
    if(n === 3){ const e = t * t * (3 - 2 * t); this.desenhar({ t, tempo, estilo: 3, linha: 1.15 - 1.3 * e, mistura: 0, halo: Math.min(1, arco * 3) * .8 }); }
  }

  celulas(img){
    const c = this.cv ||= Object.assign(document.createElement('canvas'), { width: CEL, height: CEL }), g = c.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, CEL, CEL); g.drawImage(img, 0, 0, CEL, CEL); const d = g.getImageData(0, 0, CEL, CEL).data, out = [];
    for(let y = 0; y < CEL; y++) for(let x = 0; x < CEL; x++){ const k = (y * CEL + x) * 4; if(d[k + 3] > 110) out.push({ x: (x + .5) / CEL, y: (y + .5) / CEL, r: d[k] / 255, g: d[k + 1] / 255, b: d[k + 2] / 255, o: this.ordem.image.data[y * CEL + x] / 255 }); }
    // faixas horizontais, cada uma da esquerda para a direita: vizinhos viajam juntos
    out.sort((p, q) => p.y - q.y); const f = Math.ceil(Math.sqrt(out.length)), r = []; for(let i = 0; i < out.length; i += f) r.push(...out.slice(i, i + f).sort((p, q) => p.x - q.x)); return r;
  }
  montarParticulas(){
    const [a, b] = this.par.map(f => this.celulas(f.img)), n = Math.max(a.length, b.length), v = { aDe: [], aPara: [], cDe: [], cPara: [], aRnd: [] };
    for(let i = 0; i < n; i++){ const p = a[Math.floor(i * a.length / n)], q = b[Math.floor(i * b.length / n)];
      v.aDe.push(p.x - .5, .94 - p.y, p.o); v.aPara.push(q.x - .5, .94 - q.y, q.o); v.cDe.push(p.r, p.g, p.b); v.cPara.push(q.r, q.g, q.b); v.aRnd.push(Math.random()); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v.aDe, 3));
    Object.entries(v).forEach(([k, d]) => geo.setAttribute(k, new THREE.Float32BufferAttribute(d, k === 'aRnd' ? 1 : 3)));
    if(this.pontos){ this.pontos.geometry.dispose(); this.pontos.geometry = geo; }
    else {
      this.pontos = new THREE.Points(geo, new THREE.ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: { value: 0 }, uPx: { value: 400 } },
        vertexShader: `attribute vec3 aDe, aPara, cDe, cPara; attribute float aRnd; uniform float uT, uPx; varying vec3 vC; varying float vA, vV;
          void main(){
            float ini = .02 + aDe.z * .30, fim = .66 + aPara.z * .30, k = clamp((uT - ini) / (fim - ini), 0., 1.);
            float e = k * k * (3. - 2. * k), v = sin(k * 3.14159);
            vec2 p = mix(aDe.xy, aPara.xy, e);
            float g = v * (.55 + aRnd * .5); vec2 c = vec2(0., .44), d = p - c;             // redemoinho em volta do centro
            p = c + mat2(cos(g), sin(g), -sin(g), cos(g)) * d * (1. + v * (.04 + aRnd * .2));
            vC = mix(cDe, cPara, e) + v * .18; vV = v; vA = step(ini, uT) * step(uT, fim);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0., 1.); gl_PointSize = uPx / ${CEL}. * mix(1.15, .95 + aRnd * .7, v); }`,
        fragmentShader: `varying vec3 vC; varying float vA, vV; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = mix(1., smoothstep(1., .6, r), min(1., vV * 5.)); if(vA * a < .02) discard; gl_FragColor = vec4(vC, a); }`,
      })); this.pontos.frustumCulled = false; this.pontos.renderOrder = 3; this.grupo.add(this.pontos);
    }
    this.partOk = true;
  }
}
return { Morph, carregar, clamp01, span, ease };
};
