# HANDOFF — Site do Edifício Santa Ana (Sobanski Incorporadora)

Atualizado em 12/12/2026. Primeiro handoff do projeto (não havia arquivo anterior).

## 1. Contexto

Site de venda do **Edifício Santa Ana**, da Sobanski Incorporadora, em Mallet-PR. Responder ao usuário sempre em **português**.

O site tem:
- **Abertura** com a maquete 3D do prédio, que gira com o dedo ou o mouse.
- **Seletor de andares:** 3, 2, 1, T (térreo) e S (subsolo).
- **Seções do site:** plantas dos 5 tipos de apartamento, áreas sociais, andamento da obra, mapa, endereços e chat/WhatsApp.
- **Tour 360°** em `tour.html`, com panoramas dos cômodos.

**Repositório:** `jpereiramonzon-debug/incorporadora-sobanski` (público).

| Papel | Branch | URL |
|---|---|---|
| **Produção ("main")** | `claude/affectionate-ride-svszrz` | https://incorporadora-sobanski.vercel.app/ |
| **Trabalho / prévia** | `claude/predio-modelo-real` | https://incorporadora-sobanski-git-claude-p-d6a391-js-projects-79df82df.vercel.app/ |

## 2. Regras do projeto (obrigatórias)

1. **Commits** terminam com estas duas linhas:
   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_01AKxKuKdZ5enkKrHiBv7zWP
   ```
   Uma sessão nova deve usar a atribuição que o sistema dela indicar.
2. **Sem identificadores de modelo** em commits, código ou PRs.
3. **Nada de PR** sem o usuário pedir.
4. **Dados pessoais** do usuário são privados.
5. **Pushes:**
   - fazer na branch de trabalho, com até 4 tentativas e espera crescente;
   - **produção só quando o usuário disser explicitamente** ("pode mandar para o main" ou equivalente);
   - o envio para a produção é um fast-forward: `git push origin claude/predio-modelo-real:claude/affectionate-ride-svszrz`.
6. **Não quebrar o layout** no desktop nem no celular. Validar sempre os dois.
7. **Hosts externos novos** precisam entrar no CSP do `vercel.json`.
8. **Nunca imprimir segredos.**

## 3. Stack e arquitetura

- **Site estático:**
  - HTML: `index.html` e `tour.html`.
  - CSS: `styles.css` e `tour.css`.
  - JS em módulos ES na pasta `js/`.
- **Bibliotecas** (npm, versões fixas): three.js 0.170, GSAP 3.12.5, Lenis 1.1.13.
- **Build:** esbuild via `node tools/build.mjs`, que gera `dist/`.
  - Faz bundle, tree-shaking, code splitting e nomes com hash.
  - Copia a pasta `assets/` inteira.
  - `dist/` não é versionado.
- **Deploy:** Vercel, automático a cada push.
  - Assets em `/assets/` usam `max-age=0, must-revalidate` (o celular sempre revalida).
  - Fontes e JS com hash usam cache imutável.
- **Arquivos principais:**
  - `js/main.js`: página, rolagem e seções. Importa `./building.js` sob demanda depois da abertura.
  - `js/building.js`: maquete 3D (~1440 linhas). Contém cena, luzes, céu, gramado, rua, árvores, câmera e pós-processamento (GTAO, bloom, filme), além do seletor de andares e da qualidade adaptativa.
  - `js/predio.js`: carrega `assets/predio.glb` (meshopt + quantização).
  - `js/plan3d.js` e `js/plan3d-data.js`: plantas 3D.
  - `js/cinema.js`, `js/lookdev.js`, `js/brandsky.js`, `js/chat.js`, `js/media.js`, `js/merge.js`.
  - `js/tour/pano.js`: tour 360°.
- **Documentação técnica:** pasta `docs/`, com `performance.md`, `revisao-tecnica.md`, `seguranca.md`, `tour-hd.md`, `vista-unidades.md` e `prompts-fotorrealistas.md`.
- **Ferramentas:**
  - `tools/luz/`: gravação de luz no Blender. Ver a seção 5.
  - `tools/projeto/`: pavimento tipo gerado a partir do PDF do projeto (`walls2.py`, `gen.py`, `part.py`). Gera `assets/projeto-tipo.json`.
  - `tools/avif.py`, `tools/plantas-3d.py`, `tools/exportar-imagens-tour.py`.
- **Testes versionados:**
  - `tests/qa-site.js`: roteiro de transições do site.
  - `tests/audit-load.js`: auditoria de carregamento.
  - `tests/plantas-topo.*`.

## 4. Maquete 3D do prédio (estado atual)

### Modelo
- **Arquivo:** `assets/predio.glb`, com cerca de 11,8 MB.
- **Origem:** modelo SketchUp/DAE da arquiteta, convertido.
- **Composição:** 353 nós, 351 malhas, 257 instâncias via `EXT_mesh_gpu_instancing`, cerca de 414 mil triângulos.
- **Coordenadas do mundo:**
  - prédio em x ±5,05 e z −15,4 (fundos) até 14,4 (frente);
  - subsolo em y ≈ −3;
  - lote do modelo em x ±15,3 e z −16,6 até 23,3;
  - calçada em z = 24,85.

### Materiais
São trocados por nome em `building.js`, no mapa `LOOK`:

| Material do modelo | Material no site |
|---|---|
| `Color_M02` | `look-dark` |
| `__Color_M01_1` e `Color_M01` | `look-light` |
| `Color_M08` | `look-corn` |
| `Color_E05` | `look-room` (interior aceso) |
| `bloco_de_vidro_2` | `look-block` |

### Visual
- Tom de entardecer próximo ao render do Blender.
- Valores de luz, céu, névoa e gramado estão em `building.js`:
  - `FogExp2(0x56665a, 0.0009)`;
  - `HemisphereLight(0xb2bdbc, 0x3c4a30, 1.05)`.

### Câmera
- É a mesma do site principal original: HOME `pol 1.5`, `k 46`, com `baseRad = 46/clamp(aspect*1.08)`.
- Não há `setLook`. O usuário pediu "perto como no main".
- O código de HOME, `setLook` e `setCovered` continua no arquivo, mas sem uso.

### Luz gravada (AO do Blender)
- **Arquivos:** `assets/predio-ao.webp` (2048², tons de cinza, cerca de 0,37 MB) e a UV `TEXCOORD_1` em 12 peças do prédio.
- **Peças de fora da textura:** gramado e piso do lote.
- **Como é aplicada:** no `building.js`, `aoReady` carrega a textura e `bakedLight` a aplica como `aoMap`, com `channel 1`, `flipY false` e sRGB.
- **Sem mipmaps** (`generateMipmaps=false`, `minFilter=LinearFilter`).
  - Nas versões reduzidas as ilhas vizinhas se misturavam.
  - Em celulares sem filtro anisotrópico, a parede da base virava blocos de 1 a 2 m.

- **Paredes laterais da base** (lado de fora, |x| > 4,85 e y < 0,2–0,5): a luz gravada é desligada no shader. O `onBeforeCompile` do material com `aoMap` em `bakedLight` troca o `aomap_fragment`. Assim as duas laterais ficam lisas e iguais, sem blocos ao girar no celular.

### Terreno de fora do lote
- A função `slope(z)` usa a tabela `LOT_H`, medida no gramado do modelo: 0 na rua, −2,56 na divisa do fundo, −3,2 em z = −24.
- O gramado de fora encosta no lote sem degrau.
- Faixas: fundos, frente depois da rua e laterais até a calçada. A rua inteira é desenhada em código.

### Correções já feitas (não refazer)
- Spin de imagens renderizadas: removido. Agora é só 3D.
- Árvore que ficava ao lado do prédio: movida para (−36, −12).
- `roomGlow` com `polygonOffset`: as faces internas acesas ficavam a 1 mm da fachada e geravam pontos e fios brancos por z-fighting.
- Os dois painéis de luz aditivos dos fundos do subsolo foram removidos. As 3 `PointLight` continuam.
- Muro manchado: o gramado do lote não sombreia mais as paredes na gravação, e a textura ficou só com o prédio.
- Degrau de 1,7 m de grama na frente do subsolo dos fundos: corrigido com `LOT_H`.

### Depuração
Abrir o site com `?debug3d`. Isso expõe `window.__viewer`:
- `setAz(a)`: ângulo fixo;
- `setView({az,pol,rad,tx,ty,tz})`: vista livre;
- `camera` e `scene`;
- `pick(nx,ny)`: o que está no pixel;
- `probe(x,z)`: altura e material do chão;
- `ray(o,d)`;
- `stats()`.

**Cuidados:**
- `ray()` às vezes não acerta nada. Use `pick()` (que retorna também caixas invisíveis, com nome vazio) ou `probe()`.
- `setView` só assenta depois de alguns segundos. Compare vistas sempre com `setAz`.

## 5. Pipeline da luz gravada (`tools/luz/`, ver `LEIAME.md`)

1. `node prep.mjs`:
   - entrada: `predio-original.glb` (modelo **sem** a UV de luz);
   - marca as peças-alvo (`TARGET`) e grava `plain.glb`.
2. `python bake.py -- 2048 384 v3`, com o bpy do Blender:
   - faz `smart_project` e a UV `lm` (`pack margin 0.003`);
   - grava AO no Cycles com distância 2,5 m (`AOD`);
   - o gramado (`_00_-_GRAMA_02` e `Grass_Dark_Green`) fica fora das oclusões;
   - a gravação leva cerca de 90 s.
3. `node merge.mjs predio-original.glb v3.glb predio.glb`:
   - troca POSITION, NORMAL, UV0 (se havia) e UV1 das peças marcadas;
   - quantiza e aplica meshopt;
   - os avisos "Skipping TEXCOORD_0" são normais.
4. `v3.png` → tons de cinza → webp com qualidade 88 → `assets/predio-ao.webp`.

**Importante:** `predio-original.glb` **não está no repositório**.
- Estava no scratchpad (`lm/predio-orig.glb`) da sessão anterior, que é efêmero.
- Para regravar sem ele: em `assets/predio.glb`, remover `TEXCOORD_1` das peças antes do `prep`; ou reconverter do DAE.
- Também estavam no scratchpad, e podem ter sido perdidos:
  - Blender em `scratchpad/bl/bin/python`;
  - `node_modules` com `@gltf-transform/*` e `meshoptimizer`.

## 6. Estado do repositório (verificado no fim da sessão)

- **Branch atual:** `claude/predio-modelo-real`.
- **Último commit:** `ab6a4ce`, "Prédio: AO rebakeado com mais amostras e luz das janelas com degradê do teto" (antes: `457590d`, modelo sem faces sobrepostas).
  - Já enviado para o remoto da branch de trabalho.
- **Produção** (`claude/affectionate-ride-svszrz`) está em `1dc3ba9`, 2 commits atrás.
  - Falta publicar `6d967ef` (paredes sem relevo de ruído), `457590d` (modelo limpo e ordem de profundidade) e `ab6a4ce` (AO 1024 amostras sem adaptativo + degradê de luz nas janelas).
  - O usuário reportou o bug **na produção** com print do celular, duas vezes.
  - As correções estão na prévia, mas a publicação **ainda não foi autorizada**.
- **Alterações não commitadas:** apenas este `HANDOFF.md`, por pedido do usuário. Nada mais pendente.

## 7. Bugs conhecidos e tentativas

- **Parede da base em blocos no celular.**
  - Corrigido em `010bb84` (sem mipmaps) e `1dc3ba9` (sem luz gravada na faixa de baixo das laterais), mas só na prévia.
  - Validar no celular real depois de publicar.
  - Reproduzível no Playwright com `anisotropy = 1` na textura de AO.
- **Faixas finas na parte de cima do muro à esquerda,** na vista padrão (az −0,72).
  - Ficou um resto leve, depois da correção.
  - Provavelmente da própria geometria ou bump do material. Aceito por ora.
- **Diferença de tom do gramado:** a divisa entre o gramado do modelo e o gramado procedural aparece como uma linha diagonal na vista dos fundos. Não foi reportado pelo usuário.
- **Parede piscando em quadradinhos ao girar no celular** (vídeo do usuário, 12/12).
  - Causa provável: relevo de ruído (`bumpMap: noise`) nas paredes `look-dark` e `look-light`. Em muitas GPUs de celular, as derivadas são calculadas em blocos de 2×2 pixels.
  - Corrigido em `6d967ef`: as paredes ficaram sem relevo e com `userData.flat`. Só a prévia tem essa correção.
  - O teste por software não reproduz o efeito, então é preciso confirmar no celular real do usuário.
- **Parede piscando (causa real, 12/12):** o modelo do SketchUp tinha cerca de 780 m² de faces sobrepostas no mesmo plano. Corrigido assim:
  - `tools/luz/dedupe.mjs` tirou 7.414 triângulos repetidos do mesmo material (203 m²), sem abrir buraco;
  - a luz foi regravada sobre o modelo limpo;
  - em `building.js` a ordem de profundidade ficou fixa com `polygonOffset`: detalhes por cima, depois parede escura (`look-dark`), grafite, painel claro (`look-light`), esquadria preta (`look-corn`) e interior aceso (`look-room`). É a mesma ordem que aparecia no computador.
  - O teste de estresse (`camera.near = 0.02`, giro em passos de 0,01) confirmou: a versão antiga pisca e a nova fica estável.
  - `node tools/luz/sobreposicoes.mjs assets/predio.glb` lista as sobreposições que restam (420 m², entre materiais diferentes ou parciais, resolvidas pela ordem de profundidade).
- **GPU por software:** o teste com GPU por software (swiftshader) **não reproduz** os problemas de filtragem dos celulares. Testar também com `anisotropy 1`.

## 8. Pendências

Pela ordem de prioridade:

1. **Próxima tarefa:** perguntar se pode publicar `6d967ef`, `457590d` e `ab6a4ce` na produção. Os commits `010bb84` e `1dc3ba9` já foram publicados.
   - Só fazer o fast-forward com o "sim" do usuário.
   - Depois, conferir na produção que `assets/predio-ao.webp` foi atualizado e pedir ao usuário que recarregue no celular.
2. Aguardar o novo retorno visual do usuário sobre a maquete. Ele costuma mandar vídeo ou print do celular.
3. Tarefas antigas do rastreador. O estado exato de cada uma não foi revisado nesta sessão, então confirmar com o usuário antes de retomar:
   - #20 (em andamento): extrair paredes, portas e janelas do PDF (vetorial, 1:75).
   - #21: gerar o pavimento tipo 3D (5 apartamentos) a partir do PDF.
   - #22: subsolo e recepção a partir do PDF; percurso e pontos 360°.
   - #23: revisão: vista de cima do modelo novo × PDF; publicar na prévia.
   - #24: entrega 12/2029 e texto sobreposto na planta.
   - #25: objeto errado no canto e terreno invadindo áreas sociais (o terreno pode ter sido resolvido pelas correções de terreno).
   - #26: tour 3D das áreas comuns (social, escada, hall do elevador, subsolo, garagem).

## 9. Comandos

Instalar e gerar o build:
```bash
cd /home/user/incorporadora-sobanski && npm install && node tools/build.mjs
```

Servir localmente na porta 8765. O processo morre ao reiniciar o contêiner; ao ver `ERR_CONNECTION_REFUSED`, rode de novo.
```bash
(setsid nohup python3 -m http.server 8765 -d /home/user/incorporadora-sobanski/dist >/dev/null 2>&1 &)
```

Roteiro de testes contra a cópia local, no desktop:
```bash
URL=http://localhost:8765/ node tests/qa-site.js d
```

O mesmo roteiro no celular:
```bash
URL=http://localhost:8765/ node tests/qa-site.js m
```

**Capturas da maquete com Playwright:**
- Chromium já vem instalado; não rodar `playwright install`.
- Flags de GPU: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`.
- Abrir `http://localhost:8765/?debug3d`.
- Esperar `document.querySelector('.intro')?.hidden && window.__viewer`, mais cerca de 5 s.
- Chamar `__viewer.setAz(a)`, esperar 2,5 s e tirar o screenshot.
- Ângulos úteis:
  - −0,72: vista padrão;
  - −1,2: frente;
  - 2,6, 3,7 e 3,14: fundos.
- Validar no Pixel 7 e em 1280×720.
- Os scripts de QA da sessão anterior (`qa/shot.js`, `flow.js`, `floor.js` e outros) estavam no scratchpad e não são permanentes. Recriar se precisar.

Enviar para a branch de trabalho:
```bash
git push -u origin claude/predio-modelo-real
```

Publicar na produção (**somente com autorização explícita**):
```bash
git push origin claude/predio-modelo-real:claude/affectionate-ride-svszrz
```

## 10. Instrução para a nova sessão

Leia o HANDOFF.md, valide o estado atual do repositório e continue diretamente da próxima tarefa prioritária. Não refaça funcionalidades concluídas nem reavalie decisões consolidadas sem necessidade.
