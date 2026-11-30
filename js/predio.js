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
