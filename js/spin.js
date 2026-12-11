// Volta renderizada do prédio (Blender, 72 imagens a cada 5°) por cima da maquete 3D.
// A maquete continua por baixo cuidando de tudo (girar com o mouse, giro automático, andares,
// unidades): esta camada só desenha a imagem renderizada que corresponde ao ângulo atual da câmera,
// misturando as duas vizinhas para o giro ficar contínuo. Quando a câmera sai da pose das imagens
// (andar destacado, painel aberto, unidade, olhar mais de cima) ela some e a maquete aparece igual.
const N = 72;
const AZ0 = -0.72; // ângulo da primeira imagem
const LOOK = { pol: 1.27, tz: 3.5, rad: 62, aspect: 16 / 9 };
const HOME_Y = 6.6;
const TAU = Math.PI * 2;

export function createSpin(hero, viewer, { base = 'assets/spin/' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'spin';
  canvas.setAttribute('aria-hidden', 'true');
  hero.querySelector('.viewer').after(canvas);
  const g = canvas.getContext('2d');
  const imgs = new Array(N);
  let loaded = 0, all = false, on = false, shown = false, raf = 0, visible = true, lastKey = '';
  const wide = matchMedia('(min-width: 861px) and (min-aspect-ratio: 1/1)');

  // imagens em ordem espalhada: a cada 8, depois a cada 4... (sem fila longa num ângulo só)
  const order = [];
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < N; i += step) if (!order.includes(i)) order.push(i);
  const big = () => (hero.clientWidth * Math.min(devicePixelRatio || 1, 1.5) > 1700 ? 1920 : 1280);
  let size = 0;
  function load() {
    if (size) return;
    size = big();
    let next = 0;
    const one = () => {
      if (next >= order.length) return;
      const i = order[next++];
      const im = new Image();
      im.decoding = 'async';
      im.src = `${base}${size}/${String(i + 1).padStart(3, '0')}.webp`;
      im.decode().catch(() => {}).then(() => {
        if (im.naturalWidth) { imgs[i] = im; loaded++; }
        if (loaded === N) { all = true; kick(); }
        one();
      });
    };
    for (let k = 0; k < 4; k++) one(); // 4 downloads em paralelo
  }

  const aligned = (p) => p.mode === 'orbit' && !p.hovered && !p.selected && p.shift < 0.01
    && Math.abs(p.pol - LOOK.pol) < 0.012 && Math.abs(p.tz - LOOK.tz) < 0.05
    && Math.abs(p.ty - HOME_Y) < 0.05 && Math.abs(p.rad - p.base) < 0.25;

  function draw(p) {
    const W = hero.clientWidth, H = hero.clientHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; lastKey = ''; }
    let f = (((p.az - AZ0) / TAU) * N) % N; if (f < 0) f += N;
    const i = Math.floor(f), t = f - i, j = (i + 1) % N;
    const key = `${cw}x${ch}:${f.toFixed(3)}`;
    if (key === lastKey) return;
    lastKey = key;
    // a mesma lente da maquete: altura da imagem = altura da tela (mais larga que 16:9, cobre pela largura)
    const a = cw / ch;
    const iw = a > LOOK.aspect ? cw : ch * LOOK.aspect, ih = iw / LOOK.aspect;
    const x = (cw - iw) / 2, y = (ch - ih) / 2;
    g.globalAlpha = 1; g.drawImage(imgs[i], x, y, iw, ih);
    if (t > 0.01) { g.globalAlpha = t; g.drawImage(imgs[j], x, y, iw, ih); }
  }

  function tick() {
    raf = 0;
    if (!on || !visible || document.hidden) return;
    const p = viewer.pose;
    const ok = all && aligned(p);
    if (ok) draw(p);
    if (ok !== shown) { shown = ok; canvas.classList.toggle('on', ok); }
    raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf && on) raf = requestAnimationFrame(tick); }

  function setOn(v) {
    if (v === on) return;
    on = v;
    viewer.setLook(v ? LOOK : null);
    if (v) { load(); kick(); } else { shown = false; canvas.classList.remove('on'); }
  }
  // só entra se as imagens estiverem publicadas; senão a maquete 3D segue sozinha, na pose de sempre
  fetch(`${base}1280/001.webp`, { method: 'HEAD' }).then((r) => {
    if (!r.ok) return;
    setOn(wide.matches);
    wide.addEventListener('change', () => setOn(wide.matches));
  }).catch(() => {});
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  return { get on() { return on; } };
}
