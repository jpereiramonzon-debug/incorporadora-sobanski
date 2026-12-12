// acha triângulos coplanares sobrepostos (mesma face, mesmo sentido) entre peças do prédio
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
await doc.transform(dequantize());
const mul = (m, p) => [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12], m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13], m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const tris = []; // [nodeIdx, primIdx, mat, a,b,c, n, d, area]
doc.getRoot().listNodes().forEach((n, ni) => {
  const mesh = n.getMesh(); if (!mesh || n.getExtension('EXT_mesh_gpu_instancing')) return;
  const M = n.getWorldMatrix();
  mesh.listPrimitives().forEach((p, pi) => {
    const pos = p.getAttribute('POSITION'), idx = p.getIndices(); const mat = p.getMaterial()?.getName();
    const cnt = idx ? idx.getCount() : pos.getCount(); const v = [];
    for (let i = 0; i < cnt; i += 3) {
      const ia = idx ? idx.getScalar(i) : i, ib = idx ? idx.getScalar(i+1) : i+1, ic = idx ? idx.getScalar(i+2) : i+2;
      const a = mul(M, pos.getElement(ia, [])), b = mul(M, pos.getElement(ib, [])), c = mul(M, pos.getElement(ic, []));
      const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], w = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      let nx = u[1]*w[2]-u[2]*w[1], ny = u[2]*w[0]-u[0]*w[2], nz = u[0]*w[1]-u[1]*w[0];
      const L = Math.hypot(nx, ny, nz); if (L < 1e-6) continue; nx/=L; ny/=L; nz/=L;
      tris.push({ ni, pi, mat, a, b, c, n: [nx, ny, nz], d: nx*a[0]+ny*a[1]+nz*a[2], area: L/2 });
    }
  });
});
console.error('tris', tris.length);
// balde por plano (normal 0,02 / distância 1 cm)
const B = new Map();
for (const [i, t] of tris.entries()) {
  const k = t.n.map((x) => Math.round(x*50)).join(',') + '|' + Math.round(t.d*100);
  if (!B.has(k)) B.set(k, []); B.get(k).push(i);
}
// sobreposição 2D no plano: teste por amostras (centroide e pontos internos) dentro do outro triângulo
const inTri = (p, t, ax) => { const P = (q) => [q[ax[0]], q[ax[1]]]; const [x, y] = P(p), [ax0, ay0] = P(t.a), [bx, by] = P(t.b), [cx, cy] = P(t.c);
  const s = (x1, y1, x2, y2, x3, y3) => (x1-x3)*(y2-y3)-(x2-x3)*(y1-y3); const d1 = s(x, y, ax0, ay0, bx, by), d2 = s(x, y, bx, by, cx, cy), d3 = s(x, y, cx, cy, ax0, ay0);
  const e = 1e-7; return !((d1 < -e || d2 < -e || d3 < -e) && (d1 > e || d2 > e || d3 > e)); };
const pairs = new Map(); let overlapArea = 0;
for (const list of B.values()) {
  if (list.length < 2) continue;
  for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
    const A = tris[list[x]], C = tris[list[y]];
    const ax = Math.abs(A.n[0]) > 0.5 ? [1, 2] : Math.abs(A.n[1]) > 0.5 ? [0, 2] : [0, 1];
    const pts = (t) => [[(t.a[0]+t.b[0]+t.c[0])/3, (t.a[1]+t.b[1]+t.c[1])/3, (t.a[2]+t.b[2]+t.c[2])/3]].map((g) => g)
      .concat([t.a, t.b, t.c].map((v) => [0, 1, 2].map((k) => v[k]*0.8 + ((t.a[k]+t.b[k]+t.c[k])/3)*0.2)));
    if (pts(A).some((p) => inTri(p, C, ax)) || pts(C).some((p) => inTri(p, A, ax))) {
      const key = [A.ni+':'+A.mat, C.ni+':'+C.mat].sort().join(' x ');
      const r = pairs.get(key) || { n: 0, area: 0, y: [1e9, -1e9], sample: A.a };
      r.n++; r.area += Math.min(A.area, C.area); r.y[0] = Math.min(r.y[0], A.a[1]); r.y[1] = Math.max(r.y[1], A.a[1]); pairs.set(key, r);
    }
  }
}
const out = [...pairs].sort((a, b) => b[1].area - a[1].area);
for (const [k, r] of out.slice(0, 40)) console.log(k.padEnd(70), r.n, r.area.toFixed(2) + 'm2', 'y', r.y.map((v) => v.toFixed(1)).join('..'), 'em', r.sample.map((v) => v.toFixed(1)).join(','));
console.log('pares', out.length, 'area total', out.reduce((s, x) => s + x[1].area, 0).toFixed(1));
