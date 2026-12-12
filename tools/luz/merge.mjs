// junta a UV de luz (feita no Blender) ao modelo do site, sem mexer em materiais, nomes ou estrutura
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [SRC, BAKED, OUT] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(SRC);
await doc.transform(dequantize());
const baked = await io.read(BAKED);
const B = new Map(baked.getRoot().listNodes().map((n) => [n.getName(), n]));
const nodes = doc.getRoot().listNodes();
let done = 0;
for (const [i, n] of nodes.entries()) {
  const b = B.get('LM_' + i); if (!b) continue;
  const p = n.getMesh().listPrimitives()[0], q = b.getMesh().listPrimitives()[0];
  const hadUV = !!p.getAttribute('TEXCOORD_0');
  const lm = hadUV ? q.getAttribute('TEXCOORD_1') : q.getAttribute('TEXCOORD_0');
  if (!lm) throw new Error('sem UV de luz em LM_' + i);
  const buf = doc.getRoot().listBuffers()[0];
  const copy = (acc) => doc.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buf);
  for (const s of p.listSemantics()) p.setAttribute(s, null);
  p.setAttribute('POSITION', copy(q.getAttribute('POSITION')));
  p.setAttribute('NORMAL', copy(q.getAttribute('NORMAL')));
  if (hadUV) p.setAttribute('TEXCOORD_0', copy(q.getAttribute('TEXCOORD_0')));
  p.setAttribute('TEXCOORD_1', copy(lm));
  p.setIndices(copy(q.getIndices()));
  done++;
}
// acessores que ficaram sem uso
for (const a of doc.getRoot().listAccessors()) if (a.listParents().length <= 1) a.dispose();
await doc.transform(quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(OUT, doc);
console.log('peças com luz gravada:', done);
