// Transição entre dois sprites 2D (40×30), em canvas comum: sem WebGL, sem biblioteca e sem dados prontos.
// Uso:  const tr = Transicao2D.criar(imgA, imgB, corA, corB);      (imagens já carregadas)
//       manual: { forma, mistura, luz } troca o ritmo pronto por valores seus (usado na Mega Evolução)
//       tr.desenhar(ctx, { t: 0..1, estilo: 'metamorfose' | 'luz', x, y, escala });   (x, y = canto do sprite)
window.Transicao2D = (() => {
  const M = 6, W = 40 + M * 2, H = 30 + M * 2, G = 14, GH = 12;                  // margem, área de trabalho e grade de deformação
  const lim = (x, a, b) => x < a ? a : x > b ? b : x, passo = (x, a, b) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const tela = () => Object.assign(document.createElement('canvas'), { width: W, height: H });

  // Lê o sprite: pixels, distância com sinal até o contorno, cor estendida para fora e lista de pontos
  function ler(img){
    const g = tela().getContext('2d', { willReadFrequently: true }); g.drawImage(img, M, M, 40, 30);
    const px = g.getImageData(0, 0, W, H).data, n = W * H, dist = new Float32Array(n), cor = new Float32Array(n * 3), pts = [], cheio = [], vazio = [];
    for(let i = 0; i < n; i++) (px[i * 4 + 3] > 127 ? cheio : vazio).push(i);
    for(let i = 0; i < n; i++){ const x = i % W, y = i / W | 0, dentro = px[i * 4 + 3] > 127; let m = 1e9, k = i;
      for(const j of dentro ? vazio : cheio){ const dx = j % W - x, dy = (j / W | 0) - y, d = dx * dx + dy * dy; if(d < m){ m = d; k = j; } }
      dist[i] = (Math.sqrt(m) - .5) * (dentro ? 1 : -1); if(dentro) k = i;
      for(let c = 0; c < 3; c++) cor[i * 3 + c] = px[k * 4 + c]; }
    for(const i of cheio) pts.push([i % W, i / W | 0, cor[i * 3] / 255, cor[i * 3 + 1] / 255, cor[i * 3 + 2] / 255]);
    return { dist, cor, pts };
  }
  // Emparelhamento de menor custo (método húngaro)
  function parear(C, n){
    const u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
    for(let i = 1; i <= n; i++){ p[0] = i; let j0 = 0; const min = new Float64Array(n + 1).fill(1e18), us = new Uint8Array(n + 1);
      do { us[j0] = 1; const i0 = p[j0]; let del = 1e18, j1 = 0;
        for(let j = 1; j <= n; j++) if(!us[j]){ const c = C[(i0 - 1) * n + j - 1] - u[i0] - v[j]; if(c < min[j]){ min[j] = c; way[j] = j0; } if(min[j] < del){ del = min[j]; j1 = j; } }
        for(let j = 0; j <= n; j++) if(us[j]){ u[p[j]] += del; v[j] -= del; } else min[j] -= del;
        j0 = j1; } while(p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while(j0); }
    const r = new Int32Array(n); for(let j = 1; j <= n; j++) r[p[j] - 1] = j - 1; return r;
  }
  const amostrar = (l, n) => Array.from({ length: n }, (_, i) => l[Math.floor((i + .5) * l.length / n)]);
  const caixa = l => { const b = [1e9, 1e9, -1e9, -1e9]; for(const p of l){ b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; };
  // Campo suave que leva a silhueta de A até a de B, numa grade G×GH
  function campo(A, B){
    const n = Math.min(170, A.length, B.length), p = amostrar(A, n), q = amostrar(B, n), a = caixa(A), b = caixa(B);
    const af = (x, e) => (x - a[e]) / Math.max(1, a[e + 2] - a[e]) * (b[e + 2] - b[e]) + b[e];
    const grade = []; for(let j = 0; j < GH; j++) for(let i = 0; i < G; i++) grade.push([lim(i * (W - 1) / (G - 1), a[0] - 2, a[2] + 2), lim(j * (H - 1) / (GH - 1), a[1] - 2, a[3] + 2)]);
    const cur = p.map(s => [af(s[0], 0), af(s[1], 1)]), des = grade.map(s => [af(s[0], 0) - s[0], af(s[1], 1) - s[1]]), C = new Float64Array(n * n);
    for(const [sig, peso] of [[4.5, 160], [3, 80], [2.2, 30]]){
      for(let i = 0; i < n; i++) for(let j = 0; j < n; j++) C[i * n + j] = (cur[i][0] - q[j][0]) ** 2 + (cur[i][1] - q[j][1]) ** 2 + peso * ((p[i][2] - q[j][2]) ** 2 + (p[i][3] - q[j][3]) ** 2 + (p[i][4] - q[j][4]) ** 2);
      const r = parear(C, n), res = cur.map((c, i) => [q[r[i]][0] - c[0], q[r[i]][1] - c[1]]);
      const suave = s => { let w = 1e-9, x = 0, y = 0; for(let i = 0; i < n; i++){ const k = Math.exp(-((s[0] - p[i][0]) ** 2 + (s[1] - p[i][1]) ** 2) / (2 * sig * sig)); w += k; x += k * res[i][0]; y += k * res[i][1]; } return [x / w, y / w]; };
      grade.forEach((s, i) => { const d = suave(s); des[i][0] += d[0]; des[i][1] += d[1]; }); p.map(suave).forEach((d, i) => { cur[i][0] += d[0]; cur[i][1] += d[1]; });
    }
    return Float32Array.from(des.flat());
  }
  const out = [0, 0];
  function deslocamento(F, x, y){ const u = lim(x / (W - 1), 0, .9999) * (G - 1), v = lim(y / (H - 1), 0, .9999) * (GH - 1), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * G + i) * 2, l = k + G * 2;
    for(let c = 0; c < 2; c++) out[c] = (F[k + c] * (1 - a) + F[k + 2 + c] * a) * (1 - b) + (F[l + c] * (1 - a) + F[l + 2 + c] * a) * b; }
  // De onde vem o pixel (x, y) quando a imagem já andou k do caminho
  function origem(F, x, y, k){ let sx = x, sy = y; if(k > 0) for(let i = 0; i < 5; i++){ deslocamento(F, sx, sy); sx = x - k * out[0]; sy = y - k * out[1]; } return [lim(sx, 0, W - 1), lim(sy, 0, H - 1)]; }
  function ler2(m, x, y){ const i = Math.min(x | 0, W - 2), j = Math.min(y | 0, H - 2), a = x - i, b = y - j, k = j * W + i; return (m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + W] * (1 - a) + m[k + W + 1] * a) * b; }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  function criar(imgA, imgB, corA = '#ffffff', corB = corA){
    const A = ler(imgA), B = ler(imgB), AB = campo(A.pts, B.pts), BA = campo(B.pts, A.pts), cv = tela(), g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data, cA = rgb(corA), cB = rgb(corB);
    function desenhar(ctx, { t, estilo = 'metamorfose', x = 0, y = 0, escala = 1, escalaY = escala, manual = null }){
      t = lim(t, 0, 1); const luz = estilo === 'luz', arco = Math.sin(Math.PI * t), k = manual ? manual.forma : luz ? passo(t, .16, .84) : passo(t, 0, 1), mist = manual ? manual.mistura : luz ? passo(t, .4, .6) : passo(t, .15, .85);
      const br = manual ? manual.luz : luz ? passo(t, 0, .26) * (1 - passo(t, .74, 1)) : arco ** 3 * .16, cor = cA.map((c, i) => c + (cB[i] - c) * t);
      ctx.save(); ctx.imageSmoothingEnabled = false;
      if((t === 0 || t === 1) && !(manual && manual.luz > 0)) ctx.drawImage(t ? imgB : imgA, x, y, 40 * escala, 30 * escalaY);       // parado: o sprite original, intocado
      else {
        for(let py = 0, i = 0; py < H; py++) for(let px = 0; px < W; px++, i++){
          const a = origem(AB, px, py, k), b = origem(BA, px, py, 1 - k), dA = ler2(A.dist, a[0], a[1]), dB = ler2(B.dist, b[0], b[1]);
          const s = dA + (dB - dA) * k, al = lim(s + .5, 0, 1), o = i * 4; d[o + 3] = al * 255; if(!al) continue;
          const by = BAYER[(py & 3) * 4 + (px & 3)], m = passo(mist, by * .22, by * .22 + .78);          // cada pixel troca de cor no seu instante
          const ia = (Math.round(a[1]) * W + Math.round(a[0])) * 3, ib = (Math.round(b[1]) * W + Math.round(b[0])) * 3, borda = luz ? 1 - lim(s - .4, 0, 1) : 0;
          for(let c = 0; c < 3; c++){ const v = A.cor[ia + c] * (1 - m) + B.cor[ib + c] * m, L = 255 + (cor[c] * .6 + 102 - 255) * borda * .7; d[o + c] = v + (L - v) * br; }
        }
        g.putImageData(im, 0, 0);
        const X = x - M * escala, Y = y - M * escalaY, brilho = luz ? br : arco * .45;
        if(brilho > .01){ ctx.shadowColor = `rgba(${cor.map(Math.round)},${brilho})`; ctx.shadowBlur = escala * 3.2; ctx.drawImage(cv, X, Y, W * escala, H * escalaY); if(luz){ ctx.shadowBlur = escala * 1.2; ctx.drawImage(cv, X, Y, W * escala, H * escalaY); } }
        else ctx.drawImage(cv, X, Y, W * escala, H * escalaY);
      }
      ctx.restore();
    }
    return { desenhar };
  }
  return { criar };
})();
