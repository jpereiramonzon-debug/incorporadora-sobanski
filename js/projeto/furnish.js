// Mobiliário do pavimento tipo, fiel às imagens do projeto de interiores.
// - Cômodos com foto/360°: o ambiente já modelado a partir da imagem (js/tour/scenes.js) é encaixado no
//   cômodo da planta do PDF: girado/espelhado para a cama, a cozinha e a sacada ficarem onde o PDF
//   desenha, e reajustado às medidas reais (os móveis acompanham as paredes, sem deformar).
// - Apartamento 04: montado pela 360° "final studio" e pelo mobiliário desenhado no próprio PDF
//   (banco, mesa oval com 3 cadeiras, cozinha linear na parede da janela, cama com cabeceira a leste).
// - Banheiros: louças nas posições do PDF, acabamento neutro.
// As janelas, portas e paredes são as do PDF: as dos ambientes-fonte são descartadas.
import * as THREE from 'three';
import { ENVS } from '../tour/scenes.js';
import {
  M, TX, rep, glow, fabric, woodM, metal, blackMetal, paint, glass,
  box, rbox, cyl, grp, solid, sofa, bed, headboard, wardrobe, kitchenRun, washer, shellChair,
  tv, ac, rug, spots, frameArt, nightstand, plant, vase,
} from '../tour/kit.js';

const Q = Math.PI / 2;
/* [ambiente-fonte, caixa do cômodo no PDF (x0, z0, x1, z1 em m), giro, espelho, descarte extra] */
const ROOMS = [
  // Apartamento 01
  ['t01-estar', [0.25, 5.18, 3.17, 9.79], Q, false, (bb) => Math.abs((bb.min.x + bb.max.x) / 2 - 0.2) < 0.06 && Math.abs((bb.min.z + bb.max.z) / 2 - 0.55) < 0.12 && bb.max.y < 1.2], // aparador atrás do sofá: não cabe no cômodo real
  ['t01-quarto1', [0.81, 0.23, 3.17, 3.48], -Q, false],
  ['t01-quarto2', [3.5, 6.27, 6.85, 8.33], -Q, false],
  ['t01-varanda', [3.49, 8.63, 5.65, 9.78], 0, false, (bb) => bb.min.x > 1.3],
  // Apartamento 02
  ['t02-estar', [10.89, 1.71, 15.44, 4.86], 0, false],
  ['t01-varanda', [13.27, 0.23, 15.44, 1.44], Math.PI, true, (bb) => bb.min.x > 1.3],
  ['t02-quarto1', [3.46, 1.75, 5.71, 4.9], Q, false],
  ['t02-sacada-q1', [3.49, 0.24, 5.71, 1.44], 0, false, (bb) => bb.min.x > 1.0],
  // Apartamento 03
  ['t03-estar', [20.28, 1.7, 24.78, 5.3], Math.PI, true],
  ['t03-quarto2', [25.06, 2.79, 28.41, 4.84], Math.PI, false, (bb) => bb.max.x < -1.3],
  ['t03-quarto1', [26.16, 0.25, 29.31, 2.5], 0, false],
  // Apartamento 05
  ['t03-estar', [19.05, 5.53, 24.81, 8.36], Q, false],
  ['t03-quarto2', [25.05, 5.11, 28.4, 7.16], 0, true, (bb) => bb.max.x < -1.3],
  ['t03-quarto1', [26.08, 7.5, 29.33, 9.8], Math.PI, true],
];
// banheiros: caixa, parede do vaso (n/s/l/o) e posição do vaso ao longo dela, box do chuveiro, bancada
const BATHS = [
  { b: [0.28, 3.8, 2.18, 4.9], toilet: ['n', 1.25], shower: 'w', sw: 0.72, sink: ['n', 1.85] }, // AP 01
  { b: [9.54, 1.74, 10.59, 3.9], toilet: ['w', 3.0], shower: 'n', sink: ['e', 3.6] }, // AP 02
  { b: [23.72, 0.24, 25.77, 1.44], toilet: ['n', 24.75], shower: 'w', sw: 0.76, sink: ['n', 25.42] }, // AP 03
  { b: [7.11, 6.27, 8.16, 8.32], toilet: ['w', 7.45], shower: 'n', sink: ['s', 7.75] }, // AP 04
  { b: [23.7, 8.64, 25.77, 9.79], toilet: ['s', 24.78], shower: 'w', sw: 0.76, sink: ['s', 25.42] }, // AP 05
];

export function furnish(scene, { P, H, isWall = () => true }) {
  const root = new THREE.Group(), top = new THREE.Group(), floors = new THREE.Group();
  root.name = 'moveis'; top.name = 'forro';
  scene.add(root, top, floors);
  const at = (box, rot = 0, mirror = false) => {
    const piv = new THREE.Group();
    const [x, z] = P((box[0] + box[2]) / 2, (box[1] + box[3]) / 2);
    piv.position.set(x, 0, z); piv.rotation.y = rot; piv.userData.box = true;
    const g = new THREE.Group(); g.userData.box = true; if (mirror) g.scale.x = -1;
    piv.add(g); root.add(piv);
    return g;
  };

  for (const [id, b, rot, mirror, drop] of ROOMS) {
    const g = new THREE.Group(); g.userData.box = true;
    (ENVS[id].build0 || ENVS[id].build)(g);
    const args = g.userData.shellArgs, h0 = args.h ?? 2.65;
    let floorMat = null;
    for (const c of [...g.children]) {
      if (c.userData.shell) { if (c.userData.floor) floorMat = c.material; g.remove(c); } else if (c.userData.window || c.userData.door) g.remove(c);
    }
    const lights = []; g.traverse((o) => { if (o.isLight) lights.push(o); });
    for (const L of lights) { L.parent.remove(L); if (L.target) L.target.parent?.remove(L.target); }
    g.updateMatrixWorld(true);
    const bb = new THREE.Box3();
    for (const c of [...g.children]) {
      bb.setFromObject(c);
      // fora da casca (vista, guarda-corpo do ambiente-fonte): sai; o PDF tem os seus
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      if (bb.isEmpty() || Math.abs(cx) > args.w / 2 + 0.02 || Math.abs(cz) > args.d / 2 + 0.02 || (drop && drop(bb))) g.remove(c);
    }
    g.userData.shellArgs = null;
    cluster(g);
    const W = b[2] - b[0], D = b[3] - b[1];
    const odd = Math.round(Math.abs(rot) / Q) % 2 === 1;
    fit(g, [args.w, args.d], odd ? [D, W] : [W, D]);
    toCeiling(g, h0, H);
    const host = at(b, rot, mirror);
    host.add(g);
    keepInside(g, b, P);
    tidy(g, b, P, isWall);
    if (floorMat) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Q), floorMat);
      const [x, z] = P((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
      f.position.set(x, 0.008, z); f.receiveShadow = true; f.userData.floor = true; floors.add(f);
    }
  }

  studio04(at([8.48, 6.53, 15.43, 8.33]), H);
  { const q = at([15.71, 5.12, 18.71, 8.32]); quarto04(q, H); tidy(q, [15.71, 5.12, 18.71, 8.32], P, isWall); }
  // quarto 7,72 do AP 02: sem imagem de interiores; só a cama desenhada no PDF (cabeceira a oeste)
  {
    const g = at([6.04, 1.74, 9.24, 3.9]);
    bed(g, { x: -0.63, z: 0.23, ry: Q, w: 1.38, l: 1.9, sheet: 0xf1eee8, duvet: 0xe4ded4, throwC: 0xcdbfa9, pillows: [0xf1eee8, 0xe4ded4, 0xd9cdb9], wood: '#cdb99c' });
  }
  for (const s of BATHS) bath(s, P, H, root);

  // peças do forro (spots, pendentes, ar-condicionado) num grupo à parte: somem na vista de cima
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3(), up = [];
  root.traverse((o) => { if (o.isMesh) { bb.setFromObject(o); if (bb.min.y > 1.95 && !o.userData.solidKeep) up.push(o); } });
  for (const o of up) top.attach(o);

  // obstáculos para a câmera (pegada no chão de cada móvel)
  const solids = [];
  root.updateMatrixWorld(true);
  // além do que já é sólido, toda peça de pé no chão (vaso de planta, poltrona, luminária de piso)
  const pieces = new Set();
  const walk = (o) => { for (const c of o.children) { if (c.userData.box || (c.userData.cluster && !c.userData.solid)) walk(c); else pieces.add(c); } };
  walk(root);
  for (const o of pieces) o.userData.floorPiece = true;
  root.traverse((o) => {
    if (!o.userData.solid && !o.userData.floorPiece) return;
    if (o.userData.floorPiece && !o.userData.solid) { bb.setFromObject(o); if (bb.isEmpty() || bb.min.y > 0.3 || bb.max.y < 0.45) return; }
    bb.setFromObject(o);
    if (bb.isEmpty() || bb.max.y < 0.25 || bb.min.y > 1.2) return;
    solids.push([bb.min.x, bb.min.z, bb.max.x, bb.max.z, bb.max.y]);
  });
  return { root, top, floors, solids };
}

/* reajuste às medidas do PDF: o que encosta numa parede acompanha a parede; o que está solto vai
   para a mesma proporção do cômodo (num cômodo menor, os grupos soltos não se atropelam) */
const fitAxis = (min, max, s0, s1) => {
  const h0 = s0 / 2, h1 = s1 / 2, lo = min + h0 < 0.12, hi = h0 - max < 0.12;
  if (lo && hi) return 0;
  if (lo) return h0 - h1;
  if (hi) return h1 - h0;
  const c = (min + max) / 2, half = (max - min) / 2;
  if (s1 >= s0) return Math.abs(c) < s0 * 0.12 ? c * (s1 / s0) - c : Math.sign(c) * (h1 - h0);
  // menor: a folga até as paredes encolhe na proporção
  const g0 = s0 - 2 * half, g1 = Math.max(0, s1 - 2 * half);
  return g0 > 0 ? ((c + h0 - half) * g1 / g0 - h1 + half) - c : -c;
};
function fit(g, [w0, d0], [w1, d1]) {
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  for (const c of g.children) {
    bb.setFromObject(c); if (bb.isEmpty()) continue;
    c.position.x += fitAxis(bb.min.x, bb.max.x, w0, w1);
    c.position.z += fitAxis(bb.min.z, bb.max.z, d0, d1);
  }
}

const major = (c) => { let k = false; c.traverse((o) => { if (['kitchen', 'sofa', 'bed', 'wardrobe'].includes(o.userData.kind)) k = true; }); return k; };
/* peças que se tocam (mesa e cadeiras, cama e criados) andam juntas no reajuste às medidas reais */
function cluster(g, m = 0.06, only = null, alone = false) {
  g.updateMatrixWorld(true);
  const kids = only || g.children.slice(), bb = kids.map((c) => new THREE.Box3().setFromObject(c));
  const par = kids.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const flat = (b) => b.isEmpty() || b.max.y < 0.06;
  for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
    if (flat(bb[i]) || flat(bb[j])) continue;
    if (alone && (major(kids[i]) || major(kids[j]))) continue; // peça principal (cozinha, sofá, cama) fica por si
    const a = bb[i], c = bb[j];
    if (a.min.x - m < c.max.x && c.min.x - m < a.max.x && a.min.z - m < c.max.z && c.min.z - m < a.max.z && a.min.y < c.max.y && c.min.y < a.max.y) par[find(i)] = find(j);
  }
  const groups = new Map();
  kids.forEach((c, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c); });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const q = new THREE.Group(); q.userData.cluster = true;
    if (list.some((c) => c.userData.solid)) q.userData.solid = true;
    g.add(q); for (const c of list) q.attach(c);
  }
}
/* nada atravessa as paredes do PDF: a peça que passa da caixa do cômodo é empurrada para dentro */
function keepInside(g, [x0, z0, x1, z1], P) {
  const [ax, az] = P(x0, z0), [bx, bz] = P(x1, z1), m = 0.015, bb = new THREE.Box3(), p = new THREE.Vector3();
  g.updateWorldMatrix(true, true);
  for (let k = 0; k < g.children.length; k++) {
    const c = g.children[k];
    bb.setFromObject(c); if (bb.isEmpty()) continue;
    const fits = bb.max.x - bb.min.x < bx - ax && bb.max.z - bb.min.z < bz - az;
    if (!fits && c.isGroup && c.userData.cluster) { const kids = [...c.children]; for (const q of kids) g.attach(q); g.remove(c); if (!c.userData.strict) { const before = new Set(g.children); cluster(g, 0.06, kids, true); for (const q of g.children) if (!before.has(q)) q.userData.strict = true; } k = -1; continue; } // grupo grande demais: separa só o que não se sobrepõe de fato
    if (!fits && bb.max.y < 0.06) { g.remove(c); k--; continue; } // tapete maior que o cômodo
    if (!fits && c.isMesh) { // painel de parede inteira mais largo que a parede do PDF: encurta
      for (const [ax2, span, room] of [['x', bb.max.x - bb.min.x, bx - ax], ['z', bb.max.z - bb.min.z, bz - az]]) {
        if (span <= room) continue;
        const f = (room - 0.03) / span, lx = new THREE.Vector3(1, 0, 0).transformDirection(c.matrixWorld);
        const alongX = Math.abs(ax2 === 'x' ? lx.x : lx.z) > 0.7;
        if (alongX) c.scale.x *= f; else c.scale.z *= f;
      }
      c.updateMatrixWorld(true); bb.setFromObject(c);
    }
    let dx = 0, dz = 0;
    if (bb.max.x - bb.min.x < bx - ax) dx = Math.max(0, ax + m - bb.min.x) + Math.min(0, bx - m - bb.max.x);
    if (bb.max.z - bb.min.z < bz - az) dz = Math.max(0, az + m - bb.min.z) + Math.min(0, bz - m - bb.max.z);
    if (!dx && !dz) continue;
    c.getWorldPosition(p); p.x += dx; p.z += dz;
    c.position.copy(g.worldToLocal(p)); c.updateMatrixWorld(true);
  }
}

/* arrumação: nada encostado de mau jeito. Cama, cozinha e sofá têm prioridade; o armário precisa de
   45 cm livres na frente (abrir as portas) e de parede inteira atrás (sem porta nem janela): se não
   couber onde está, desliza pela parede, muda de parede ou encurta; outras peças deslizam; o que não
   couber de jeito nenhum sai do cômodo. */
const PR = { bed: 3, kitchen: 3, sofa: 2, wardrobe: 1 };
function kindOf(c, bb) {
  const ks = new Set(); c.traverse((o) => { if (o.userData.kind) ks.add(o.userData.kind); });
  for (const k of ['bed', 'kitchen', 'sofa', 'wardrobe']) if (ks.has(k)) return [k, ks];
  const dx = bb.max.x - bb.min.x, dz = bb.max.z - bb.min.z;
  if (!c.userData.cluster && bb.max.y > 1.9 && Math.min(dx, dz) > 0.4 && Math.min(dx, dz) < 0.75 && Math.max(dx, dz) >= 0.8) return ['wardrobe', ks];
  return ['other', ks];
}
function tidy(g, [x0, z0, x1, z1], P, isWall) {
  const [ax, az] = P(x0, z0), [bx, bz] = P(x1, z1), D = 0.04;
  let CLR = 0.45;
  g.updateWorldMatrix(true, true);
  const box = (c) => new THREE.Box3().setFromObject(c);
  // grupo que junta armário e outra peça principal: separa (cada um é tratado por si)
  for (const c of [...g.children]) {
    if (!c.userData.cluster) continue;
    const [, ks] = kindOf(c, box(c));
    if ((ks.has('wardrobe') && ks.size > 1) || (ks.has('bed') && c.children.length > 1)) { for (const q of [...c.children]) g.attach(q); g.remove(c); }
  }
  g.updateWorldMatrix(true, true);
  const items = [], log = [];
  for (const c of g.children) {
    const bb = box(c);
    if (bb.isEmpty() || bb.max.y < 0.3 || bb.min.y > 0.5 || Math.min(bb.max.x - bb.min.x, bb.max.z - bb.min.z) < 0.08) continue; // painéis de parede ficam
    const [kind] = kindOf(c, bb);
    items.push({ c, kind, pr: PR[kind] ?? 0, r: [bb.min.x, bb.min.z, bb.max.x, bb.max.z] });
  }
  const wallSide = (r) => { const d = [r[0] - ax, bx - r[2], r[1] - az, bz - r[3]]; return d.indexOf(Math.min(...d)); }; // 0 O, 1 L, 2 N, 3 S
  const NRM = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // normal para dentro, por parede
  const front = (r, side) => side === 0 ? [r[2], r[1], r[2] + CLR, r[3]] : side === 1 ? [r[0] - CLR, r[1], r[0], r[3]] : side === 2 ? [r[0], r[3], r[2], r[3] + CLR] : [r[0], r[1] - CLR, r[2], r[1]];
  const hit = (a, b) => a[0] < b[2] - D && b[0] < a[2] - D && a[1] < b[3] - D && b[1] < a[3] - D;
  const SIDE = 0.12; // folga nas laterais do armário (não encosta na cama nem no criado)
  const zones = (it, r = it.r, side = it.side) => (it.kind === 'wardrobe' ? [side < 2 ? [r[0], r[1] - SIDE, r[2], r[3] + SIDE] : [r[0] - SIDE, r[1], r[2] + SIDE, r[3]], front(r, side)] : [r]);
  const inRoom = (r) => r[0] >= ax - 0.08 && r[2] <= bx + 0.08 && r[1] >= az - 0.08 && r[3] <= bz + 0.08;
  // peças soltas (mesa, cadeiras, aparador) só se afastam das principais: cadeira sob a mesa é o normal
  const ar = (r) => (r[2] - r[0]) * (r[3] - r[1]);
  const free = (it, r, side, placed) => inRoom(r) && placed.every((q) => ((it.pr === 0 && q.pr === 0) || (it.kind === 'bed') !== (q.kind === 'bed')) && Math.min(ar(it.r), ar(q.r)) < 0.35 || zones(it, r, side).every((a) => zones(q).every((b) => !hit(a, b))));
  const backed = (r, side) => { // parede inteira atrás (sem vão de porta ou janela)
    const along = side < 2 ? [r[1], r[3]] : [r[0], r[2]];
    for (let t = along[0] + 0.05; t <= along[1] - 0.05; t += 0.1) {
      // a caixa do cômodo fica a até ~15 cm da face da parede: procura a parede logo atrás
      const at = (e) => (side === 0 ? [ax - e, t] : side === 1 ? [bx + e, t] : side === 2 ? [t, az - e] : [t, bz + e]);
      if (![0.06, 0.13, 0.2].some((e) => isWall(...at(e)))) return false;
    }
    return true;
  };
  const m4 = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const place = (it, r, side) => { // move (gira e encurta, se for o caso) a peça para o retângulo r
    const o = it.r, ocx = (o[0] + o[2]) / 2, ocz = (o[1] + o[3]) / 2, ncx = (r[0] + r[2]) / 2, ncz = (r[1] + r[3]) / 2;
    const ang = (n) => Math.atan2(n[0], n[1]);
    const dRot = it.kind === 'wardrobe' ? ang(NRM[side]) - ang(NRM[it.side]) : 0;
    const oLen = it.kind === 'wardrobe' ? (it.side < 2 ? o[3] - o[1] : o[2] - o[0]) : 1;
    const nLen = it.kind === 'wardrobe' ? (side < 2 ? r[3] - r[1] : r[2] - r[0]) : 1;
    const k = nLen / oLen;
    m4.makeTranslation(-ocx, 0, -ocz).premultiply(new THREE.Matrix4().makeRotationY(dRot))
      .premultiply(new THREE.Matrix4().makeScale(side < 2 ? 1 : k, 1, side < 2 ? k : 1)).premultiply(new THREE.Matrix4().makeTranslation(ncx, 0, ncz));
    const w = it.c.matrixWorld.clone().premultiply(m4);
    inv.copy(g.matrixWorld).invert();
    w.premultiply(inv).decompose(it.c.position, it.c.quaternion, it.c.scale);
    it.c.updateMatrixWorld(true);
    it.r = r; it.side = side;
  };
  for (const it of items) it.side = wallSide(it.r);
  items.sort((a, b) => b.pr - a.pr);
  const placed = [];
  for (const it of items) {
    if (it.pr >= 2 || (free(it, it.r, it.side, placed) && (it.kind !== 'wardrobe' || backed(it.r, it.side)))) { placed.push(it); continue; }
    const o = it.r, w = o[2] - o[0], d = o[3] - o[1];
    let best = null, cost = Infinity;
    const tryR = (r, side, c) => { if (c < cost && free(it, r, side, placed) && (it.kind !== 'wardrobe' || backed(r, side))) { best = [r, side]; cost = c; } };
    if (it.kind === 'wardrobe') for (const clr of [0.45, 0.35]) {
      if (best) break;
      CLR = clr;
      const dep = it.side < 2 ? w : d, len0 = it.side < 2 ? d : w, ocx = (o[0] + o[2]) / 2, ocz = (o[1] + o[3]) / 2;
      for (let side = 0; side < 4; side++) {
        const wl = side < 2 ? bz - az : bx - ax;
        for (let L = Math.min(len0, wl - 0.04); L >= 0.9; L -= 0.1) {
          for (let t = 0.02; t + L <= wl - 0.02; t += 0.05) {
            const r = side === 0 ? [ax, az + t, ax + dep, az + t + L] : side === 1 ? [bx - dep, az + t, bx, az + t + L] : side === 2 ? [ax + t, az, ax + t + L, az + dep] : [ax + t, bz - dep, ax + t + L, bz];
            tryR(r, side, Math.hypot((r[0] + r[2]) / 2 - ocx, (r[1] + r[3]) / 2 - ocz) + (len0 - L) * 2 + (side === it.side ? 0 : 0.4));
          }
        }
      }
      CLR = 0.45;
    } else {
      for (let dx = -0.6; dx <= 0.6; dx += 0.05) for (let dz = -0.6; dz <= 0.6; dz += 0.05) tryR([o[0] + dx, o[1] + dz, o[2] + dx, o[3] + dz], it.side, Math.hypot(dx, dz));
    }
    if (best) { place(it, best[0], best[1]); placed.push(it); log.push('move ' + it.kind); } else { g.remove(it.c); log.push('drop ' + it.kind + ' ' + it.r.map((v) => v.toFixed(2))); }
  }
  void log;
  {
  }
}

/* pé-direito do PDF (2,80): o que encosta no forro sobe; o que vai do piso ao forro estica */
function toCeiling(g, h0, H) {
  const dh = H - h0, bb = new THREE.Box3();
  const fix = (o) => {
    bb.setFromObject(o);
    if (bb.isEmpty() || bb.max.y < h0 - 0.06) return;
    if (bb.min.y > 1.95) { o.position.y += dh; return; }
    if (!o.isMesh && o.children.length) { for (const c of [...o.children]) fix(c); return; }
    const y0 = bb.min.y < 0.15 ? 0 : bb.min.y, s = (H - y0) / (bb.max.y - y0);
    o.position.y = y0 + (o.position.y - y0) * s; o.scale.y *= s;
  };
  g.updateMatrixWorld(true);
  for (const c of [...g.children]) fix(c);
}

/* ---------------- Apartamento 04: sala e cozinha (360° "final studio" + PDF) ---------------- */
let leafTex = null;
function leafTile() { // revestimento da cozinha: cerâmica branca com folhas verde-sálvia (como na 360°)
  if (leafTex) return leafTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f2efe8'; x.fillRect(0, 0, 256, 256);
  const cols = ['#a9bfa3', '#c7d6c0', '#8fa98a'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const cx = i * 64 + 32, cy = j * 64 + 32, r = ((i * 3 + j * 5) % 4) * Q;
    x.save(); x.translate(cx, cy); x.rotate(r);
    x.fillStyle = cols[(i + j) % 3];
    x.beginPath(); x.moveTo(-26, 26); x.quadraticCurveTo(-26, -26, 26, -26); x.quadraticCurveTo(10, 10, -26, 26); x.fill();
    x.restore();
    x.strokeStyle = 'rgba(160,150,135,.45)'; x.lineWidth = 2; x.strokeRect(i * 64, j * 64, 64, 64);
  }
  leafTex = new THREE.CanvasTexture(c); leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.wrapS = leafTex.wrapT = THREE.RepeatWrapping; leafTex.anisotropy = 4;
  return leafTex;
}
function studio04(g, H) {
  // cômodo de 6,95 × 1,80 m: x de -3,475 a 3,475; parede da janela (sul) em z = +0,90
  const S = 0.9, wood = '#b98a5e', terra = 0xb8664a;
  // banco estofado terracota com base de madeira encostado na parede sul (PDF: x 8,50–10,63)
  const bx = -2.39, bl = 2.13;
  const bn = solid(grp(g, bx, 0, S - 0.3));
  box(bn, woodM(wood, bl / 1.2, 0.4), bl, 0.42, 0.56, 0, 0, 0);
  rbox(bn, fabric(terra, 2), bl - 0.02, 0.1, 0.52, 0.04, 0, 0.42, 0.01);
  for (let i = 0; i < 3; i++) { const q = rbox(bn, fabric(i === 1 ? 0xc77a5c : terra, 2), bl / 3 - 0.04, 0.42, 0.12, 0.05, -bl / 3 + i * bl / 3, 0.5, 0.22); q.rotation.x = 0.18; }
  // lambri de madeira atrás do banco e quadros
  box(g, woodM(wood, 2, 0.8), 2.95, 1.0, 0.025, -2.0, 0, S - 0.012, { cast: false });
  frameArt(g, { x: -2.85, y: 1.85, z: S - 0.02, ry: Math.PI, w: 0.5, h: 0.65, seed: 3 });
  frameArt(g, { x: -2.2, y: 1.8, z: S - 0.02, ry: Math.PI, w: 0.42, h: 0.55, seed: 5 });
  // mesa oval de madeira (PDF: 1,50 × 0,86, encostada no banco) com 3 cadeiras terracota
  const mx = -0.49, mz = S - 0.43;
  const mesa = solid(grp(g, mx, 0, mz));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.035, 48).scale(1.5, 1, 0.86), woodM(wood, 1, 1));
  top.position.y = 0.74; top.castShadow = top.receiveShadow = true; mesa.add(top);
  cyl(mesa, woodM(wood), 0.1, 0.24, 0.73, 0, 0, 0, { seg: 32 });
  for (const [x, ry] of [[-1.2, 0.5], [-0.49, 0], [0.22, -0.5]]) shellChair(g, { x, z: mz - 0.74 + Math.abs(x - mx) * 0.3, ry, color: terra, legs: 'brass' });
  rug(g, { x: -1.4, z: 0.1, w: 2.6, d: 1.5, color: 0xdccdb5 });
  // cozinha linear sob a janela: base amadeirada, tampo claro, aéreos brancos, revestimento de folhas
  const k0 = 0.95, k1 = 3.475, len = k1 - k0, kx = (k0 + k1) / 2;
  const kit = kitchenRun(g, { len, x: kx, z: S - 0.3, ry: Math.PI, base: 0xa77c54, counter: 0xf1eee9, upper: 'white', wood, backsplash: 'subway', sinkAt: -(3.17 - kx), cooktopAt: -(1.985 - kx), ovenAt: -(1.985 - kx), h: H, upperFrom: 1.6 });
  const white = M(0xf4f2ee, { roughness: 0.42 });
  kit.traverse((o) => { if (o.isMesh && o.material.color?.getHex() === 0xa77c54) { if (o.position.y > 1.3) o.material = white; else o.material = woodM(wood, len / 1.2, 1); } });
  // os aéreos ficam só fora da janela (a janela J16 fica sobre a pia)
  const bs = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.69), M(0xffffff, { map: rep(leafTile(), len / 0.6, 0.69 / 0.6), roughness: 0.35 }));
  bs.position.set(kx, 0.91 + 0.345, S - 0.018); bs.rotation.y = Math.PI; g.add(bs);
  // lavadora sob o tampo, junto da mesa (360°)
  washer(g, { x: 0.63, z: S - 0.31, ry: Math.PI });
  box(g, M(0xf1eee9, { roughness: 0.2 }), 0.64, 0.03, 0.62, 0.63, 0.88, S - 0.31);
  // TV na parede norte, sobre painel de madeira, em frente ao banco
  box(g, woodM(wood, 1.2, 2.2), 1.5, H, 0.03, -2.45, 0, -S + 0.015, { cast: false });
  tv(g, { x: -2.45, y: 1.55, z: -S + 0.035, w: 1.1 });
  ac(g, { x: -3.465, z: -0.2, y: 2.35, ry: Q });
  spots(g, [[-2.4, 0], [-0.5, 0], [1.5, 0], [2.9, 0]], H);
}

/* ---------------- Apartamento 04: quarto (foto + PDF) ---------------- */
function quarto04(g, H) {
  // 3,00 × 3,20 m: x de -1,5 a 1,5 (leste = +1,5); z de -1,6 a 1,6 (janela ao sul)
  const E = 1.5;
  // painel de mármore verde atrás da cama, cabeceira cinza estofada com LED
  box(g, M(0xffffff, { map: rep(TX.concrete('#7d9886'), 1, 2), roughness: 0.16, metalness: 0.02 }), 0.025, H, 1.6, E - 0.0125, 0, 0.78, { cast: false });
  headboard(g, { w: 1.5, h: 1.1, x: E - 0.075, y: 0.25, z: 0.88, ry: -Q, color: 0x9a9b9c });
  box(g, glow(0xffd9a3, 3), 0.01, 0.006, 1.45, E - 0.04, 1.4, 0.88, { cast: false });
  bed(g, { x: E - 0.13 - 0.95, z: 0.88, ry: -Q, w: 1.38, l: 1.9, sheet: 0xf2f0ec, duvet: 0xdedcd8, throwC: 0x8f9a92, pillows: [0xa8a9aa, 0xf2f0ec, 0xdedcd8], wood: '#bfbab3' });
  nightstand(g, { x: E - 0.25, z: -0.1, ry: -Q, wood: '#e9e6e0', w: 0.42 });
  vase(g, { x: E - 0.25, z: -0.1, y: 0.55, color: 0xeeeae2, glassy: false, h: 0.18 });
  // guarda-roupa branco estilo shaker na parede norte
  wardrobe(g, { x: 0.62, z: -1.6 + 0.3, w: 1.7, doors: 3, color: 0xf3f1ec, handle: 'black', h: 2.45 });
  rug(g, { x: -0.2, z: 0.85, w: 1.2, d: 1.9, color: 0xe3ddd2 });
  spots(g, [[-0.4, -0.4], [0.4, 0.6]], H);
}

/* ---------------- banheiros ---------------- */
const tile = () => M(0xffffff, { map: rep(TX.porcelain('#e6e3de'), 1.5, 1.5), roughness: 0.25 });
function bath({ b, toilet, shower, sink, sw = 0.85 }, P, H, root) {
  const [x0, z0, x1, z1] = b, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
  const g = new THREE.Group(); g.userData.box = true; const [px, pz] = P(cx, cz); g.position.set(px, 0, pz); root.add(g);
  const L = (x, z) => [x - cx, z - cz];
  // revestimento até 2,10 m nas quatro paredes
  const t = tile();
  for (const [ww, xx, zz, ry] of [[w, 0, -d / 2 + 0.006, 0], [w, 0, d / 2 - 0.006, Math.PI], [d, -w / 2 + 0.006, 0, Q], [d, w / 2 - 0.006, 0, -Q]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, 2.1), t); m.position.set(xx, 1.05, zz); m.rotation.y = ry; m.receiveShadow = true; g.add(m);
  }
  // parede -> (posição, giro para olhar para dentro)
  const onWall = (side, along, off) => {
    if (side === 'n') return [L(along, z0)[0], -d / 2 + off, 0];
    if (side === 's') return [L(along, z1)[0], d / 2 - off, Math.PI];
    if (side === 'w') return [-w / 2 + off, L(x0, along)[1], Q];
    return [w / 2 - off, L(x1, along)[1], -Q];
  };
  // box de vidro com chuveiro numa ponta
  const sx = shower === 'w' ? -w / 2 + sw : shower === 'e' ? w / 2 - sw : null;
  const sz = shower === 'n' ? -d / 2 + sw : shower === 's' ? d / 2 - sw : null;
  const gl = glass({ opacity: 0.16 });
  if (sx !== null) { box(g, gl, 0.01, 1.95, d - 0.04, sx, 0.02, 0, { cast: false }); box(g, blackMetal(), 0.02, 0.02, d, sx, 1.97, 0, { cast: false }); }
  else { box(g, gl, w - 0.04, 1.95, 0.01, 0, 0.02, sz, { cast: false }); box(g, blackMetal(), w, 0.02, 0.02, 0, 1.97, sz, { cast: false }); }
  const shx = sx !== null ? (sx + (shower === 'w' ? -w / 2 : w / 2)) / 2 : 0, shz = sz !== null ? (sz + (shower === 'n' ? -d / 2 : d / 2)) / 2 : 0;
  const head = grp(g, shower === 'w' ? -w / 2 : shower === 'e' ? w / 2 : shx, 0, shower === 'n' ? -d / 2 : shower === 's' ? d / 2 : shz);
  const inward = shower === 'w' ? [1, 0] : shower === 'e' ? [-1, 0] : shower === 'n' ? [0, 1] : [0, -1];
  if (shower === 'w' || shower === 'e') head.position.z = 0; else head.position.x = 0;
  box(head, blackMetal(), 0.02, 0.02, 0.02, 0, 2.05, 0, { cast: false });
  const arm = box(head, blackMetal(), Math.abs(inward[0]) * 0.32 + 0.015, 0.015, Math.abs(inward[1]) * 0.32 + 0.015, inward[0] * 0.16, 2.08, inward[1] * 0.16, { cast: false });
  cyl(head, blackMetal(), 0.1, 0.1, 0.012, inward[0] * 0.32, 2.05, inward[1] * 0.32, { cast: false });
  void arm;
  box(g, M(0x9a958e, { roughness: 0.4 }), Math.abs(inward[0]) ? 0.5 : 0.04, 0.002, Math.abs(inward[0]) ? 0.04 : 0.5, shx, 0.012, shz, { cast: false }); // ralo linear
  // vaso sanitário com caixa acoplada
  {
    const [x, z, ry] = onWall(toilet[0], toilet[1], 0);
    const v = solid(grp(g, x, 0, z, ry)), por = M(0xf7f7f5, { roughness: 0.12 });
    rbox(v, por, 0.36, 0.38, 0.17, 0.04, 0, 0.42, 0.1);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.4, 32).scale(1, 1, 1.25), por);
    bowl.position.set(0, 0.2, 0.42); bowl.castShadow = true; v.add(bowl);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 32).scale(1, 1, 1.25), por);
    seat.position.set(0, 0.41, 0.42); v.add(seat);
    box(v, metal(0xc9c9cb, 0.25), 0.05, 0.01, 0.02, 0, 0.8, 0.1, { cast: false });
  }
  // bancada com cuba de apoio e espelho
  {
    const [x, z, ry] = onWall(sink[0], sink[1], 0);
    const v = solid(grp(g, x, 0, z, ry));
    const vw = 0.6;
    box(v, woodM('#b98a5e', 0.6, 0.5), vw, 0.45, 0.45, 0, 0.42, 0.225);
    box(v, M(0xf1eee9, { roughness: 0.2 }), vw, 0.03, 0.46, 0, 0.87, 0.23);
    const cuba = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.12, 40, 1, true), M(0xf7f7f5, { roughness: 0.12, side: THREE.DoubleSide }));
    cuba.position.set(0, 0.96, 0.24); v.add(cuba);
    cyl(v, blackMetal(), 0.012, 0.012, 0.25, 0, 0.9, 0.06);
    box(v, blackMetal(), 0.015, 0.015, 0.12, 0, 1.13, 0.11);
    const mir = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), M(0xd9e0e3, { metalness: 1, roughness: 0.04 }));
    mir.position.set(0, 1.6, 0.012); v.add(mir);
    box(v, glow(0xffd9a3, 2), 0.5, 0.01, 0.01, 0, 1.97, 0.05, { cast: false });
  }
  spots(g, [[0, 0]], H);
}
