// remove faces duplicadas/sobrepostas do MESMO material (coplanares, mesmo sentido), só quando a face
// está inteiramente coberta por outras do mesmo material: nada de buracos. Peças instanciadas ficam como estão.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const [SRC, OUT] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(SRC);
await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization) e.dispose();
const mul = (m, p) => [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const users = new Map();
doc.getRoot().listNodes().forEach((n) => { const m = n.getMesh(); if (m) users.set(m, (users.get(m) || 0) + 1); });
const tris = [], prims = [];
doc.getRoot().listNodes().forEach((n) => {
  const mesh = n.getMesh(); if (!mesh || n.getExtension('EXT_mesh_gpu_instancing') || users.get(mesh) > 1) return;
  const M = n.getWorldMatrix();
  mesh.listPrimitives().forEach((p) => {
    const pos = p.getAttribute('POSITION'), idx = p.getIndices(); if (!idx) return;
    const mat = p.getMaterial()?.getName() || '?'; const pid = prims.length; prims.push({ p, removed: new Set(), count: idx.getCount() / 3 });
    const W = []; for (let i = 0; i < pos.getCount(); i++) W.push(mul(M, pos.getElement(i, [])));
    for (let t = 0; t < idx.getCount() / 3; t++) {
      const a = W[idx.getScalar(3*t)], b = W[idx.getScalar(3*t+1)], c = W[idx.getScalar(3*t+2)];
      const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], w = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      let nx = u[1]*w[2]-u[2]*w[1], ny = u[2]*w[0]-u[0]*w[2], nz = u[0]*w[1]-u[1]*w[0];
      const L = Math.hypot(nx, ny, nz); if (L < 1e-7) continue; nx/=L; ny/=L; nz/=L;
      tris.push({ pid, t, mat, a, b, c, n: [nx, ny, nz], d: nx*a[0]+ny*a[1]+nz*a[2], area: L/2, dead: false });
    }
  });
});
const B = new Map();
for (const t of tris) {
  // baldes vizinhos: o plano pode cair na divisa do arredondamento; usamos chave larga e conferimos depois
  const k = t.mat + '|' + t.n.map((x) => Math.round(x*20)).join(',') + '|' + Math.round(t.d*50);
  if (!B.has(k)) B.set(k, []); B.get(k).push(t);
}
const axes = (n) => (Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? [1, 2] : Math.abs(n[1]) >= Math.abs(n[2]) ? [0, 2] : [0, 1]);
const inTri = (p, t, ax) => { const [x, y] = [p[ax[0]], p[ax[1]]], A = [t.a[ax[0]], t.a[ax[1]]], Bq = [t.b[ax[0]], t.b[ax[1]]], C = [t.c[ax[0]], t.c[ax[1]]];
  const s = (p1, p2, p3) => (p1[0]-p3[0])*(p2[1]-p3[1])-(p2[0]-p3[0])*(p1[1]-p3[1]); const P = [x, y];
  const d1 = s(P, A, Bq), d2 = s(P, Bq, C), d3 = s(P, C, A), e = 1e-9; return !((d1 < -e || d2 < -e || d3 < -e) && (d1 > e || d2 > e || d3 > e)); };
const coplanar = (s, o) => s.n[0]*o.n[0] + s.n[1]*o.n[1] + s.n[2]*o.n[2] > 0.9995 && Math.abs(s.d - o.d) < 0.004;
const samples = (t) => { const g = [0, 1, 2].map((k) => (t.a[k]+t.b[k]+t.c[k])/3); const lerp = (v, f) => [0, 1, 2].map((k) => v[k]*(1-f) + g[k]*f);
  const mid = (u, v) => [0, 1, 2].map((k) => (u[k]+v[k])/2);
  return [g, lerp(t.a, 0.03), lerp(t.b, 0.03), lerp(t.c, 0.03), lerp(mid(t.a, t.b), 0.03), lerp(mid(t.b, t.c), 0.03), lerp(mid(t.c, t.a), 0.03),
    lerp(t.a, 0.5), lerp(t.b, 0.5), lerp(t.c, 0.5)]; };
let removed = 0, removedArea = 0;
for (const list of B.values()) {
  if (list.length < 2) continue;
  list.sort((x, y) => x.area - y.area); // tenta tirar primeiro as menores
  for (const s of list) {
    const others = list.filter((o) => o !== s && !o.dead && coplanar(s, o));
    if (!others.length) continue;
    const ax = axes(s.n);
    // só sai se cada ponto de amostra estiver dentro de outra face viva sobreposta (e a sobreposição for real)
    const overl = others.filter((o) => samples(s).some((p) => inTri(p, o, ax)));
    if (!overl.length) continue;
    if (samples(s).every((p) => overl.some((o) => inTri(p, o, ax)))) { s.dead = true; prims[s.pid].removed.add(s.t); removed++; removedArea += s.area; }
  }
}
for (const P of prims) {
  if (!P.removed.size) continue;
  const idx = P.p.getIndices(), keep = [];
  for (let t = 0; t < P.count; t++) if (!P.removed.has(t)) keep.push(idx.getScalar(3*t), idx.getScalar(3*t+1), idx.getScalar(3*t+2));
  const arr = new Uint32Array(keep);
  P.p.setIndices(doc.createAccessor().setType('SCALAR').setArray(arr).setBuffer(doc.getRoot().listBuffers()[0]));
}
await io.write(OUT, doc);
console.log('triângulos removidos', removed, 'área', removedArea.toFixed(1), 'm2');
