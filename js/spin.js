// Volta renderizada do prédio (Blender, 72 imagens a cada 5°) por cima da maquete 3D.
// A maquete continua por baixo cuidando de tudo (girar com o mouse/dedo, giro automático, andares,
// unidades): esta camada só desenha a imagem renderizada que corresponde ao ângulo atual da câmera,
// misturando as duas vizinhas para o giro ficar contínuo. Quando a câmera sai da pose das imagens
// (andar destacado, painel aberto, unidade) ela some e a maquete aparece no mesmo enquadramento.
const N = 72;
const AZ0 = -0.72; // ângulo da primeira imagem (é também o ângulo em que a abertura pousa)
const TAU = Math.PI * 2;
// Duas formas de tela: larga (computador, tablet e celular deitados) e em pé (celular, tablet em pé).
// Cada série é renderizada mais larga que as telas que atende (2,4:1 e 0,6) e o prédio é enquadrado para
// a tela mais estreita do grupo (3:2 e 0,45): qualquer tela corta só céu e jardim nas laterais, nunca o
// prédio. A distância da câmera é própria de cada ângulo (rads, um valor por imagem): o prédio inteiro,
// da cobertura ao subsolo, cabe entre o título e os botões em todos os ângulos.
// Cada forma lista as séries em ordem de preferência; a primeira que abrir é usada.
const RADS_WIDE = [78.1, 78.5, 78.7, 78.9, 78.9, 78.9, 78.8, 78.8, 78.8, 78.8, 78.8, 78.9, 78.9, 78.9, 78.8, 78.6, 78.3, 77.9, 77.4, 76.8, 76.1, 75.2, 74.3, 73.3, 72.1, 71.3, 71.0, 71.1, 71.7, 72.7, 73.8, 74.8, 75.7, 76.4, 77.1, 77.7, 78.1, 78.5, 78.7, 78.9, 78.9, 78.9, 78.8, 78.8, 78.8, 78.8, 78.8, 78.9, 78.9, 78.9, 78.8, 78.6, 78.3, 77.9, 77.4, 76.8, 76.1, 75.2, 74.3, 73.3, 72.1, 71.3, 71.0, 71.1, 71.7, 72.7, 73.8, 74.8, 75.7, 76.4, 77.1, 77.7];
const RADS_TALL = [151.0, 150.1, 149.6, 149.5, 149.6, 149.6, 149.5, 149.4, 149.4, 149.4, 149.5, 149.5, 149.6, 149.6, 149.4, 149.8, 150.5, 151.4, 152.3, 153.4, 153.9, 154.1, 154.0, 154.0, 154.0, 154.0, 154.0, 154.0, 154.1, 154.1, 154.1, 154.1, 154.0, 153.7, 152.8, 151.9, 151.0, 150.1, 149.6, 149.5, 149.6, 149.6, 149.5, 149.4, 149.4, 149.4, 149.5, 149.5, 149.6, 149.6, 149.4, 149.8, 150.5, 151.4, 152.3, 153.4, 153.9, 154.1, 154.0, 154.0, 154.0, 154.0, 154.0, 154.0, 154.1, 154.1, 154.1, 154.1, 154.0, 153.7, 152.8, 151.9];
const LOOKS = {
  wide: [
    { pol: 1.27, ty: 6.6, tz: -0.5, rads: RADS_WIDE, az0: AZ0, aspect: 2592 / 1080, dirs: [[1728, 'w1728'], [2592, 'w2592']] },
    { pol: 1.27, ty: 6.6, tz: 3.5, rad: 62, aspect: 16 / 9, dirs: [[1280, '1280'], [1920, '1920']] },
  ],
  tall: [
    { pol: 1.27, ty: 14.0, tz: -0.5, rads: RADS_TALL, az0: AZ0, aspect: 1296 / 2160, dirs: [[864, 't864'], [1296, 't1296']] },
    { pol: 1.27, ty: 6.6, tz: 3.5, rad: 125, aspect: 864 / 1920, dirs: [[576, 'p576'], [864, 'p864']] },
  ],
};
// séries novas publicadas (enquanto uma série ainda está sendo renderizada, fica fora da lista)
const NEW = { wide: false, tall: false };
for (const k of ['wide', 'tall']) if (!NEW[k]) LOOKS[k].shift();
const MAX_DPR = 3;

export function createSpin(hero, viewer, { base = 'assets/spin/' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'spin';
  canvas.setAttribute('aria-hidden', 'true');
  hero.querySelector('.viewer').after(canvas);
  const g = canvas.getContext('2d', { alpha: false });
  let imgs = [], LOOK = null, gen = 0, dir = '';
  const failed = new Set(); // séries que não abriram
  let on = false, shown = false, raf = 0, visible = true, lastKey = '';
  const wide = matchMedia('(min-aspect-ratio: 1/1)');
  const dpr = () => Math.min(devicePixelRatio || 1, MAX_DPR);

  // a menor série de imagens que cobre a tela em pixels reais; se nenhuma cobre, a maior
  function pickDir(look) {
    const need = Math.max(hero.clientWidth, hero.clientHeight * look.aspect) * dpr();
    return (look.dirs.find(([w]) => w >= need * 0.95) || look.dirs[look.dirs.length - 1])[1];
  }

  // ordem de download: o ângulo da câmera agora e os vizinhos, depois espalhado (a cada 8, 4, 2, 1)
  // a partir de lá; assim o giro já aparece com poucas imagens e vai ficando mais fino
  function order(from) {
    const o = [from, (from + 1) % N, (from + N - 1) % N];
    for (const step of [8, 4, 2, 1]) for (let k = 0; k < N; k += step) { const i = (from + k) % N; if (!o.includes(i)) o.push(i); }
    return o;
  }
  const frameOf = (az) => { let f = (((az - AZ0) / TAU) * N) % N; if (f < 0) f += N; return f; };

  function load() {
    const my = ++gen;
    imgs = new Array(N); lastKey = '';
    const list = order(Math.round(frameOf(viewer.pose.goalAz)) % N); // a partir de onde a câmera vai parar
    let next = 0;
    const get = (i, retry, then) => {
      const im = new Image();
      im.decoding = 'async';
      im.src = `${base}${dir}/${String(i + 1).padStart(3, '0')}.webp`;
      im.decode().then(() => {
        if (my !== gen) return;
        imgs[i] = im; lastKey = ''; kick();
        then();
      }, () => {
        if (my !== gen) return;
        if (retry) { setTimeout(() => get(i, false, then), 1200); return; } // falha de rede passageira: tenta de novo
        // a imagem do ângulo inicial não abre (série não publicada): sai desta série e usa a próxima
        // da lista ou, sem nenhuma, a maquete 3D; uma imagem qualquer faltando só deixa o giro usar as vizinhas
        if (i === list[0]) { failed.add(LOOK); apply(); return; }
        then();
      });
    };
    const one = () => { if (my !== gen || next >= list.length) return; get(list[next++], true, one); };
    // primeiro só a imagem do ângulo inicial (é ela que confirma a série), depois 4 downloads em paralelo
    next = 1;
    get(list[0], true, () => { for (let k = 0; k < 4; k++) one(); });
  }

  // par de imagens para o ângulo; faltando alguma, a carregada mais próxima (até 3 passos, 15°):
  // o giro aparece antes de todas as imagens chegarem
  function near(f) {
    const i = Math.floor(f) % N, t = f - Math.floor(f), j = (i + 1) % N;
    if (imgs[i] && imgs[j]) return [i, j, t];
    if (imgs[i] && t < 0.5) return [i, i, 0];
    if (imgs[j] && t >= 0.5) return [j, j, 0];
    const c = Math.round(f) % N;
    for (let d = 0; d <= 3; d++) {
      const a = (c + d) % N, b = (c - d + N) % N;
      if (imgs[a]) return [a, a, 0];
      if (imgs[b]) return [b, b, 0];
    }
    return null;
  }

  const aligned = (p) => p.mode === 'orbit' && !p.hovered && !p.selected && p.shift < 0.01
    && Math.abs(p.pol - LOOK.pol) < 0.012 && Math.abs(p.tz - LOOK.tz) < 0.05
    && Math.abs(p.ty - LOOK.ty) < 0.05 && Math.abs(p.rad - p.base) < 0.25;

  function draw([i, j, t]) {
    const r = dpr(), cw = Math.round(hero.clientWidth * r), ch = Math.round(hero.clientHeight * r);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; lastKey = ''; }
    const key = `${cw}x${ch}:${i}:${j}:${t.toFixed(3)}`;
    if (key === lastKey) return;
    lastKey = key;
    // a mesma lente da maquete: altura da imagem = altura da tela (mais larga que a imagem: cobre pela largura)
    const a = cw / ch;
    const iw = a > LOOK.aspect ? cw : ch * LOOK.aspect, ih = iw / LOOK.aspect;
    const x = (cw - iw) / 2, y = (ch - ih) / 2;
    g.imageSmoothingQuality = 'high';
    g.globalAlpha = 1; g.drawImage(imgs[i], x, y, iw, ih);
    if (j !== i && t > 0.01) { g.globalAlpha = t; g.drawImage(imgs[j], x, y, iw, ih); }
  }

  let coverT = 0;
  function show(v) {
    if (v === shown) return;
    shown = v;
    canvas.classList.toggle('on', v);
    // com a imagem cobrindo tudo, a maquete para de desenhar por baixo (bateria e fluidez no celular);
    // volta na hora em que a imagem começa a sumir, então o dissolve sempre tem a maquete atrás
    clearTimeout(coverT);
    if (v) coverT = setTimeout(() => { if (shown) viewer.setCovered(true); }, 450); else viewer.setCovered(false);
  }

  function tick() {
    raf = 0;
    if (!on || !visible || document.hidden) return;
    const p = viewer.pose;
    const pair = aligned(p) ? near(frameOf(p.az)) : null;
    if (pair) draw(pair);
    show(!!pair);
    raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf && on) raf = requestAnimationFrame(tick); }

  // escolhe o formato pela forma da tela, na hora (sem esperar a rede): a abertura já pousa na pose
  // das imagens; se as imagens daquele formato não abrirem, volta para a maquete na pose de sempre
  function apply() {
    const k = wide.matches ? 'wide' : 'tall';
    const look = LOOKS[k].find((l) => !failed.has(l)) || null;
    let d = look ? pickDir(look) : '';
    if (look === LOOK) {
      // mesma forma de tela: só troca para uma série maior (a barra do navegador do celular muda a
      // altura ao rolar; sem isso as imagens seriam baixadas de novo a cada ida e volta)
      const idx = (x) => look.dirs.findIndex((e) => e[1] === x);
      if (idx(d) <= idx(dir)) return;
    }
    if (look !== LOOK) { show(false); viewer.setLook(look); }
    LOOK = look; dir = d; on = !!look;
    if (look) { load(); kick(); } else { gen++; imgs = []; show(false); }
  }
  apply();
  wide.addEventListener('change', apply);
  // janela redimensionada ou tela girada: troca para a série que cobre o novo tamanho
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { apply(); lastKey = ''; kick(); }, 300); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) show(false); kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  return {
    get on() { return on; },
    // a imagem do ângulo atual já está pronta para aparecer
    ready: () => !!(on && near(frameOf(viewer.pose.goalAz))),
  };
}
