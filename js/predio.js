// Prédio real: modelo 3D do projeto (SketchUp da arquiteta), convertido e otimizado para a web
// (guarda-corpos de ferro trabalhado viraram painéis com a imagem deles e o que não aparece de fora
// foi removido; ver docs/modelo-real.md). Aqui ele é posicionado no referencial da maquete e recebe
// os acabamentos do entardecer das imagens oficiais: fachada greige, faixas de LED e janelas acesas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// referencial: no SketchUp o prédio corre ao longo de x (rua em x = 10,5) e a lateral em z.
// Na maquete a rua fica em +z e o prédio é centrado em x = 0 (lateral de -5,05 a +5,05)
const PLACE = { ry: Math.PI / 2, x: 19.65, z: 24.85 };

export async function loadPredio(url, { onMaterial } = {}) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const root = new THREE.Group();
  const model = gltf.scene;
  model.rotation.y = PLACE.ry;
  model.position.set(PLACE.x, 0, PLACE.z);
  root.add(model);
  // componentes soltos na origem do SketchUp (fora do lote, junto à rua): um bloco branco de ~2 m
  // e uma peça escura que não fazem parte do projeto. Saem pelo tamanho e pela posição
  model.updateMatrixWorld(true);
  const stray = [], bb = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    bb.setFromObject(o);
    bb.getCenter(c).applyMatrix4(new THREE.Matrix4().copy(model.matrixWorld).invert());
    bb.getSize(s);
    if (Math.hypot(c.x, c.z) < 1.5 && Math.abs(c.y) < 1.5 && Math.max(s.x, s.y, s.z) < 2.6) stray.push(o);
  });
  stray.forEach((o) => o.removeFromParent());
  // o mesmo vale para o poste fino de ~3 m que ficou na origem, fundido dentro de malhas grandes
  // (calçada e muro): saem só os triângulos dele, os pisos planos em volta ficam
  const o0 = model.localToWorld(new THREE.Vector3()), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3();
  const near = (v) => Math.hypot(v.x - o0.x, v.z - o0.z) < 0.9;
  model.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const g = o.geometry, p = g.attributes.position, idx = g.index;
    if (!idx) return;
    const keep = [], ix = idx.array;
    for (let i = 0; i < ix.length; i += 3) {
      A.fromBufferAttribute(p, ix[i]).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(p, ix[i + 1]).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(p, ix[i + 2]).applyMatrix4(o.matrixWorld);
      const flat = Math.abs(n.subVectors(B, A).cross(C.clone().sub(A)).normalize().y) > 0.9 && Math.max(Math.abs(A.y - o0.y), Math.abs(B.y - o0.y), Math.abs(C.y - o0.y)) < 0.015; // piso no nível da calçada
      if (near(A) && near(B) && near(C) && !flat) continue;
      keep.push(ix[i], ix[i + 1], ix[i + 2]);
    }
    if (keep.length < ix.length) g.setIndex(keep);
  });
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = onMaterial?.(o.material, o) || o.material;
    o.material = m;
    const transparent = m.transparent || m.opacity < 0.99;
    o.castShadow = !transparent && !m.userData.noShadow;
    o.receiveShadow = !transparent;
  });
  root.updateMatrixWorld(true);
  return root;
}
