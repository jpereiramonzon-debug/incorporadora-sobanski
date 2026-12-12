# Luz gravada do prédio (oclusão de ambiente do Blender)

Gera `assets/predio-ao.webp` e a segunda UV (TEXCOORD_1) das peças grandes de `assets/predio.glb`
(paredes, lajes e pisos do prédio). O gramado e o piso do lote ficam de fora: são enormes e
tomavam quase toda a textura, deixando as paredes com pouca resolução (manchas em quadrados no muro). As peças repetidas (instâncias) ficam com a luz em tempo real.

0. `node dedupe.mjs predio-original.glb predio-limpo.glb` — tira as faces repetidas do mesmo material no
   mesmo plano (o SketchUp exporta muitas: no celular elas brigavam pelo pixel e a parede piscava).
   Só sai a face inteiramente coberta por outra, sem abrir buraco. `node sobreposicoes.mjs <glb>` lista o que sobra.
1. `node prep.mjs predio-limpo.glb` — abre o modelo, marca as peças-alvo (`targets.json`) e grava `plain.glb` sem compressão.
2. `python bake.py -- 2048 256 final` (bpy do Blender 4.x/5.x) — UV de luz + AO no Cycles → `final.png` e `final.glb`.
3. `node merge.mjs predio-limpo.glb final.glb predio.glb` — junta a UV ao modelo original e recomprime (meshopt).
4. `final.png` em tons de cinza → `assets/predio-ao.webp`.

Dependências (só para gerar): `@gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`.
`predio-original.glb` é o modelo sem a UV de luz (antes da primeira gravação).
