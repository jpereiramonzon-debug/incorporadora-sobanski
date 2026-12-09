// Tour pelo projeto: pavimento tipo montado a partir da planta do projeto arquitetônico (PDF).
// Os dados (assets/projeto-tipo.json, em metros) saem de tools/projeto/: paredes pelas cotas do
// desenho, janelas pelo quadro de esquadrias (largura × altura / peitoril), portas com 2,10 m,
// guarda-corpos de vidro de 1,10 m e pé-direito de 2,80 m. Nada de móveis ou acabamentos inventados:
// onde há imagem 360° do projeto de interiores, ela abre por cima do modelo.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EYE = 1.6;

/* ---------------- textos ---------------- */
const TYPE = { '01': 'Tipo 01', '02': 'Tipo 02', '03': 'Tipo 03', '04': 'Tipo 04', '05': 'Tipo 05' };
const nice = (n) => {
  if (n === 'BWC') return 'Banheiro';
  if (n === 'CIRCULAÇÃO') return 'Circulação';
  return n.charAt(0) + n.slice(1).toLowerCase().replace(/ de /, ' de ');
};
const ORDER = (n) => (n.startsWith('SALA') ? 1 : n === 'COZINHA' ? 2 : n === 'CIRCULAÇÃO' ? 3 : n.startsWith('QUARTO') ? 4 : n === 'BWC' ? 5 : 6);
// imagens 360° do projeto de interiores, por apartamento e área do cômodo na planta
const PANO = {
  '01|7,82': ['ap01-sala', 'Apartamento 01 · sala e cozinha'], '01|7,96': ['ap01-sala', 'Apartamento 01 · sala e cozinha'],
  '01|8,38': ['ap01-quarto2', 'Apartamento 01 · quarto com sacada'], '01|7,71': ['ap01-quarto', 'Apartamento 01 · quarto'],
  '02|8,51': ['ap02-cozinha', 'Apartamento 02 · cozinha e sala'], '02|6,92': ['ap02-cozinha', 'Apartamento 02 · cozinha e sala'],
  '02|7,89': ['ap02-quarto1', 'Apartamento 02 · quarto com sacada'],
  '04|4,27': ['ap04-sala', 'Apartamento 04 · sala e cozinha'], '04|9,32': ['ap04-sala', 'Apartamento 04 · sala e cozinha'],
};

/* ---------------- render ---------------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', 'Pavimento tipo em 3D. Arraste para olhar; setas para trocar de ponto.');
stage.prepend(canvas);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe5e8);
scene.fog = new THREE.Fog(0xdfe5e8, 40, 140);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
scene.add(new THREE.HemisphereLight(0xfffaf2, 0xa39883, 1.45));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

let dirty = true;
const mark = () => { dirty = true; };

/* ---------------- modelo ---------------- */
const data = await fetch('assets/projeto-tipo.json').then((r) => r.json());
const H = data.h, CX = data.w / 2, CZ = data.d / 2;
const P = (x, z) => [x - CX, z - CZ]; // planta (origem no canto) -> cena (origem no centro)

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
const MAT = {
  wall: M(0xf4f1eb, { roughness: 0.93 }),
  cap: new THREE.MeshBasicMaterial({ color: 0x34312d }),
  floor: M(0xe3ddd3, { roughness: 0.38 }),
  wood: M(0xcdae88, { roughness: 0.62 }),
  wet: M(0xd8d5cf, { roughness: 0.3 }),
  slab: M(0x9a948a),
  ceil: M(0xf7f5f1, { roughness: 1, side: THREE.BackSide }),
  frame: M(0x1d1d1f, { roughness: 0.45, metalness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfe0e6, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.4 }),
  ground: M(0x8b9468, { roughness: 1 }),
};
const geos = { wall: [], cap: [], frame: [], glass: [] };
const boxGeo = (x0, y0, z0, x1, y1, z1) => {
  const g = new THREE.BoxGeometry(Math.max(x1 - x0, 0.001), Math.max(y1 - y0, 0.001), Math.max(z1 - z0, 0.001));
  const [x, z] = P((x0 + x1) / 2, (z0 + z1) / 2);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
};
// colisão em 2D (para os raios de câmera e o andar com clique)
const solids = [];
for (const [x0, z0, x1, z1, y0, y1, k] of data.boxes) {
  geos.wall.push(boxGeo(x0, y0, z0, x1, y1, z1));
  if (y1 >= H - 0.001) geos.cap.push(boxGeo(x0, H, z0, x1, H + 0.012, z1)); // corte das paredes na vista de cima
  if (k === 'wall') solids.push([x0, z0, x1, z1]);
}
for (const [x0, z0, x1, z1, y0, y1, id] of data.glass) {
  const alongX = x1 - x0 > z1 - z0;
  const rail = id === 'GC';
  // vidro no meio da espessura da parede, com caixilho preto (como nas imagens do projeto)
  const t = 0.012;
  if (alongX) {
    const zm = (z0 + z1) / 2;
    geos.glass.push(boxGeo(x0, y0, zm - t, x1, y1, zm + t));
    if (rail) geos.frame.push(boxGeo(x0, y1 - 0.02, zm - 0.025, x1, y1 + 0.02, zm + 0.025));
    else {
      const f = 0.045;
      geos.frame.push(boxGeo(x0, y0, zm - 0.03, x1, y0 + f, zm + 0.03), boxGeo(x0, y1 - f, zm - 0.03, x1, y1, zm + 0.03),
        boxGeo(x0, y0, zm - 0.03, x0 + f, y1, zm + 0.03), boxGeo(x1 - f, y0, zm - 0.03, x1, y1, zm + 0.03), boxGeo((x0 + x1) / 2 - 0.02, y0, zm - 0.03, (x0 + x1) / 2 + 0.02, y1, zm + 0.03));
    }
  } else {
    const xm = (x0 + x1) / 2;
    geos.glass.push(boxGeo(xm - t, y0, z0, xm + t, y1, z1));
    if (rail) geos.frame.push(boxGeo(xm - 0.025, y1 - 0.02, z0, xm + 0.025, y1 + 0.02, z1));
    else {
      const f = 0.045;
      geos.frame.push(boxGeo(xm - 0.03, y0, z0, xm + 0.03, y0 + f, z1), boxGeo(xm - 0.03, y1 - f, z0, xm + 0.03, y1, z1),
        boxGeo(xm - 0.03, y0, z0, xm + 0.03, y1, z0 + f), boxGeo(xm - 0.03, y0, z1 - f, xm + 0.03, y1, z1), boxGeo(xm - 0.03, y0, (z0 + z1) / 2 - 0.02, xm + 0.03, y1, (z0 + z1) / 2 + 0.02));
    }
  }
  if (!rail) solids.push([x0, z0, x1, z1]);
}
const meshOf = (list, mat, o = {}) => {
  const m = new THREE.Mesh(mergeGeometries(list, false), mat);
  m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true;
  scene.add(m); return m;
};
meshOf(geos.wall, MAT.wall);
const caps = meshOf(geos.cap, MAT.cap, { cast: false, receive: false });
meshOf(geos.frame, MAT.frame);
const glassMesh = meshOf(geos.glass, MAT.glass, { cast: false, receive: false });
glassMesh.renderOrder = 2;

// laje, piso e forro seguem o contorno do prédio (com os recuos da planta)
const rectGeo = (y, h, grow = 0) => mergeGeometries(data.floor.map(([x0, z0, x1, z1]) => boxGeo(x0 - grow, y, z0 - grow, x1 + grow, y + h, z1 + grow)));
const slab = new THREE.Mesh(rectGeo(-0.14, 0.139, 0.05), MAT.slab); slab.receiveShadow = true; scene.add(slab);
const floor = new THREE.Mesh(rectGeo(-0.002, 0.003), MAT.floor); floor.receiveShadow = true; scene.add(floor);
const ceil = new THREE.Mesh(rectGeo(H, 0.02, 0.05), MAT.ceil); scene.add(ceil);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), MAT.ground);
ground.position.y = -3.0; ground.receiveShadow = true; scene.add(ground); // o pavimento tipo começa a +3,00

/* ---------------- cômodos ---------------- */
const inside = (x, z) => data.floor.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d);
const blocked = (x, z) => !inside(x, z) || solids.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d);
function roomBox(x, z, lim = 4.2) {
  const st = 0.05, out = [];
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let t = 0; while (t < lim && !blocked(x + dx * (t + st), z + dz * (t + st))) t += st;
    out.push(t);
  }
  return [x - out[0], z - out[2], x + out[1], z + out[3]];
}
const rooms = data.rooms.map((r) => {
  // o rótulo fica no alto do cômodo: o centro de referência desce um pouco
  const cz = blocked(r.x, r.z + 0.35) ? r.z : r.z + 0.35;
  const b = roomBox(r.x, cz);
  return { ...r, cz, b };
});
const floorOver = { wood: [], wet: [] };
for (const r of rooms) {
  const kind = r.name.startsWith('QUARTO') ? 'wood' : /BWC|SACADA|VARANDA/.test(r.name) ? 'wet' : null;
  if (!kind || !r.b) continue;
  const [x0, z0, x1, z1] = r.b;
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
  const [x, z] = P((x0 + x1) / 2, (z0 + z1) / 2);
  g.translate(x, kind === 'wood' ? 0.004 : 0.006, z);
  floorOver[kind].push(g);
}
for (const k of ['wood', 'wet']) if (floorOver[k].length) { const m = new THREE.Mesh(mergeGeometries(floorOver[k]), MAT[k]); m.receiveShadow = true; scene.add(m); }

// sol da tarde entrando pelas janelas
sun.position.set(-14, 22, 18); sun.target.position.set(0, 0, 0);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 70 });
sun.shadow.camera.updateProjectionMatrix();
renderer.shadowMap.needsUpdate = true;

/* ---------------- percurso ---------------- */
const apNames = ['01', '02', '03', '04', '05'];
const apLab = Object.fromEntries(data.aps.map((a) => [a.ap, a]));
const v3 = (x, y, z) => { const [a, b] = P(x, z); return new THREE.Vector3(a, y, b); };
const overview = (side = 1) => {
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  if (camera.aspect < 1) { // retrato: o comprimento do andar fica na vertical da tela
    const dist = clamp((data.w * 0.7) / tanV, 22, 100);
    return { kind: 'over', pos: new THREE.Vector3(side * dist * 0.42, dist * 0.88, side * 0.8), look: new THREE.Vector3(0, -0.5, 0) };
  }
  const dist = clamp((data.w * 0.62) / tanV / camera.aspect, 22, 80);
  return { kind: 'over', pos: new THREE.Vector3(side * dist * 0.12, dist * 0.62, side * dist * 0.62), look: new THREE.Vector3(0, -0.5, 0) };
};
function roomPose(r, from) {
  const [x0, z0, x1, z1] = r.b, m = 0.32;
  const w = x1 - x0, d = z1 - z0;
  const cands = [[x0 + m, z0 + m], [x1 - m, z0 + m], [x0 + m, z1 - m], [x1 - m, z1 - m]];
  if (Math.min(w, d) < 1.3) { // sacada, banheiro estreito: fica numa ponta olhando o comprimento
    cands.length = 0;
    if (w < d) cands.push([(x0 + x1) / 2, z0 + m], [(x0 + x1) / 2, z1 - m]); else cands.push([x0 + m, (z0 + z1) / 2], [x1 - m, (z0 + z1) / 2]);
  }
  const [px, pz] = cands.reduce((a, c) => (Math.hypot(c[0] - from[0], c[1] - from[1]) < Math.hypot(a[0] - from[0], a[1] - from[1]) ? c : a));
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const lx = cx + (cx - px) * 0.7, lz = cz + (cz - pz) * 0.7;
  return { kind: 'room', pos: v3(px, EYE, pz), look: v3(lx, 1.2, lz) };
}
const stops = [];
stops.push({ ...overview(1), group: 'Pavimento tipo', title: 'Vista geral do andar', sub: '5 apartamentos · planta do projeto arquitetônico' });
const hall = rooms.find((r) => r.area === '15,98');
const elev = rooms.find((r) => r.name === 'ELEVADOR');
if (hall) {
  const [x0, z0, x1, z1] = hall.b;
  stops.push({ kind: 'room', pos: v3(x1 - 0.4, EYE, (z0 + z1) / 2), look: v3(x0, 1.3, (z0 + z1) / 2), group: 'Áreas comuns', title: 'Hall do andar', sub: `Circulação · ${hall.area} m² · saída do elevador e da escada`, ap: 'hall' });
}
for (const ap of apNames) {
  const list = rooms.filter((r) => r.ap === ap).sort((a, b) => ORDER(a.name) - ORDER(b.name) || a.name.localeCompare(b.name));
  const lab = apLab[ap];
  if (!list.length || !lab) continue;
  const cx = list.reduce((s, r) => s + r.x, 0) / list.length, cz = list.reduce((s, r) => s + r.cz, 0) / list.length;
  const dx = cx - lab.x, dz = cz - lab.z, L = Math.hypot(dx, dz) || 1;
  stops.push({ kind: 'room', pos: v3(lab.x - dx / L * 0.3, EYE, lab.z - dz / L * 0.3), look: v3(lab.x + dx / L * 3, 1.35, lab.z + dz / L * 3), group: `Apartamento ${ap} · ${TYPE[ap]}`, title: 'Entrada', sub: 'Porta do apartamento no hall do andar', ap, first: true });
  let from = [lab.x, lab.z];
  for (const r of list) {
    const pose = roomPose(r, from);
    stops.push({ ...pose, group: `Apartamento ${ap} · ${TYPE[ap]}`, title: nice(r.name), sub: `${r.area} m² · pé-direito 2,80 m`, ap, pano: PANO[`${ap}|${r.area}`], room: r });
    from = [r.x, r.cz];
  }
}
stops.push({ ...overview(-1), group: 'Pavimento tipo', title: 'Vista final', sub: 'Apartamentos 01 a 05 · do 1º ao 3º pavimento' });

/* ---------------- câmera ---------------- */
const cur = { pos: stops[0].pos.clone(), look: stops[0].look.clone() };
let idx = 0, anim = null, autoplay = false, autoT = 0;
function applyCam() {
  camera.position.copy(cur.pos);
  camera.lookAt(cur.look);
  const inside = cur.pos.y < H - 0.05;
  ceil.visible = inside; caps.visible = !inside;
  mark();
}
function flyTo(pos, look, dur) {
  const p0 = cur.pos.clone(), l0 = cur.look.clone();
  const dist = p0.distanceTo(pos);
  const indoor = p0.y < H && pos.y < H;
  const bump = indoor && dist > 2.2 ? Math.min(3.2, 0.9 + dist * 0.22) : 0; // sobe acima das paredes entre cômodos distantes
  const T = calm ? 0.01 : dur ?? clamp(0.9 + dist * 0.11, 1.1, 3.2);
  anim = { p0, l0, p1: pos.clone(), l1: look.clone(), t: 0, T, bump };
}
function go(i, dur) {
  idx = (i + stops.length) % stops.length;
  const s = stops[idx];
  const t = s.kind === 'over' ? overview(idx === 0 ? 1 : -1) : s;
  flyTo(t.pos, t.look, dur);
  $('nowGroup').textContent = s.group; $('nowTitle').textContent = s.title; $('nowSub').textContent = s.sub;
  $('pano').hidden = !s.pano;
  for (const b of $('aps').children) b.setAttribute('aria-current', String(b.dataset.ap === (s.ap || '')));
  history.replaceState(null, '', s.ap && s.ap !== 'hall' ? `#ap${s.ap}` : location.pathname);
  autoT = 0; mark();
}

/* ---------------- olhar (arrastar) e andar (clique no chão) ---------------- */
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); stopAuto(); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || anim) return;
  const dx = (e.clientX - drag.x) / canvas.clientWidth, dy = (e.clientY - drag.y) / canvas.clientHeight;
  drag.x = e.clientX; drag.y = e.clientY;
  if (inPano) { pyaw += dx * 2.4; ppitch = clamp(ppitch + dy * 1.8, -1.3, 1.3); mark(); return; }
  if (cur.pos.y > H + 1) { // vista de cima: gira em volta do centro do andar
    const off = cur.pos.clone().sub(cur.look);
    const sp = new THREE.Spherical().setFromVector3(off);
    sp.theta -= dx * 3; sp.phi = clamp(sp.phi - dy * 2, 0.15, 1.35);
    cur.pos.copy(cur.look).add(new THREE.Vector3().setFromSpherical(sp));
  } else { // dentro: gira o olhar em volta dos olhos
    const off = cur.look.clone().sub(cur.pos);
    const sp = new THREE.Spherical().setFromVector3(off);
    sp.theta -= dx * 2.6; sp.phi = clamp(sp.phi - dy * 2, 0.35, 2.6);
    cur.look.copy(cur.pos).add(new THREE.Vector3().setFromSpherical(sp));
  }
  applyCam();
});
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  drag = null;
  if (moved > 6 || inPano || anim) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(floor)[0];
  if (!hit) return;
  const px = hit.point.x + CX, pz = hit.point.z + CZ;
  if (blocked(px, pz)) return;
  // anda até o ponto, olhando na mesma direção (ou para frente, vindo de cima)
  const dir = cur.look.clone().sub(cur.pos); dir.y = 0;
  if (cur.pos.y > H || dir.lengthSq() < 1e-4) dir.set(hit.point.x - cur.pos.x, 0, hit.point.z - cur.pos.z);
  dir.normalize();
  const to = new THREE.Vector3(hit.point.x, EYE, hit.point.z);
  flyTo(to, to.clone().add(dir.multiplyScalar(3)).setY(1.35));
});
canvas.addEventListener('wheel', (e) => {
  if (cur.pos.y <= H + 1 || anim) return;
  e.preventDefault();
  const off = cur.pos.clone().sub(cur.look).multiplyScalar(Math.exp(e.deltaY * 0.0012));
  if (off.length() > 8 && off.length() < 90) { cur.pos.copy(cur.look).add(off); applyCam(); }
}, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') { stopAuto(); go(idx + 1); }
  if (e.key === 'ArrowLeft') { stopAuto(); go(idx - 1); }
  if (e.key === 'Escape') { if (inPano) closePano(); $('info').hidden = true; }
});

/* ---------------- interface ---------------- */
$('aps').innerHTML = apNames.map((a) => `<button type="button" data-ap="${a}">AP ${a}</button>`).join('');
$('aps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; stopAuto(); go(stops.findIndex((s) => s.ap === b.dataset.ap && s.first)); });
$('prev').onclick = () => { stopAuto(); go(idx - 1); };
$('next').onclick = () => { stopAuto(); go(idx + 1); };
function stopAuto() { autoplay = false; $('play').setAttribute('aria-pressed', 'false'); }
$('play').onclick = () => { autoplay = !autoplay; $('play').setAttribute('aria-pressed', String(autoplay)); if (autoplay && !anim) go(idx + 1); };
$('infoBtn').onclick = () => { const i = $('info'); i.hidden = !i.hidden; $('infoBtn').setAttribute('aria-expanded', String(!i.hidden)); };
$('infoX').onclick = () => { $('info').hidden = true; $('infoBtn').setAttribute('aria-expanded', 'false'); };

// rótulos dos cômodos (nome e área da planta) e dos apartamentos
const labels = $('labels');
const labs = [
  ...rooms.filter((r) => r.name !== 'ELEVADOR').map((r) => ({ p: v3(r.x, 0.3, r.z + 0.25), ap: r.ap, el: Object.assign(document.createElement('div'), { className: 'pj-lab', innerHTML: `<b>${nice(r.name)}</b><small>${r.area} m²</small>` }) })),
  ...data.aps.map((a) => ({ p: v3(a.x, 0.3, a.z), ap: a.ap, door: true, el: Object.assign(document.createElement('div'), { className: 'pj-lab ap', innerHTML: `<b>AP ${a.ap}</b>` }) })),
];
for (const l of labs) labels.append(l.el);
const tmp = new THREE.Vector3();
function placeLabels() {
  const over = cur.pos.y > H + 1;
  const s = stops[idx], w = canvas.clientWidth, h = canvas.clientHeight;
  for (const l of labs) {
    let show;
    if (over) show = l.door || canvas.clientWidth > 900;
    else {
      tmp.copy(l.p).setY(EYE - 0.15);
      const d = tmp.distanceTo(cur.pos);
      show = !anim && d > 0.8 && d < (l.door ? 6 : 5.5) && (l.door || l.ap === s.ap) && !occluded(l.p);
    }
    if (show) {
      tmp.copy(l.p); if (!over) tmp.y = 1.9;
      tmp.project(camera);
      show = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
      if (show) l.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px) translate(-50%,-50%)`;
    }
    l.el.style.opacity = show ? '1' : '0';
  }
}
function occluded(p) { // há parede entre os olhos e o rótulo? (teste 2D na planta)
  const ax = cur.pos.x + CX, az = cur.pos.z + CZ, bx = p.x + CX, bz = p.z + CZ;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08);
  for (let i = 1; i < n - 1; i++) if (blocked(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return true;
  return false;
}

/* ---------------- 360° do projeto de interiores ---------------- */
const panoScene = new THREE.Scene();
const panoCam = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
const panoMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
panoScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 64, 32), panoMat));
let inPano = false, pyaw = 0, ppitch = 0;
const texLoader = new THREE.TextureLoader();
$('pano').onclick = () => {
  const s = stops[idx]; if (!s.pano) return;
  stopAuto();
  $('loading').classList.add('on'); $('loading').firstElementChild.textContent = 'Abrindo imagem 360°';
  texLoader.load(`assets/pano-${s.pano[0]}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    panoMat.map?.dispose(); panoMat.map = t; panoMat.needsUpdate = true;
    inPano = true; pyaw = 0; ppitch = 0; document.body.classList.add('in-pano');
    $('panoTitle').textContent = s.pano[1]; $('panoBox').hidden = false;
    $('loading').classList.remove('on'); mark();
  });
};
function closePano() { inPano = false; $('panoBox').hidden = true; document.body.classList.remove('in-pano'); mark(); }
$('panoX').onclick = closePano;

/* ---------------- laço ---------------- */
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = panoCam.aspect = w / h;
  // retrato: amplia o campo de visão para manter ~ o mesmo enquadramento horizontal de um cômodo
  camera.fov = camera.aspect < 1 ? clamp(2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(34)) / camera.aspect)), 60, 82) : 62;
  panoCam.fov = camera.aspect < 1 ? 85 : 72;
  camera.updateProjectionMatrix(); panoCam.updateProjectionMatrix();
  mark();
}
addEventListener('resize', resize);
resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (anim) {
    anim.t += dt / anim.T;
    const t = Math.min(1, anim.t), e = ease(t);
    cur.pos.lerpVectors(anim.p0, anim.p1, e);
    cur.pos.y += anim.bump * Math.sin(Math.PI * e);
    cur.look.lerpVectors(anim.l0, anim.l1, e);
    cur.look.y += anim.bump * 0.6 * Math.sin(Math.PI * e);
    applyCam();
    if (t >= 1) { anim = null; mark(); }
  } else if (autoplay && !inPano) {
    autoT += dt;
    if (autoT > 4.2) go(idx + 1);
  }
  if (dirty) {
    dirty = false;
    if (inPano) {
      panoCam.rotation.set(0, 0, 0); panoCam.rotation.order = 'YXZ';
      panoCam.rotation.y = pyaw; panoCam.rotation.x = ppitch;
      renderer.render(panoScene, panoCam);
    } else {
      renderer.render(scene, camera);
      placeLabels();
    }
  }
  requestAnimationFrame(frame);
}
applyCam();
const hashAp = /^#ap(0[1-5])$/.exec(location.hash)?.[1];
go(hashAp ? stops.findIndex((s) => s.ap === hashAp && s.first) : 0, hashAp ? 2.4 : 0.01);
requestAnimationFrame(frame);
requestAnimationFrame(() => $('loading').classList.remove('on'));
window.__pj = { go, stops, get idx() { return idx; }, cur, mark, applyCam };
