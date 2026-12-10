// Tour pelo projeto: pavimento tipo montado a partir da planta do projeto arquitetônico (PDF).
// Os dados (assets/projeto-tipo.json, em metros) saem de tools/projeto/: paredes pelas cotas do
// desenho, janelas pelo quadro de esquadrias (largura × altura / peitoril), portas com 2,10 m,
// guarda-corpos de vidro de 1,10 m e pé-direito de 2,80 m. Os móveis seguem as imagens do projeto de
// interiores e o mobiliário desenhado no PDF (js/projeto/furnish.js); onde há 360°, ela abre por cima.
// A câmera anda pelo caminho livre (portas e circulação), sem atravessar paredes nem móveis.
import * as THREE from 'three';
import { brandSky } from '../brandsky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { furnish } from './furnish.js';
import { mergeStatic } from '../merge.js';
import { enhanceMaterials } from '../lookdev.js';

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
scene.background = brandSky('plain'); // fundo com a marca Sobanski no horizonte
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
brandSky.onUpdate = mark; // a letra do site carregou: redesenha o fundo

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
// caixas dos cômodos medidas na planta (portas fechadas), por apartamento e área (ou nome)
const BOX = {
  'hall|15,98': [8.48, 5.15, 15.43, 6.2],
  '01|7,82': [0.25, 5.18, 3.17, 9.79], '01|7,96': [0.25, 7.0, 3.17, 9.79], '01|4,59': [3.49, 5.16, 8.19, 5.96],
  '01|7,71': [3.5, 6.27, 6.85, 8.33], '01|8,38': [0.81, 0.23, 3.17, 3.48], '01|2,60': [0.28, 3.8, 2.18, 4.9],
  '01|1,73': [0.15, 0.15, 0.59, 3.5], '01|2,49': [3.49, 8.63, 5.65, 9.78],
  '02|6,92': [10.89, 1.71, 15.44, 4.86], '02|8,51': [13.0, 1.71, 15.44, 4.86], '02|7,89': [3.46, 1.75, 5.71, 4.9],
  '02|7,72': [6.04, 1.74, 9.24, 3.9], '02|2,75': [9.54, 1.74, 10.59, 3.9], '02|2,87': [3.49, 0.24, 5.71, 1.44], '02|2,62': [13.27, 0.23, 15.44, 1.44],
  '03|8,98': [20.28, 1.7, 24.78, 5.3], '03|9,29': [22.0, 1.7, 24.78, 5.3], '03|7,76|QUARTO 01': [25.06, 2.79, 28.41, 4.84],
  '03|7,76|QUARTO 02': [26.16, 0.25, 29.31, 2.5], '03|3,08': [23.72, 0.24, 25.77, 1.44], '03|1,76': [28.72, 2.77, 29.32, 4.82],
  '04|4,27': [8.48, 6.53, 12.2, 8.33], '04|9,32': [11.0, 6.53, 15.43, 8.33], '04|8,57': [15.71, 6.45, 18.71, 8.32], '04|2,64': [7.11, 6.27, 8.16, 8.32],
  '05|8,73': [19.05, 5.53, 24.81, 8.36], '05|9,25': [19.05, 5.53, 22.0, 8.36], '05|7,74': [25.05, 5.11, 28.4, 7.16],
  '05|8,34': [26.08, 7.5, 29.33, 9.8], '05|2,90': [23.7, 8.64, 25.77, 9.79], '05|1,86': [28.74, 5.14, 29.34, 7.19],
};
const rooms = data.rooms.map((r) => {
  // o rótulo fica no alto do cômodo: o centro de referência desce um pouco
  const cz = blocked(r.x, r.z + 0.35) ? r.z : r.z + 0.35;
  const b = BOX[`${r.ap}|${r.area}|${r.name}`] || BOX[`${r.ap}|${r.area}`] || roomBox(r.x, cz);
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

/* ---------------- móveis ---------------- */
const wallSolids = solids.slice();
const isWallW = (x, z) => { const px = x + CX, pz = z + CZ; return data.boxes.some(([a, b, c, d, y0, y1, k]) => k === 'wall' && px >= a - 0.02 && px <= c + 0.02 && pz >= b - 0.02 && pz <= d + 0.02); };
const furn = furnish(scene, { P, H, isWall: isWallW });
const tall = []; // móveis altos (armário, divisória, geladeira): tapam a vista
for (const [a, b, c, d, h] of furn.solids) { const q = [a + CX, b + CZ, c + CX, d + CZ]; solids.push(q); if (h > 1.3) tall.push(q); }
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
for (const r of [furn.root, furn.top, furn.floors]) {
  r.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow && !o.material.transparent; o.receiveShadow = true; } });
  enhanceMaterials(r, { normalScale: 0.4, anisotropy: ANISO });
}
mergeStatic(furn.root); mergeStatic(furn.top);
const wallHit = (x, z) => !inside(x, z) || wallSolids.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d);
const sightHit = (x, z) => wallHit(x, z) || tall.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d);

/* ---------------- caminhos livres (A* numa grade de 10 cm) ---------------- */
const GS = 0.1, GW = Math.ceil(data.w / GS) + 1, GD = Math.ceil(data.d / GS) + 1;
const free = new Uint8Array(GW * GD);
{
  const R = 0.24, ring = [[0, 0]];
  for (let a = 0; a < 12; a++) ring.push([Math.cos(a / 12 * Math.PI * 2) * R, Math.sin(a / 12 * Math.PI * 2) * R]);
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) {
    const x = i * GS, z = j * GS;
    free[j * GW + i] = ring.every(([dx, dz]) => !blocked(x + dx, z + dz)) ? 1 : 0;
  }
}
const cell = (x, z) => [clamp(Math.round(x / GS), 0, GW - 1), clamp(Math.round(z / GS), 0, GD - 1)];
function nearestFree(x, z) {
  const [ci, cj] = cell(x, z);
  for (let r = 0; r < 30; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i = ci + di, j = cj + dj;
    if (i >= 0 && j >= 0 && i < GW && j < GD && free[j * GW + i]) return [i, j];
  }
  return [ci, cj];
}
function findPath(ax, az, bx, bz) {
  const [si, sj] = nearestFree(ax, az), [ti, tj] = nearestFree(bx, bz);
  const N = GW * GD, g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), shut = new Uint8Array(N);
  const s = sj * GW + si, t = tj * GW + ti, h = (k) => Math.hypot(k % GW - ti, ((k / GW) | 0) - tj);
  const heap = [[h(s), s]]; g[s] = 0;
  const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [, k] = pop(); if (shut[k]) continue; shut[k] = 1;
    if (k === t) break;
    const i = k % GW, j = (k / GW) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GD) continue;
      const n = nj * GW + ni; if (!free[n] || shut[n]) continue;
      if (di && dj && (!free[j * GW + ni] || !free[nj * GW + i])) continue; // não corta quina
      const ng = g[k] + (di && dj ? Math.SQRT2 : 1);
      if (ng < g[n]) { g[n] = ng; from[n] = k; push(ng + h(n), n); }
    }
  }
  if (from[t] < 0 && t !== s) return null;
  const pts = []; for (let k = t; k >= 0; k = from[k]) { pts.push([(k % GW) * GS, ((k / GW) | 0) * GS]); if (k === s) break; }
  pts.reverse();
  // corta os degraus da grade: mantém só os pontos necessários (linha de visada livre)
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.04); for (let i = 1; i < n; i++) { const [ci, cj] = cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (!free[cj * GW + ci]) return false; } return true; };
  const out = [[ax, az]]; let a = pts[0];
  for (let i = 1; i < pts.length; i++) if (!clear(a, pts[i])) { a = pts[i - 1]; out.push(a); }
  out.push([bx, bz]);
  return out;
}
const isFree = (x, z) => { const [i, j] = cell(x, z); return !!free[j * GW + i]; };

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
  const [x0, z0, x1, z1] = r.b;
  let cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const diag = Math.hypot(x1 - x0, z1 - z0);
  // o olhar vai para os móveis do cômodo (cama, sofá, cozinha), não para o canto vazio
  const fs = solids.slice(wallSolids.length).filter(([a, b, c, d]) => (a + c) / 2 > x0 && (a + c) / 2 < x1 && (b + d) / 2 > z0 && (b + d) / 2 < z1);
  if (fs.length) {
    let sw = 0, sx = 0, sz = 0;
    for (const [a, b, c, d] of fs) { const w = (c - a) * (d - b); sw += w; sx += w * (a + c) / 2; sz += w * (b + d) / 2; }
    cx = (cx + sx / sw) / 2; cz = (cz + sz / sw) / 2;
  }
  // ponto livre (sem móvel nem parede) longe do centro, do lado de quem chega: vê o cômodo inteiro
  let best = null, bs = -Infinity;
  for (let x = x0 + 0.25; x <= x1 - 0.25; x += 0.1) for (let z = z0 + 0.25; z <= z1 - 0.25; z += 0.1) {
    if (!isFree(x, z)) continue;
    // o alvo (móveis) tem de estar à vista: nada de parede, divisória ou móvel alto no meio
    const dx = cx - x, dz = cz - z, L = Math.hypot(dx, dz) || 1;
    let ok = true; for (let t = 0.3; t < L - 0.7; t += 0.08) if (sightHit(x + dx / L * t, z + dz / L * t)) { ok = false; break; }
    const sc = (ok ? 1 : 0) + L / diag - 0.25 * Math.hypot(x - from[0], z - from[1]) / diag;
    if (sc > bs) { bs = sc; best = [x, z]; }
  }
  const [px, pz] = best || [cx, cz];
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
  ceil.visible = inside; caps.visible = !inside; furn.top.visible = inside;
  mark();
}
// percurso da câmera: dentro do andar, anda pelo caminho livre (portas e circulação) na altura dos
// olhos; entre a vista de cima e um cômodo, desce/sobe na vertical sobre o cômodo (corte sem forro)
function flyTo(pos, look, dur) {
  const p0 = cur.pos.clone(), l0 = cur.look.clone();
  const in0 = p0.y < H, in1 = pos.y < H;
  let pts = [p0, pos.clone()], walk = false;
  if (in0 && in1) {
    const path = findPath(p0.x + CX, p0.z + CZ, pos.x + CX, pos.z + CZ);
    if (path) { pts = path.map(([x, z]) => v3(x, EYE, z)); pts[0] = p0; pts[pts.length - 1] = pos.clone(); walk = true; }
  } else if (in1) pts = [p0, new THREE.Vector3(pos.x, H + 7, pos.z), new THREE.Vector3(pos.x, H - 0.3, pos.z), pos.clone()];
  else if (in0) pts = [p0, new THREE.Vector3(p0.x, H + 7, p0.z), pos.clone()];
  const lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = lens[lens.length - 1];
  const T = calm ? 0.01 : dur ?? (walk ? clamp(0.6 + total / 1.25, 1.0, 9) : clamp(1.2 + total * 0.06, 1.6, 3.6));
  anim = { pts, lens, total, l0, l1: look.clone(), t: 0, T, walk };
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function along(d, out) {
  const { pts, lens } = anim;
  let i = 1; while (i < lens.length - 1 && lens[i] < d) i++;
  const seg = lens[i] - lens[i - 1] || 1;
  return out.lerpVectors(pts[i - 1], pts[i], clamp((d - lens[i - 1]) / seg, 0, 1));
}
const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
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
  for (let i = 1; i < n - 1; i++) if (wallHit(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return true;
  return false;
}

/* ---------------- 360° do projeto de interiores ---------------- */
const panoScene = new THREE.Scene();
const panoCam = new THREE.PerspectiveCamera(75, 1, 0.1, 100);
const panoMat = new THREE.MeshBasicMaterial();
// esfera espelhada em x e vista por fora da face: a imagem não aparece invertida (BackSide espelhava)
const panoGeo = new THREE.SphereGeometry(40, 64, 32); panoGeo.scale(-1, 1, 1);
panoScene.add(new THREE.Mesh(panoGeo, panoMat));
let inPano = false, pyaw = 0, ppitch = 0;
const texLoader = new THREE.TextureLoader();
$('pano').onclick = () => {
  const s = stops[idx]; if (!s.pano) return;
  stopAuto();
  $('loading').classList.add('on'); $('loading').firstElementChild.textContent = 'Abrindo imagem 360°';
  texLoader.load(`assets/pano-${s.pano[0]}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    panoMat.map?.dispose(); panoMat.map = t; panoMat.needsUpdate = true;
    inPano = true; pyaw = Math.PI / 2; ppitch = 0; document.body.classList.add('in-pano'); // começa olhando o centro da imagem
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
    along(e * anim.total, cur.pos);
    if (anim.walk && anim.total > 0.6) {
      // olha para onde anda (um pouco à frente no caminho), saindo do olhar inicial e chegando ao final
      along(Math.min(anim.total, e * anim.total + 1.2), _a);
      _b.subVectors(_a, cur.pos).setY(0);
      if (_b.lengthSq() < 1e-4) _b.subVectors(anim.l1, cur.pos).setY(0);
      _b.normalize().multiplyScalar(2).add(cur.pos).setY(1.45);
      _b.lerp(anim.l0, 1 - smooth(0, 0.22, t)).lerp(anim.l1, smooth(0.72, 1, t));
      cur.look.copy(_b);
    } else cur.look.lerpVectors(anim.l0, anim.l1, anim.walk ? e : smooth(0.35, 1, t));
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
window.__pj = { go, stops, get idx() { return idx; }, cur, mark, applyCam, camera, scene, solids, findPath };
