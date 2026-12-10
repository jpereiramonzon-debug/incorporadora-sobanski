# Auditoria de segurança — site do Edifício Santa Ana

Data: 10/12/2026 · Escopo: repositório `incorporadora-sobanski` (todas as branches, histórico completo) e configuração de hospedagem (Vercel).

## 1. Arquitetura identificada

| Camada | O que existe |
|---|---|
| Frontend | 3 páginas estáticas (`index.html`, `tour.html`, `projeto.html`), JS em módulos ES, CSS. Three.js 0.170, GSAP 3.12.5, Lenis 1.1.13 |
| Build | esbuild 0.28.2 (`tools/build.mjs`) → pasta `dist/` |
| Hospedagem | Vercel, saída `dist/` (`vercel.json`); o build também gera `_headers` (Cloudflare Pages/Netlify) |
| Backend / API | **Não existe.** Nenhuma rota, função serverless, banco de dados, BaaS, login ou área administrativa |
| Dados de clientes | Só o chat do WhatsApp (`js/chat.js`): pede o primeiro nome, monta a mensagem no navegador e abre `wa.me`. Nada é enviado a servidor próprio nem salvo |
| Terceiros | Mapa do Google (iframe, carrega ao chegar perto), links para WhatsApp, Instagram, Google Drive (book) e Google Maps. Fontes servidas pelo próprio site |
| Armazenamento local | `localStorage` guarda só a calibração de qualidade do 3D (`sb3d`, `sbTourQ`); nenhum dado pessoal |

Por não haver backend, os itens 2, 3 e 4 do pedido (APIs, banco, autenticação/admin) **não se aplicam**: não há o que atacar ali. Se um dia entrar formulário com envio, CRM ou painel, esta auditoria precisa ser refeita para essa parte.

## 2. Achados

| # | Achado | Onde | Gravidade | Situação |
|---|---|---|---|---|
| 1 | Sem cabeçalhos de segurança (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy) | `vercel.json`, `dist/_headers` | MÉDIA | **Corrigido e testado** |
| 2 | Site podia ser embutido em iframe de terceiros (clickjacking / página falsa usando o site real) | idem | MÉDIA | **Corrigido** (`frame-ancestors 'none'` + `X-Frame-Options: DENY`) |
| 3 | Mapa do Google recebia o endereço completo da página (`no-referrer-when-downgrade`) | `index.html` | BAIXA | **Corrigido** (`strict-origin-when-cross-origin`) |
| 4 | Chat coleta o nome sem dizer o que acontece com ele (transparência LGPD) | `js/chat.js` | BAIXA | **Corrigido**: aviso no rodapé do chat |
| 5 | `.gitignore` não protegia `.env`, chaves e config local | `.gitignore` | BAIXA (preventivo) | **Corrigido** |
| 6 | Sem política de privacidade publicada; mapa do Google carrega sozinho (cookies de terceiro) | site | MÉDIA (LGPD) | **Pendente — precisa da empresa** |
| 7 | Repositório no GitHub é **público** e a branch de produção não tem proteção | GitHub | MÉDIA | **Pendente — ação manual** |
| 8 | Ganchos de diagnóstico no JS de produção (`?debug3d`, `window.__pj`) | `js/building.js`, `js/tour/player.js`, `js/projeto/viewer.js` | INFORMATIVA | Mantidos: só leem/posicionam a câmera, sem dados |
| 9 | Prévias de cada branch na Vercel ficam abertas a quem tiver o link | Vercel | BAIXA | Pendente — decisão da empresa |

### Detalhes

**1–2. Cabeçalhos.** Sem CSP, qualquer script injetado (por exemplo por uma dependência comprometida ou extensão) poderia carregar código de outro domínio; sem `frame-ancestors`, outro site poderia mostrar o Santa Ana dentro de uma página falsa e capturar cliques. Correção em `vercel.json` (regra `/(.*)`), copiada automaticamente para `_headers` pelo build:

- `Content-Security-Policy`: só scripts do próprio site (+ `wasm-unsafe-eval` para o decodificador do modelo 3D), imagens/conexões próprias e `blob:`/`data:` (texturas do modelo), iframe só do Google Maps, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`. `style-src` mantém `'unsafe-inline'` porque o layout e as animações usam estilos inline (risco baixo: não executa código).
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` (sem `preload`, que exige decisão sobre o domínio).
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` negando câmera, microfone, localização, pagamento, USB etc., `Cross-Origin-Opener-Policy: same-origin`.

**6. LGPD.** O site coleta muito pouco (primeiro nome, que só sai do navegador se a pessoa tocar em enviar para o WhatsApp). Mesmo assim falta: política de privacidade com controlador (razão social/CNPJ), finalidade, canal para o titular exercer direitos e menção ao Google Maps/WhatsApp. O mapa do Google carrega quando a seção chega perto da tela e o Google pode gravar cookies; o ideal é avisar na política ou carregar só com um clique.

**7. Repositório público.** Código, documentação técnica (`docs/`), modelo 3D e plantas ficam visíveis a qualquer pessoa. Não foram encontrados segredos (ver testes), mas: (a) avaliar tornar o repositório privado; (b) ativar proteção da branch de produção (`claude/affectionate-ride-svszrz`): sem push forçado, sem exclusão; (c) 2FA nas contas GitHub e Vercel.

## 3. Testes realizados

| Teste | Resultado |
|---|---|
| Varredura de segredos no código (chaves AWS/Google/Stripe/GitHub/Slack, tokens, senhas, URLs de banco, chaves privadas, Supabase/Firebase) | Nenhum encontrado |
| Mesma varredura em **todo o histórico** (79 commits, todas as branches) e nomes de arquivos sensíveis já versionados (`.env`, `.pem`, `.key`, credenciais) | Nenhum encontrado |
| E-mails de autor nos commits | Todos `noreply`; nenhum e-mail pessoal exposto |
| JS publicado (`dist/js`) | Sem chaves; sem source maps; `docs/`, `tests/`, `tools/`, `package.json` não são publicados |
| Metadados de imagens (EXIF/GPS/XMP) em `assets/` | Nenhum |
| `npm audit` (produção e desenvolvimento) | 0 vulnerabilidades |
| Dependências | Versões fixas e `package-lock.json` com integridade; instalação com `npm ci`. Só o esbuild tem script de instalação (oficial, baixa o binário). GSAP, Lenis e Three estão desatualizados mas sem vulnerabilidade conhecida: não atualizados para não arriscar o 3D |
| XSS: pontos de `innerHTML` | Todos usam dados fixos do código; o único dado do visitante (nome no chat) passa por `esc()` |
| XSS ativo no chat (nome `"><img src=x onerror=alert(1)><svg onload=alert(2)>`) | Nada injetado, nenhum alerta, texto codificado no link `wa.me`, link com `rel="noopener"` |
| Entradas pela URL (`#hash`, `?q3d`) | Tour aceita só IDs de uma lista fixa; projeto só `#ap01`–`#ap05`; `q3d` é número limitado |
| Links externos com `target="_blank"` | Todos com `rel="noopener"` |
| CSP e cabeçalhos aplicados localmente às 3 páginas (desktop e celular), com 3D, tour, projeto, mapa e chat em uso | 0 violações de CSP, 0 erros de página |

## 4. Não foi possível verificar

- **Cabeçalhos e HTTPS no ar**: a rede desta sessão não alcança os domínios da Vercel. Depois do deploy, conferir em https://securityheaders.com e https://observatory.mozilla.org, ou com `curl -sI https://<domínio>/`.
- **Iframe do mapa no ar**: o teste local não alcança o Google. A CSP libera `www.google.com` e `maps.google.com`; se o mapa ficar em branco, ver no console a diretiva `frame-src` bloqueada e incluir o domínio que aparecer.
- Configuração da conta Vercel (2FA, membros, proteção de prévias, domínio personalizado/DNS) e do Google Drive do book (quem pode ver o arquivo).

## 5. Prioridades antes de publicar

1. Fazer o deploy desta versão e conferir os cabeçalhos e o mapa no ar (item 4).
2. Publicar a política de privacidade (item 6) com os dados da empresa.
3. Proteger a branch de produção e ativar 2FA no GitHub e na Vercel; decidir se o repositório fica privado (item 7).
4. Opcional: mapa do Google só com clique; proteção das prévias na Vercel (item 9).

## 6. Para manter seguro

- Nunca colocar chave de API no JS do site: tudo o que vai para `dist/` é público. Se surgir integração com chave (CRM, e-mail), usar função serverless da Vercel com variável de ambiente e um `.env.example` sem valores.
- Ao adicionar script, fonte ou iframe de outro domínio, incluí-lo na CSP em `vercel.json` (o `_headers` é gerado a partir dele).
- Rodar `npm audit` ao atualizar dependências e testar o 3D depois de atualizar Three.js.
- Não há chaves a revogar: nenhuma credencial foi exposta.
