# Luz gravada do prédio (oclusão de ambiente do Blender)

Gera `assets/predio-ao.webp` e a segunda UV (TEXCOORD_1) das peças grandes de `assets/predio.glb`
(paredes, lajes, pisos, gramado do lote). As peças repetidas (instâncias) ficam com a luz em tempo real.

1. `node prep.mjs` — abre o modelo, marca as peças-alvo (`targets.json`) e grava `plain.glb` sem compressão.
2. `python bake.py -- 2048 256 final` (bpy do Blender 4.x/5.x) — UV de luz + AO no Cycles → `final.png` e `final.glb`.
3. `node merge.mjs predio-original.glb final.glb predio.glb` — junta a UV ao modelo original e recomprime (meshopt).
4. `final.png` em tons de cinza → `assets/predio-ao.webp`.

Dependências (só para gerar): `@gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`.
Em `prep.mjs` e `merge.mjs` ajuste o caminho do modelo de entrada.
