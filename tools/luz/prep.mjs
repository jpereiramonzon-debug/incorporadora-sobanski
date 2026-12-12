import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read('/home/user/incorporadora-sobanski/assets/predio.glb');
await doc.transform(dequantize());
for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof EXTMeshoptCompression || e instanceof KHRMeshQuantization) e.dispose();
const TARGET = new Set(['Color_M02','__Color_M01_1','_00_-_GRAMA_02','_5008696_1','Polished_Concrete_New','RC_-_REVESTIMENTO_-_HEXAGONAL_VERDE_-_SEM_MARCA','Color_M08','__auto_10','RC_-_PISO_CONCRETO_01_1','RC_-_GESSO','Stone_Granite_Polished1','Grass_Dark_Green','RC_-_TIJOLINHO_TIPO_08','RC_-_PORCELANATO_INTERNO_ACETINADO_CIMENTO_QUEIMADO','RC_-_PEDRA_ARTIFICIAIS_WHITE_DIAMOND_SILESTONE_POLIDO_1']);
const list = [];
doc.getRoot().listNodes().forEach((n, i) => {
  const m = n.getMesh(); if (!m || n.getExtension('EXT_mesh_gpu_instancing')) return;
  const mats = m.listPrimitives().map((p) => p.getMaterial()?.getName());
  if (m.listPrimitives().length === 1 && TARGET.has(mats[0])) { n.setName('LM_' + i); m.setName('LMm_' + i); list.push(['LM_' + i, mats[0]]); }
});
fs.writeFileSync('targets.json', JSON.stringify(list));
await io.write('plain.glb', doc);
console.log(list.length, list);
