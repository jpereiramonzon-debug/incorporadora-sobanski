// Tour 360°: as imagens 360° do projeto de interiores (arquiteta), uma por ambiente.
// Cada imagem é uma esfera vista de dentro: arraste para olhar, rodinha ou pinça para aproximar.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const AP = {
  '01': ['Apartamento 01', 'Tipo 01 · 60,60 m² · 2 quartos'],
  '02': ['Apartamento 02', 'Tipo 02 · 60,94 m² · 2 quartos'],
  '03': ['Apartamento 03 e 05', 'Tipo 03 e 05 · 57,00 m² · 2 quartos'],
  '04': ['Apartamento 04', 'Tipo 04 · 30,85 m² · 1 quarto'],
};
// id, apartamento, título, descrição
const PANOS = [
  ['ap01-sala', '01', 'Sala e cozinha', 'Estar, jantar e cozinha integrados'],
  ['ap01-quarto', '01', 'Quarto', 'Quarto com armário e janela'],
  ['ap01-quarto2', '01', 'Quarto com sacada', 'Cabeceira em madeira e nicho'],
  ['ap02-cozinha', '02', 'Cozinha e sala', 'Cozinha, jantar e estar'],
  ['ap02-quarto1', '02', 'Quarto com sacada', 'Armário com portas de vidro'],
  ['ap02-quarto2', '02', 'Quarto infantil', 'Quarto 02 com cama baixa e mesinha'],
  ['ap03-sala', '03', 'Sala e cozinha', 'Estar, jantar e cozinha integrados'],
  ['ap03-quarto', '03', 'Quarto de casal', 'Cabeceira em madeira e cortinas'],
  ['ap03-quarto2', '03', 'Quarto infantil', 'Quarto 02 com sacada e papel de parede xadrez'],
  ['ap04-sala', '04', 'Sala e cozinha', 'Cozinha compacta com área de serviço'],
  ['ap04-quarto', '04', 'Quarto', 'Painel em madeira e mesa de apoio'],
].map(([id, ap, title, sub]) => ({ id, ap, title, sub, group: AP[ap][0] }));

// links antigos do tour em 3D (t01-sala, t02-quarto-01...) caem no 360° mais próximo
function resolve(h) {
  h = decodeURIComponent(h || '').replace(/^#/, '');
  if (PANOS.some((p) => p.id === h)) return h;
  if (/^t01-quarto-?1/.test(h)) return 'ap01-quarto';
  if (/^t01-quarto-?2/.test(h)) return 'ap01-quarto2';
  if (/^t01/.test(h) || h === 'ap01') return 'ap01-sala';
  if (/^t02-quarto-?0?2/.test(h)) return 'ap02-quarto2';
  if (/^t0[35]-quarto-?0?2/.test(h)) return 'ap03-quarto2';
  if (/^t0[35]-quarto/.test(h)) return 'ap03-quarto';
  if (/^t04-quarto/.test(h)) return 'ap04-quarto';
  if (/^t0[35]/.test(h) || h === 'ap03' || h === 'ap05') return 'ap03-sala';
  if (/^t02-(quarto|sacada)/.test(h)) return 'ap02-quarto1';
  if (/^t02/.test(h) || h === 'ap02') return 'ap02-cozinha';
  if (/^t04/.test(h) || h === 'ap04') return 'ap04-sala';
  return null;
}

/* ---------------- render ---------------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Imagem 360°: arraste para olhar em volta');
stage.prepend(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
camera.rotation.order = 'YXZ';
// esfera espelhada em x e vista por fora da face: a imagem aparece sem inverter
const geo = new THREE.SphereGeometry(40, 96, 48); geo.scale(-1, 1, 1);
const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false });
const mesh = new THREE.Mesh(geo, mat);
scene.add(mesh);
// segunda esfera para a transição suave entre ambientes
const matOld = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const meshOld = new THREE.Mesh(geo, matOld); meshOld.scale.setScalar(1.01); meshOld.renderOrder = -1;
scene.add(meshOld);

// o centro da imagem (u = 0,5) fica no eixo −x: olhar inicial voltado para ele
const FRONT = Math.PI / 2;
let yaw = FRONT, pitch = -0.05, fov = 75, fovBase = 75;
let vYaw = 0, vPitch = 0, auto = true, dirty = true, fade = null;
const mark = () => { dirty = true; };

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // retrato: campo de visão maior para não ficar "dentro de um tubo"
  fovBase = camera.aspect < 1 ? 88 : 72;
  fov = clamp(fov, 30, 100);
  mark();
}
addEventListener('resize', resize);

/* ---------------- olhar: arrastar, rodinha, pinça, teclado ---------------- */
const pts = new Map();
let pinch0 = 0, fov0 = 0, zoom = 1;
const stopAuto = () => { if (auto) { auto = false; $('help').classList.add('gone'); } };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
  canvas.classList.add('dragging'); stopAuto(); vYaw = vPitch = 0;
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = zoom; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p) return;
  if (pts.size === 2) {
    p.x = e.clientX; p.y = e.clientY;
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch0 > 0) { zoom = clamp(fov0 * pinch0 / d, 0.45, 1.3); mark(); }
    return;
  }
  const k = (camera.fov * Math.PI / 180) / canvas.clientHeight; // move a imagem junto com o dedo
  const dx = (e.clientX - p.x) * k, dy = (e.clientY - p.y) * k, dt = Math.max(1, performance.now() - p.t);
  yaw += dx; pitch = clamp(pitch + dy, -1.45, 1.45);
  vYaw = dx / dt * 16; vPitch = dy / dt * 16;
  p.x = e.clientX; p.y = e.clientY; p.t = performance.now(); mark();
});
const up = (e) => {
  const p = pts.get(e.pointerId);
  pts.delete(e.pointerId);
  if (!pts.size) canvas.classList.remove('dragging');
  // parou o dedo antes de soltar, ou soltou um dos dedos da pinça: sem inércia
  if (!p || pts.size || performance.now() - p.t > 90) vYaw = vPitch = 0;
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault(); stopAuto();
  zoom = clamp(zoom * Math.exp(e.deltaY * 0.0012), 0.45, 1.3); mark();
}, { passive: false });
const held = new Set();
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,textarea')) return;
  if (e.key === 'Escape') setMenu(false);
  const k = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', '+': 'i', '=': 'i', '-': 'o' }[e.key];
  if (!k || e.target.closest?.('button,a,nav')) return;
  e.preventDefault(); stopAuto(); held.add(k); mark();
});
addEventListener('keyup', (e) => held.delete({ ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', '+': 'i', '=': 'i', '-': 'o' }[e.key]));
addEventListener('blur', () => held.clear());

/* ---------------- troca de ambiente ---------------- */
const loader = new THREE.TextureLoader();
const cache = new Map();
function texture(id) {
  if (!cache.has(id)) {
    cache.set(id, new Promise((ok, fail) => loader.load(`assets/pano-${id}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      renderer.initTexture(t); ok(t);
    }, undefined, (err) => { cache.delete(id); fail(err); })));
  }
  return cache.get(id);
}
let cur = null, want = null;
async function go(id, push = true) {
  const p = PANOS.find((s) => s.id === id) || PANOS[0];
  if (cur === p) return;
  want = p;
  $('welcome').hidden = true;
  updateUI(p);
  if (push && location.hash.slice(1) !== p.id) history.replaceState(null, '', `#${p.id}`);
  const load = $('loading');
  load.firstElementChild.textContent = 'Carregando imagem 360°';
  load.classList.add('on');
  let tex;
  try { tex = await texture(p.id); } catch { load.firstElementChild.textContent = 'Não foi possível carregar a imagem'; return; }
  if (want !== p) return;
  load.classList.remove('on', 'first');
  // a imagem anterior fica por trás e a nova aparece por cima
  if (mat.map) { matOld.map = mat.map; matOld.opacity = 1; matOld.needsUpdate = true; }
  mat.map = tex; mat.opacity = cur ? 0 : 1; mat.needsUpdate = true;
  fade = cur ? { t: 0 } : null;
  cur = p;
  yaw = FRONT; pitch = -0.05; zoom = 1; vYaw = vPitch = 0;
  mark();
  // adianta o próximo ambiente
  const i = PANOS.indexOf(p);
  setTimeout(() => texture(PANOS[(i + 1) % PANOS.length].id).catch(() => {}), 600);
}

/* ---------------- interface ---------------- */
const nav = $('shots');
const groups = [...new Set(PANOS.map((p) => p.ap))];
nav.innerHTML = groups.map((ap) => `
  <section><h2>${AP[ap][0]} <span>· ${AP[ap][1].split(' · ')[0]}</span></h2>${PANOS.filter((p) => p.ap === ap).map((p) => `
    <button type="button" class="shot" data-id="${p.id}">
      <img src="assets/thumbs/pano-${p.id}.webp" alt="" loading="lazy" width="96" height="64">
      <span><b>${p.title}</b><small>${p.sub}</small></span>
    </button>`).join('')}</section>`).join('');
nav.addEventListener('click', (e) => {
  const b = e.target.closest('.shot'); if (!b) return;
  go(b.dataset.id);
  if (innerWidth < 900) setMenu(false);
});
function updateUI(p) {
  document.querySelectorAll('.shot').forEach((b) => b.setAttribute('aria-current', b.dataset.id === p.id ? 'true' : 'false'));
  $('nowGroup').textContent = AP[p.ap][0];
  $('nowTitle').textContent = p.title;
  document.title = `${AP[p.ap][0]} · ${p.title} · Tour 360° · Edifício Santa Ana`;
}
const step = (d) => { const i = PANOS.indexOf(want || PANOS[0]); go(PANOS[(i + d + PANOS.length) % PANOS.length].id); };
$('prevShot').addEventListener('click', () => step(-1));
$('nextShot').addEventListener('click', () => step(1));
const menu = $('menu');
function setMenu(open) { menu.classList.toggle('open', open); $('menuBtn').setAttribute('aria-expanded', open); }
$('menuBtn').addEventListener('click', () => setMenu(!menu.classList.contains('open')));
$('welcome').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
addEventListener('hashchange', () => { const id = resolve(location.hash); if (id) go(id, false); });

/* ---------------- laço ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (auto && cur) { yaw += dt * 0.06; dirty = true; }
  if (!pts.size && (Math.abs(vYaw) > 1e-4 || Math.abs(vPitch) > 1e-4)) {
    // inércia ao soltar
    yaw += vYaw; pitch = clamp(pitch + vPitch, -1.45, 1.45);
    const f = Math.exp(-dt * 6); vYaw *= f; vPitch *= f; dirty = true;
  }
  if (held.size) {
    const s = 1.4 * dt;
    if (held.has('l')) yaw += s; if (held.has('r')) yaw -= s;
    if (held.has('u')) pitch = clamp(pitch + s, -1.45, 1.45); if (held.has('d')) pitch = clamp(pitch - s, -1.45, 1.45);
    if (held.has('i')) zoom = clamp(zoom * (1 - dt), 0.45, 1.3); if (held.has('o')) zoom = clamp(zoom * (1 + dt), 0.45, 1.3);
    dirty = true;
  }
  if (fade) {
    fade.t = Math.min(1, fade.t + dt / 0.5);
    mat.opacity = fade.t * fade.t * (3 - 2 * fade.t);
    if (fade.t >= 1) { fade = null; matOld.opacity = 0; matOld.map = null; matOld.needsUpdate = true; }
    dirty = true;
  }
  const f = fovBase * zoom;
  if (Math.abs(camera.fov - f) > 0.01) { camera.fov += (f - camera.fov) * (1 - Math.exp(-dt * 14)); dirty = true; }
  if (!dirty) return;
  dirty = false;
  camera.rotation.set(pitch, yaw, 0);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}

resize();
camera.fov = fovBase;
requestAnimationFrame(frame);
const start = resolve(location.hash);
if (start) go(start);
else { $('loading').classList.remove('on', 'first'); $('welcome').hidden = false; texture(PANOS[0].id).catch(() => {}); }
