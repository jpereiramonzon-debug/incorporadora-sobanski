// Entrada do site: abertura, andares, unidades e atendimento. O 3D (building.js), a camada de
// rolagem cinematográfica (cinema.js) e o Tour 360° são pedaços separados, baixados sob demanda.
import './chat.js';
import { best, bestSet } from './media.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Conteúdo: edite aqui andares e modelos ---------- */
const BUILDING_FEATURES = ['Hall com elevador', 'Salão de festas', 'Área kids e área pet', 'Área técnica para ar-condicionado', 'Porcelanato e laminado', 'Personalização das unidades'];

const SOCIAL = [
  ['assets/social-salao-a.webp', 'Salão de festas', 'Salão de festas com churrasqueira e bancada'],
  ['assets/social-salao-b.webp', 'Salão de festas', 'Salão de festas com mesas e churrasqueira ao fundo'],
  ['assets/social-hall-a.webp', 'Hall de entrada com elevador', 'Hall de entrada com escada e elevador'],
  ['assets/social-pet.webp', 'Área pet', 'Área pet com gramado e brinquedos'],
  ['assets/social-pet-banho.webp', 'Pet banho', 'Espaço pet banho com cuba e ducha'],
  ['assets/social-kids-a.webp', 'Área kids', 'Área kids com brinquedos e gira-gira'],
  ['assets/social-kids-b.webp', 'Área kids', 'Área kids com jardim vertical'],
];
// 5 pavimentos (projeto arquitetônico): subsolo com as áreas sociais, térreo com garagem,
// bicicletário e hall de entrada, e três andares de apartamentos
const SUBSOLO = SOCIAL.filter(([, cap]) => !cap.startsWith('Hall'));
const TERREO = [
  ['assets/fachada-entardecer.webp', 'Estacionamento', 'Estacionamento coberto sob o edifício, com acesso pela rua'],
  ['assets/social-hall-a.webp', 'Hall de entrada com elevador', 'Hall de entrada com escada e elevador'],
  ['assets/vista-frente.webp', 'Acesso pela rua', 'Fachada com o letreiro, o portão de pedestres e o portão da garagem'],
];
const SOCIAL_AREAS = ['Salão de festas', 'Área pet', 'Pet banho', 'Área kids'];
const GROUND_AREAS = ['Estacionamento', 'Bicicletário', 'Hall de entrada com elevador'];

const MODELS = {
  t01: {
    name: 'Apartamento Tipo 01',
    short: 'Tipo 01',
    tour: 'ap01-sala',
    form: 'o Apartamento Tipo 01',
    summary: '60,60 m² · 2 quartos · 1 vaga',
    tagline: 'Cozinha e sala integradas, com muita luz natural.',
    specs: [['60,60 m²', 'área total'], ['78,15 m²', 'área equivalente'], ['2', 'quartos'], ['1', 'banheiro'], ['1', 'vaga de garagem']],
    features: ['1 quarto com sacada privativa', 'Sacada com churrasqueira e área de serviço', 'Piso aquecido no banheiro'],
    media: [
      ['assets/planta-tipo01.webp', 'Planta', 'Planta oficial do Apartamento Tipo 01'],
      ['assets/tipo01-sala-cozinha.webp', 'Cozinha e sala', 'Cozinha e sala integradas, com mesa redonda e sofá branco'],
      ['assets/tipo01-cozinha.webp', 'Cozinha', 'Cozinha com aéreos de madeira e geladeira inox embutida'],
      ['assets/tipo01-varanda.webp', 'Varanda e área de serviço', 'Varanda com churrasqueira e área de serviço'],
      ['assets/tipo01-quarto-1.webp', 'Quarto 01', 'Quarto com painel de nogueira e ripado'],
      ['assets/tipo01-quarto-2.webp', 'Quarto 02', 'Quarto com boiserie e armário espelhado'],
    ],
  },
  t02: {
    name: 'Apartamento Tipo 02',
    short: 'Tipo 02',
    tour: 'ap02-cozinha',
    form: 'o Apartamento Tipo 02',
    summary: '60,94 m² · 2 quartos · 1 vaga',
    tagline: 'Conforto e funcionalidade em cada detalhe.',
    specs: [['60,94 m²', 'área total'], ['78,63 m²', 'área equivalente'], ['2', 'quartos'], ['1', 'banheiro'], ['1', 'vaga de garagem']],
    features: ['1 quarto com sacada privativa', 'Sacada com churrasqueira e área de serviço', 'Piso aquecido no banheiro'],
    media: [
      ['assets/planta-tipo02.webp', 'Planta', 'Planta oficial do Apartamento Tipo 02'],
      ['assets/tipo02-cozinha-sala.webp', 'Cozinha e sala', 'Cozinha e sala integradas, com treliça de madeira e sofá curvo'],
      ['assets/tipo02-sala-tv.webp', 'Sala de TV', 'Sala de TV com painel ripado, treliça de madeira e sofá branco'],
      ['assets/tipo02-cozinha-v2.webp', 'Cozinha', 'Cozinha com nichos iluminados, geladeira inox, dois fornos e mesa redonda'],
      ['assets/tipo02-sacadas.webp', 'Sacadas', 'Sacada do quarto 01 e sacada com área de serviço e churrasqueira'],
      ['assets/tipo02-quarto-01.webp', 'Quarto 01', 'Quarto com painel de madeira e cabeceira estofada'],
      ['assets/tipo02-quarto-02.webp', 'Quarto 02', 'Quarto infantil com painéis estofados e armário de palhinha'],
    ],
  },
  t03: {
    tour: 'ap03-sala',
    plans: [['t03', '3D 03'], ['t05', '3D 05']],
    name: 'Apartamento Tipo 03 e 05',
    short: 'Tipo 03 e 05',
    form: 'o Apartamento Tipo 03 e 05',
    summary: '57,00 m² · 2 quartos · 1 vaga',
    tagline: 'Conforto e funcionalidade em cada detalhe.',
    specs: [['57,00 m²', 'área total'], ['71,56 m²', 'área equivalente'], ['2', 'quartos'], ['1', 'banheiro'], ['1', 'vaga de garagem']],
    features: ['1 quarto com sacada privativa', 'Área de serviço integrada na cozinha', 'Piso aquecido no banheiro'],
    media: [
      ['assets/planta-tipo03-05.webp', 'Planta', 'Planta oficial dos Apartamentos Tipo 03 e 05'],
      ['assets/tipo03-sala-cozinha.webp', 'Estar e cozinha', 'Sala de estar integrada à cozinha com bancada'],
      ['assets/tipo03-cozinha.webp', 'Cozinha', 'Cozinha com área de serviço integrada'],
      ['assets/tipo03-sala-tv.webp', 'Sala de TV', 'Sala de TV com bancada de refeições'],
      ['assets/tipo03-quarto1-b.webp', 'Quarto 1', 'Quarto 1 com armário e cabeceira estofada'],
      ['assets/tipo03-quarto2-b.webp', 'Quarto 2', 'Quarto 2 infantil com armários'],
    ],
  },
  t04: {
    tour: 'ap04-sala',
    name: 'Apartamento Tipo 04',
    short: 'Tipo 04',
    form: 'o Apartamento Tipo 04',
    summary: '30,85 m² · 1 quarto',
    tagline: 'Planta otimizada, com área de serviço integrada na cozinha.',
    specs: [['30,85 m²', 'área total'], ['43,50 m²', 'área equivalente'], ['1', 'quarto'], ['1', 'banheiro'], ['Otimizada', 'planta']],
    features: ['Área de serviço integrada na cozinha', 'Planta otimizada', '1 banheiro'],
    media: [
      ['assets/planta-tipo04.webp', 'Planta', 'Planta oficial do Apartamento Tipo 04'],
      ['assets/tipo04-cozinha-sala.webp', 'Cozinha e sala', 'Cozinha planejada integrada à sala de estar, com revestimento verde e sofá terracota'],
      ['assets/tipo04-cozinha.webp', 'Cozinha', 'Cozinha linear com bancada em granito, forno e lavadora integrados'],
      ['assets/tipo04-quarto.webp', 'Quarto', 'Quarto com armário branco, painel de mármore e iluminação embutida'],
    ],
  },
};

const FLOORS = [
  { k: '3', name: '3º andar', models: ['t01', 't02', 't03', 't04'] },
  { k: '2', name: '2º andar', models: ['t01', 't02', 't03', 't04'] },
  { k: '1', name: '1º andar', models: ['t01', 't02', 't03', 't04'] },
  { k: 'T', name: 'Térreo', models: [] },
  { k: 'S', name: 'Subsolo', models: [] },
];
const floorOf = (k) => FLOORS.find((f) => f.k === k);

/* ---------- Unidades de cada andar (final do apartamento) ----------
   Mesma ordem e posição dos "slots" da fachada em building.js. Apto = andar + final (ex.: 201).
   Posições conforme a planta do pavimento tipo do projeto arquitetônico (AP 01 a AP 05). */
const UNIT_SLOTS = [
  { fin: '01', model: 't01', tipo: 'Tipo 01', pos: 'Frente, na esquina' },
  { fin: '02', model: 't02', tipo: 'Tipo 02', pos: 'Lateral esquerda, junto à frente' },
  { fin: '03', model: 't03', tipo: 'Tipo 03', pos: 'Fundos, à esquerda' },
  { fin: '05', model: 't03', tipo: 'Tipo 05', pos: 'Fundos, à direita' },
  { fin: '04', model: 't04', tipo: 'Tipo 04', pos: 'Lateral direita, no meio' },
];
const unitInfo = (id) => {
  const sl = UNIT_SLOTS.find((u) => u.fin === id.slice(1)), m = MODELS[sl.model];
  const spec = Object.fromEntries(m.specs.map(([v, l]) => [l, v]));
  const beds = spec.quartos || spec.quarto || '';
  return { id, floor: id[0], floorName: floorOf(id[0]).name, ...sl, m, spec, beds, bedsTxt: beds ? `${beds} ${beds === '1' ? 'quarto' : 'quartos'}` : '' };
};

/* ---------- Painel: andar -> modelo -> explicações ---------- */
const hero = $('topo'), panel = $('panel'), body = $('panelBody'), back = $('panelBack'), tip = $('tip');
const state = { floor: null, model: null };
let viewer = null;

const thumb = (src) => src.replace('assets/', 'assets/thumbs/');
const chips = (list) => `<ul class="chips">${list.map((t) => `<li>${t}</li>`).join('')}</ul>`;

const viewFloor = (f) => `
  <p class="eyebrow">${f.name}</p>
  <h2>Escolha o modelo</h2>
  <p class="muted">Modelos de apartamento do Edifício Santa Ana.</p>
  <div class="models">${f.models.map((id) => {
    const m = MODELS[id];
    return `<button type="button" class="model" data-model="${id}">
      <img src="${thumb(m.media[0][0])}" alt="" loading="lazy">
      <span><b>${m.name}</b><small>${m.summary}</small></span><i aria-hidden="true">&rarr;</i>
    </button>`;
  }).join('')}</div>`;

const groundMedia = (k) => (k === 'S' ? SUBSOLO : TERREO);
const viewGround = (f) => {
  const S = f.k === 'S', list = groundMedia(f.k);
  return `
  <p class="eyebrow">${f.name}</p>
  <h2>${S ? 'Áreas sociais' : 'Garagem e hall de entrada'}</h2>
  <p class="lead">${S ? 'Salão de festas, área kids e área pet: espaços para receber, brincar e cuidar de quem você ama.' : 'Estacionamento, bicicletário e o hall de entrada com elevador.'}</p>
  <figure class="media cover" id="media"></figure>
  <div class="thumbs" role="group" aria-label="Fotos do ${f.name.toLowerCase()}">${list.map(([src, cap], i) =>
    `<button type="button" data-i="${i}" aria-label="${cap}" aria-pressed="${i === 0}"><img src="${thumb(src)}" alt="" loading="lazy"></button>`).join('')}</div>
  <h3>Neste pavimento</h3>
  <div class="areas">${(S ? SOCIAL_AREAS : GROUND_AREAS).map((a) => `<button type="button" data-area="${a}">${a}</button>`).join('')}</div>
  <h3>No edifício</h3>${chips(BUILDING_FEATURES)}
  <div class="actions"><button type="button" class="btn" data-cta>${S ? 'Quero conhecer as áreas sociais' : 'Quero conhecer o edifício'}</button></div>
  <small class="muted">Imagens ilustrativas.</small>`;
};

const viewModel = (f, m) => `
  <p class="eyebrow">${f.name}</p>
  <h2>${m.name}</h2>
  <p class="lead">${m.tagline}</p>
  ${m.media ? `
  <figure class="media" id="media"></figure>
  <div class="thumbs" role="group" aria-label="Planta e fotos">
    ${m.plan ? (m.plans || [[null, '3D']]).map(([pid, lb], k) => `<button type="button" data-i="3d${pid ? ':' + pid : ''}" aria-label="Planta em 3D${pid ? ' do ' + lb.replace('3D ', 'Tipo ') : ''}" aria-pressed="${k === 0}"><b>${lb}</b></button>`).join('') : ''}${m.media.map(([src, cap], i) =>
    `<button type="button" data-i="${i}" aria-label="${cap}" aria-pressed="${!m.plan && i === 0}"><img src="${thumb(src)}" alt="" loading="lazy"></button>`).join('')}</div>
  <dl class="specs">${m.specs.map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <h3>Neste apartamento</h3><ul class="feats">${m.features.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
  <h3>No edifício</h3>${chips(BUILDING_FEATURES)}
  <div class="actions"><button type="button" class="btn" data-cta>Tenho interesse no ${m.short}</button>
    ${m.tour ? `<a class="btn btn-ghost" href="tour.html#${m.tour}">Ver em 360°</a>` : ''}</div>
  <small class="muted">Imagens e planta 3D ilustrativas. Medidas conforme material de divulgação.</small>`;

// área de mídia do modelo: planta giratória em 3D, planta e fotos
let plan3d = null;
const showMedia = async (i) => {
  const fig = $('media');
  plan3d?.dispose(); plan3d = null;
  if (!fig) return;
  fig.parentElement.querySelectorAll('.thumbs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.i === String(i)));
  const media = state.model ? MODELS[state.model].media : groundMedia(state.floor);
  const image = ([src, cap, alt]) => { fig.className = state.model ? 'media' : 'media cover'; fig.innerHTML = `<img src="${best(src)}" alt="${alt}" decoding="async"><figcaption>${cap}</figcaption>`; };
  if (!String(i).startsWith('3d')) return image(media[+i]);
  const id = state.model, planId = String(i).split(':')[1] || id;
  try {
    const { createPlan, PLANS } = await import('./plan3d.js');
    if (state.model !== id || !fig.isConnected) return;
    fig.className = 'media is3d';
    fig.innerHTML = '<figcaption>Planta em 3D · arraste para girar</figcaption>';
    plan3d = createPlan(fig, PLANS[planId]);
  } catch (err) {
    console.warn('Planta 3D indisponível:', err);
    image(media[0]);
  }
};

const render = () => {
  const f = floorOf(state.floor);
  const open = !!f;
  hero.classList.toggle('has-panel', open);
  document.body.classList.toggle('panel-open', open);
  panel.hidden = !open;
  viewer?.setPanel(open);
  viewer?.select(state.floor);
  unitCard.classList.toggle('under', open && !!unitId); // fotos e planta oficial por cima do cartão da unidade
  plan3d?.dispose(); plan3d = null;
  document.querySelectorAll('#floors button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === state.floor));
  if (!open) return;
  const m = MODELS[state.model];
  back.hidden = !m;
  back.textContent = m ? `‹ ${f.name}` : '';
  body.innerHTML = m ? viewModel(f, m) : f.models.length ? viewFloor(f) : viewGround(f);
  body.scrollTop = 0;
  body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter');
  if (m?.media) showMedia(m.plan ? (m.plans ? `3d:${m.plans[0][0]}` : '3d') : 0); else if (!m && !f.models.length) showMedia(0);
};
const openFloor = (k) => { state.floor = k; state.model = null; render(); };
const closePanel = () => { state.floor = state.model = null; render(); };

body.addEventListener('click', (e) => {
  const model = e.target.closest('[data-model]');
  const thumb = e.target.closest('.thumbs button');
  if (model) { state.model = model.dataset.model; render(); }
  else if (thumb) showMedia(thumb.dataset.i);
  else if (e.target.closest('[data-area]')) {
    const i = groundMedia(state.floor).findIndex(([, cap]) => cap.toLowerCase() === e.target.closest('[data-area]').dataset.area.toLowerCase());
    if (i >= 0) showMedia(i);
  } else if (e.target.closest('[data-cta]')) {
    // abre o atendimento já com o apartamento e o andar escolhidos
    const f = floorOf(state.floor);
    window.SobanskiChat?.open({ interest: state.model || 'all', where: state.model && f ? f.name : '' });
  }
});
back.addEventListener('click', () => { state.model = null; render(); });
$('panelClose').addEventListener('click', closePanel);
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (state.floor) closePanel(); else if (unitId) exitUnit(); });

/* ---------- Vista da unidade: voo até o apartamento, planta 3D isolada e cartão lateral ---------- */
const unitBack = $('unitBack'), unitCard = $('unitCard'), unitSwitch = $('unitSwitch'), usUnits = $('usUnits'), usFloor = $('usFloor'), unitZoom = $('unitZoom');
let unitId = null;
const root = document.documentElement;
const lockScroll = (on) => { root.classList.toggle('no-scroll', on); if (on) window.__lenis?.stop(); else window.__lenis?.start(); };

const tipHTML = (k) => {
  if (k === 'T') return '<small>Térreo</small><b>Garagem e hall</b><span>Estacionamento, bicicletário e hall de entrada</span><em>Clique para ver</em>';
  if (k === 'S') return '<small>Subsolo</small><b>Áreas sociais</b><span>Salão de festas, área kids e área pet</span><em>Clique para ver</em>';
  const u = unitInfo(k);
  return `<small>${u.floorName} · Final ${u.fin}</small><b>Apartamento ${k}</b><span>${u.tipo} · ${u.spec['área total']}${u.bedsTxt ? ` · ${u.bedsTxt}` : ''}</span><em>Clique para ver a planta</em>`;
};
// cartão do hover ancorado na unidade, ligado a ela por uma linha fina (como no vídeo de referência)
let tipSize = null;
const showTip = (k, at) => {
  tip.classList.toggle('on', !!k && !unitId);
  if (!k || !at) return;
  if (tip.dataset.k !== k) { tip.dataset.k = k; tip.innerHTML = tipHTML(k); tipSize = null; }
  tipSize ??= [tip.offsetWidth, tip.offsetHeight];
  const [w, h] = tipSize, gap = 48;
  const right = at.x - w - gap < 12;
  tip.classList.toggle('right', right);
  const x = right ? at.x + gap : at.x - w - gap, y = Math.max(70, Math.min(hero.clientHeight - h - 12, at.y - h / 2));
  tip.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
};

function renderCard(id) {
  const u = unitInfo(id), m = u.m, sp = u.spec;
  const rows = [['Andar', u.floorName], ['Quartos', u.beds], ['Banheiro', sp.banheiro], ['Vaga', sp['vaga de garagem']], ['Planta', sp.planta || u.tipo]].filter(([, v]) => v);
  unitCard.innerHTML = `<div class="uc-body">
    <p class="uc-status"><i aria-hidden="true"></i>${u.floorName} de 3 · Final ${u.fin}</p>
    <h2>Apartamento ${id}</h2>
    <p class="uc-sub">${u.tipo}${u.bedsTxt ? ` · ${u.bedsTxt}` : ''} · ${sp['área total']}</p>
    <div class="uc-area"><div><b>${sp['área total']}</b><span>área total</span></div><div><b>${sp['área equivalente']}</b><span>área equivalente</span></div></div>
    <dl class="uc-grid">${rows.map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <ul class="uc-feats">${m.features.map((t) => `<li>${t}</li>`).join('')}</ul>
    <div class="uc-actions"><button type="button" class="btn" data-uc="interest">Tenho interesse</button>${m.tour ? `<a class="btn btn-ghost" href="tour.html#${m.tour}">Tour 360°</a>` : ''}<button type="button" class="btn btn-ghost uc-gal" data-uc="gallery">Galeria de imagens</button></div>
    <small>Planta de divulgação e imagens ilustrativas. Mobiliário não incluso.</small>
  </div>`;
}
function renderSwitch(id) {
  usFloor.textContent = floorOf(id[0]).name;
  usUnits.innerHTML = [...UNIT_SLOTS].sort((a, b) => a.fin.localeCompare(b.fin)).map((s) => `<button type="button" data-unit="${id[0]}${s.fin}" aria-pressed="${s.fin === id.slice(1)}" aria-label="Apartamento ${id[0]}${s.fin}, ${s.tipo}"><b>${id[0]}${s.fin}</b><small>${s.tipo}</small></button>`).join('');
  unitSwitch.querySelector('[data-step="-1"]').disabled = id[0] === '1';
  unitSwitch.querySelector('[data-step="1"]').disabled = id[0] === '3';
}
// planta oficial de cada final e os ambientes que têm imagem 360° (posição em % da imagem)
const PLAN_SPOTS = {
  // só os cômodos que têm imagem 360° do projeto de interiores
  '01': ['t01', [[63, 80, 'Estar e jantar', 'ap01-sala'], [93, 68, 'Cozinha', 'ap01-sala'], [18, 74, 'Quarto 01', 'ap01-quarto'], [70, 32, 'Quarto 02', 'ap01-quarto2']]],
  '02': ['t02', [[55, 31, 'Sala', 'ap02-cozinha'], [55, 8, 'Cozinha', 'ap02-cozinha'], [55, 90, 'Quarto 01', 'ap02-quarto1'], [35, 62, 'Quarto 02', 'ap02-quarto2']]],
  '03': ['t03', [[48, 82, 'Sala', 'ap03-sala'], [50, 60, 'Jantar', 'ap03-sala'], [85, 62, 'Cozinha', 'ap03-sala'], [28, 30, 'Quarto 01', 'ap03-quarto'], [58, 24, 'Quarto 02', 'ap03-quarto2']]],
  '05': ['t05', [[35, 52, 'Sala', 'ap03-sala'], [25, 75, 'Jantar', 'ap03-sala'], [52, 80, 'Cozinha', 'ap03-sala'], [60, 24, 'Quarto 01', 'ap03-quarto'], [28, 30, 'Quarto 02', 'ap03-quarto2']]],
  '04': ['t04', [[60, 72, 'Sala', 'ap04-sala'], [70, 45, 'Cozinha', 'ap04-sala'], [48, 22, 'Quarto', 'ap04-quarto']]],
};
const unitPlan = $('unitPlan');
// a planta cabe inteira na área livre, e os botões acompanham a imagem
function fitPlan() {
  const img = $('upImg'), box = $('upBox'), fig = unitPlan.querySelector('.up-fig');
  if (!img.naturalWidth || !fig.clientWidth) return;
  const ar = img.naturalWidth / img.naturalHeight, fw = fig.clientWidth, fh = fig.clientHeight;
  const w = Math.min(fw, fh * ar);
  box.style.width = `${w}px`; box.style.height = `${w / ar}px`;
}
$('upImg').addEventListener('load', () => { fitPlan(); planZoom.reset(false); });
// zoom só na planta: pinça (dois dedos) ou toque duplo no celular, rodinha ou clique duplo no computador;
// ampliada, arrasta para andar pela planta. O resto da página não se mexe.
let navTimer = 0; // o tour do cômodo abre um instante depois do toque: um toque duplo (zoom) cancela
const planZoom = (() => {
  const box = $('upBox'), pan = $('upPan'), pts = new Map();
  let z = 1, tx = 0, ty = 0, moved = false, start = null, lastTap = 0, lastType = 'mouse';
  const MAX = 5;
  const apply = (ease) => {
    const w = box.clientWidth, h = box.clientHeight;
    z = Math.min(MAX, Math.max(1, z));
    tx = Math.min(0, Math.max(w - w * z, tx)); ty = Math.min(0, Math.max(h - h * z, ty)); // sem sair da planta
    pan.classList.toggle('ease', !!ease);
    pan.style.transform = z === 1 ? '' : `translate(${tx}px,${ty}px) scale(${z})`;
    box.classList.toggle('zoomed', z > 1);
  };
  const zoomAt = (nz, cx, cy, ease) => { // mantém o ponto (cx, cy) da caixa parado na tela
    clearTimeout(navTimer);
    nz = Math.min(MAX, Math.max(1, nz));
    tx = cx - ((cx - tx) / z) * nz; ty = cy - ((cy - ty) / z) * nz; z = nz; apply(ease);
  };
  const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  box.addEventListener('pointerdown', (e) => {
    lastType = e.pointerType;
    pts.set(e.pointerId, local(e)); box.setPointerCapture(e.pointerId);
    if (pts.size === 1) { moved = false; start = { p: local(e), tx, ty }; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; start = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], tx, ty }; moved = true; }
  });
  box.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, local(e));
    if (pts.size === 2 && start?.d) {
      const [a, b] = [...pts.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const nz = start.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / start.d;
      z = start.z; tx = start.tx + (m[0] - start.m[0]); ty = start.ty + (m[1] - start.m[1]);
      zoomAt(nz, m[0], m[1]);
    } else if (pts.size === 1 && start?.p) {
      const [x, y] = local(e), dx = x - start.p[0], dy = y - start.p[1];
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (moved && z > 1) { tx = start.tx + dx; ty = start.ty + dy; apply(); }
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size === 1) { const p = [...pts.values()][0]; start = { p, tx, ty }; } // de pinça para arrasto, sem salto
    if (pts.size) return;
    if (!moved && e.pointerType !== 'mouse') { // toque duplo: aproxima no ponto / volta ao inteiro
      const now = performance.now();
      if (now - lastTap < 300) { const [x, y] = local(e); zoomAt(z > 1 ? 1 : 2.5, x, y, true); moved = true; lastTap = 0; } else lastTap = now;
    }
  };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('dblclick', (e) => { if (lastType !== 'mouse') return; const [x, y] = local(e); zoomAt(z > 1 ? 1 : 2.5, x, y, true); });
  box.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = local(e); zoomAt(z * Math.exp(-e.deltaY * 0.0015), x, y); }, { passive: false });
  return {
    reset(ease = true) { z = 1; tx = ty = 0; apply(ease); },
    get busy() { return moved; }, // o toque foi arrasto/pinça/toque duplo: não abre o tour
  };
})();
// o toque no prédio que abre o apartamento não pode "vazar" para a planta que surge sob o dedo:
// a planta só aceita cliques que começaram nela
let upDownAt = 0;
$('upBox').addEventListener('pointerdown', () => { upDownAt = performance.now(); }, true);
$('upBox').addEventListener('click', (e) => {
  if (e.detail && performance.now() - upDownAt > 1500) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
// sem botões na planta: tocar num cômodo abre o tour do ambiente mais próximo do toque
$('upBox').addEventListener('click', (e) => {
  if (e.target.closest('.up-spot')) return;
  if (planZoom.busy) return;
  const r = $('upPan').getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
  let best = null, bd = Infinity;
  for (const a of e.currentTarget.querySelectorAll('.up-spot')) {
    const d = Math.hypot((+a.dataset.x - px) * r.width, (+a.dataset.y - py) * r.height) / 100;
    if (d < bd) { bd = d; best = a; }
  }
  if (best && bd < Math.max(r.width, r.height) * 0.4) { clearTimeout(navTimer); const href = best.href; navTimer = setTimeout(() => { location.href = href; }, 320); }
});
function renderPlan(id) {
  const [pid, spots] = PLAN_SPOTS[id.slice(1)], m = unitInfo(id).m;
  const img = $('upImg');
  img.srcset = bestSet(`assets/plan-${pid}-800.webp 800w, assets/plan-${pid}.webp 1600w`);
  img.sizes = '(max-width:860px) 90vw, 50vw';
  img.src = best(`assets/plan-${pid}.webp`);
  img.alt = `Planta oficial do ${m.name}`;
  planZoom.reset(false);
  $('upSpots').innerHTML = spots.map(([x, y, n, shot]) => `<a class="up-spot" href="tour.html#${shot}" style="left:${x}%;top:${y}%" aria-label="${n}: ver em 360°" data-x="${x}" data-y="${y}"></a>`).join('');
  unitPlan.querySelector('.up-hint').textContent = spots.length ? 'Toque num ambiente para ver em 360° · role ou clique duas vezes para ampliar' : 'Imagens 360° deste apartamento em preparação';
}
const reveal = (el) => { el.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on'))); };
const UNIT_UI = [unitPlan, unitCard, unitSwitch];
// mede o espaço que sobra entre o botão de voltar, as pílulas e o cartão e avisa a maquete:
// ela se centraliza e cabe inteira nessa área (no celular, entre as pílulas e o cartão de baixo)
function measureSafe() {
  if (!unitId || !viewer) return;
  const W = hero.clientWidth, H = hero.clientHeight;
  // celular: os botões de zoom vão para a linha do andar, fora da faixa da planta
  const safe = W > 860
    ? { t: unitBack.offsetTop + unitBack.offsetHeight + 16, r: W - unitCard.offsetLeft + 24, b: H - unitSwitch.offsetTop + 16, l: 24 }
    : { t: unitSwitch.offsetTop + unitSwitch.offsetHeight + 12, r: 0, b: H - unitCard.offsetTop + 14, l: 0 };
  viewer.setSafe(safe);
  for (const k of 'trbl') unitPlan.style.setProperty(`--${k}`, `${Math.max(0, safe[k])}px`);
  fitPlan();
}
new ResizeObserver(() => measureSafe()).observe(hero);
function enterUnit(id) {
  if (!viewer) return;
  if (unitId) return goUnit(id);
  closePanel();
  // cartão e pílulas já entram no layout (invisíveis) para a câmera saber onde enquadrar
  unitId = id;
  renderCard(id); renderSwitch(id); renderPlan(id);
  UNIT_UI.forEach((el) => { el.hidden = false; });
  measureSafe();
  // voo até a unidade; o cartão entra quando a câmera assenta no estúdio
  if (!viewer.focusUnit(id, { onCover: () => { reveal(unitPlan); setTimeout(() => { if (unitId === id) [unitCard, unitSwitch].forEach(reveal); }, 500); }, onStudio: () => UNIT_UI.forEach(reveal) })) { unitId = null; UNIT_UI.forEach((el) => { el.hidden = true; }); return; }
  tip.classList.remove('on'); tip.dataset.cur = ''; window.SobanskiCursor?.set('');
  if (scrollY > 2) (window.__lenis ? window.__lenis.scrollTo(0, { duration: 0.8 }) : scrollTo({ top: 0, behavior: 'smooth' }));
  lockScroll(true);
  unitBack.hidden = false;
  root.classList.add('unit-mode'); // textos da hero somem; fica só "Voltar ao prédio"
}
// troca entre unidades sem voltar à vista externa: cross-fade da planta e do cartão
function goUnit(id) {
  if (!unitId || id === unitId) return;
  if (!viewer.switchUnit(id)) return;
  unitId = id;
  unitCard.classList.add('swap');
  unitPlan.classList.add('swap');
  setTimeout(() => { renderCard(id); renderPlan(id); unitCard.scrollTop = 0; unitCard.classList.remove('swap'); unitPlan.classList.remove('swap'); measureSafe(); }, 260);
  renderSwitch(id);
}
function exitUnit() {
  if (!unitId) return;
  if (!viewer.exitUnit({
    onLanding: () => root.classList.remove('unit-mode'),
    onDone: () => { unitBack.hidden = true; unitId = null; lockScroll(false); },
  })) return;
  closePanel();
  for (const el of UNIT_UI) { el.classList.remove('on'); setTimeout(() => { if (!el.classList.contains('on')) el.hidden = true; }, 600); }
}
unitBack.addEventListener('click', exitUnit);
unitZoom.addEventListener('click', (e) => {
  const z = e.target.closest('[data-zoom]')?.dataset.zoom;
  if (z === 'in') viewer?.zoomBy(0.75); else if (z === 'out') viewer?.zoomBy(1 / 0.75); else if (z === 'fit') viewer?.zoomReset();
});
unitSwitch.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !unitId) return;
  if (b.dataset.unit) goUnit(b.dataset.unit);
  else if (b.dataset.step) { const f = Math.min(3, Math.max(1, +unitId[0] + +b.dataset.step)); goUnit(`${f}${unitId.slice(1)}`); }
});
unitCard.addEventListener('click', (e) => {
  const a = e.target.closest('[data-uc]');
  if (!a || !unitId) return;
  const u = unitInfo(unitId);
  if (a.dataset.uc === 'interest') window.SobanskiChat?.open({ interest: u.model, where: `${u.floorName}, apartamento ${unitId}` });
  else if (a.dataset.uc === 'plan') openPlan(a.querySelector('img'));
  else if (a.dataset.uc === 'gallery') openGallery(PLAN_SPOTS[u.fin]?.[0] || u.model);
});
// planta oficial em tela cheia, inteira (sem corte), com a versão em alta definição
const planView = $('planView'), planImg = planView.querySelector('img'), hint = planView.querySelector('.pv-hint');
const tapWord = matchMedia('(pointer: fine)').matches ? 'Clique' : 'Toque', dragWord = matchMedia('(pointer: fine)').matches ? 'Role' : 'Arraste';
let planReturn = null;
function openPlan(img) {
  planReturn = document.activeElement;
  // abre na hora com a versão do cartão (já baixada) e troca pela alta definição quando ela chegar
  const small = img.currentSrc || img.src, full = small.replace(/-800\.(webp|avif)(\?.*)?$/, '.$1');
  planImg.alt = img.alt; planImg.src = small;
  if (full !== small) { const hi = new Image(); hi.src = full; hi.decode().then(() => { if (!planView.hidden && planImg.src === small) planImg.src = full; }).catch(() => {}); }
  planView.classList.remove('zoom'); hint.textContent = `${tapWord} na planta para ampliar`;
  planView.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => planView.classList.add('on')));
  planView.querySelector('button').focus();
}
function closePlan() {
  if (planView.hidden) return;
  planView.classList.remove('on');
  setTimeout(() => { planView.hidden = true; planView.classList.remove('zoom'); }, 300);
  planReturn?.focus?.();
}
planView.addEventListener('click', (e) => {
  if (e.target.closest('.pv-close') || (e.target === planView && !planView.classList.contains('zoom'))) return closePlan();
  if (e.target !== planImg) return;
  // amplia no ponto tocado (ou volta a caber inteira na tela)
  const r = planImg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
  const zoom = planView.classList.toggle('zoom');
  hint.textContent = zoom ? `${dragWord} para ver · ${tapWord.toLowerCase()} para reduzir` : `${tapWord} na planta para ampliar`;
  if (zoom) { planView.scrollLeft = fx * planImg.offsetWidth - innerWidth / 2; planView.scrollTop = fy * planImg.offsetHeight - innerHeight / 2; }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !planView.hidden) { e.stopImmediatePropagation(); closePlan(); } }, true);
const selectFromBuilding = (k) => { dismissIntro(); viewer?.highlight(null); showTip(null); return k === 'T' || k === 'S' ? openFloor(k) : enterUnit(k); };

$('floors').innerHTML = FLOORS.map((f) => `<button type="button" data-k="${f.k}" aria-pressed="false" aria-label="${f.name}"><b>${f.k}</b><span>${f.name}</span></button>`).join('');
$('floors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) selectFromBuilding(/^[TS]$/.test(b.dataset.k) ? b.dataset.k : `${b.dataset.k}01`); });
// realce do andar só com mouse: no toque não existe "sair de cima", e o aviso (Térreo · Áreas sociais) ficava preso
$('floors').addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') viewer?.highlight(e.target.closest('button')?.dataset.k ?? null); });
$('floors').addEventListener('pointerleave', () => viewer?.highlight(null));
// destaque dourado que desliza entre os andares (em vez de cada botão acender seco)
{
  const fl = $('floors'), ind = document.createElement('i');
  ind.className = 'fl-ind'; ind.setAttribute('aria-hidden', 'true'); fl.prepend(ind);
  const to = (btn) => {
    if (!btn) { fl.classList.remove('has-ind'); return; }
    const b = btn.querySelector('b'), r = b.getBoundingClientRect(), p = fl.getBoundingClientRect();
    ind.style.transform = `translate(${r.left - p.left - fl.clientLeft}px, ${r.top - p.top - fl.clientTop}px)`;
    fl.classList.add('has-ind'); fl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === btn));
  };
  const rest = () => to(fl.querySelector('button[aria-pressed="true"]'));
  fl.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b) to(b); });
  fl.addEventListener('pointerdown', (e) => to(e.target.closest('button')));
  fl.addEventListener('focusin', (e) => to(e.target.closest('button')));
  fl.addEventListener('pointerleave', rest);
  fl.addEventListener('focusout', rest);
  new MutationObserver(rest).observe(fl, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
}

/* ---------- Abertura: SOBANSKI / INCORPORADORA — APRESENTA, depois o edifício ---------- */
const intro = $('intro'), introMsg = $('introMsg'), introTitle = $('introTitle');
// some com o título e a mensagem da abertura na hora (menu, andar, tour...), mesmo antes do tempo deles
let introCancelled = false;
function dismissIntro() {
  if (introCancelled) return; introCancelled = true;
  for (const el of [$('introTitle'), $('introMsg')]) { el.classList.remove('on'); el.hidden = true; }
  hero.classList.add('title-in');
}
let introState = 'off', introTimer = 0, introBuildingReady = false, introGo, holdUntil = 0, viewerReady = false, calibrated = false;
// mede a GPU do aparelho durante a pausa da abertura (o prédio é desenhado por trás da tela preta):
// assim a descida da câmera já começa na resolução que o aparelho sustenta sem perder quadros
const calibrate = () => {
  if (calibrated || !viewerReady || introState !== 'playing' || !holdUntil || holdUntil - performance.now() < 1000) return;
  calibrated = true; viewer.calibrate();
};
const introStarted = new Promise((r) => { introGo = r; });
const wantContact = location.hash === '#contato'; // vindo do "Tenho interesse" do tour
(() => {
  // toca sempre que o site é aberto ou atualizado (exceto para quem pede menos movimento)
  if (calm) { introGo(); if (wantContact) setTimeout(() => window.SobanskiChat?.open(), 600); return; }
  if (location.hash) { history.replaceState(null, '', location.pathname + location.search); scrollTo(0, 0); }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  introState = 'playing';
  intro.hidden = false;
  document.documentElement.classList.add('intro-on');
  // segura 2 s depois que APRESENTA termina de surgir (com limite de segurança)
  intro.querySelector('.intro-pre').addEventListener('animationend', () => { clearTimeout(introTimer); introTimer = setTimeout(endIntro, 2000); holdUntil = performance.now() + 2000; calibrate(); }, { once: true });
  // as letras só começam a entrar com as fontes prontas (no máximo 1,2 s de espera na tela preta):
  // sem isso a fonte trocava no meio da animação e as letras davam um salto
  const go = () => { if (intro.classList.contains('go')) return; intro.classList.add('go'); introTimer = setTimeout(endIntro, 9000); introGo(); };
  const fonts = document.fonts ? Promise.all(['500 48px Cinzel', '500 16px Cinzel', '400 14px Jost'].map((f) => document.fonts.load(f))) : Promise.resolve();
  fonts.then(go, go);
  setTimeout(go, 1200);
})();
function introReady() { introBuildingReady = true; if (introState === 'waiting') revealBuilding(); }
function endIntro(skipped = false) {
  if (introState !== 'playing') return;
  clearTimeout(introTimer);
  introState = skipped ? 'skipped' : 'waiting';
  intro.classList.add('out');
  setTimeout(() => { intro.hidden = true; }, 900);
  if (skipped) { document.documentElement.classList.remove('intro-on'); return; }
  if (introBuildingReady || hero.classList.contains('no3d')) revealBuilding();
}
function revealBuilding() {
  introState = 'done';
  viewer?.intro(2800);
  document.documentElement.classList.remove('intro-on');
  hero.classList.add('intro-reveal');
  // cada etapa conta o tempo a partir de quando a anterior de fato apareceu
  // título e mensagem só aparecem com o topo à vista e somem se a pessoa rolar a página
  const away = () => scrollY > innerHeight * 0.25;
  const titleIn = () => hero.classList.add('title-in');
  const hideNow = () => { if (!away()) return; for (const el of [introTitle, introMsg]) { el.classList.remove('on'); el.hidden = true; } titleIn(); removeEventListener('scroll', hideNow); };
  addEventListener('scroll', hideNow, { passive: true });
  if (wantContact) { titleIn(); setTimeout(() => window.SobanskiChat?.open(), 900); return; }
  const show = (el, delay, dur, next) => setTimeout(() => {
    if (away() || introCancelled) return;
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('on');
      setTimeout(() => { el.classList.remove('on'); setTimeout(() => { el.hidden = true; if (!introCancelled) next?.(); }, 900); }, dur);
    }));
  }, delay);
  // SANTA ANA em destaque; quando ele sai, entra o título do topo e então a mensagem
  show(introTitle, 250, 2400, () => { titleIn(); show(introMsg, 300, 2800); });
}

/* ---------- Maquete 3D ----------
   O módulo já vem baixando em paralelo (modulepreload); só a montagem da cena (trabalho pesado de
   CPU) espera as letras da abertura começarem. As letras animam no compositor da GPU, então seguem
   fluidas mesmo enquanto o prédio é montado; antes, a montagem segurava a tela preta por segundos. */
/* ---------- O que não faz parte da abertura vem depois dela ----------
   A rolagem cinematográfica (GSAP + ScrollTrigger + Lenis) e as fotos grandes das seções de baixo
   não disputam a rede com as fontes e o 3D: só começam a baixar quando o módulo 3D já chegou (ou
   depois de 4 s). Durante a abertura a página não rola, então tudo chega antes de ser visto. */
let lateDone = false;
function late() {
  if (lateDone) return; lateDone = true;
  import('./cinema.js');
  for (const el of document.querySelectorAll('[data-late]')) {
    if (el.dataset.srcset) el.srcset = el.dataset.srcset;
    if (el.dataset.src) el.src = el.dataset.src;
    el.removeAttribute('data-late');
  }
}
introStarted.then(() => setTimeout(late, 4000));
addEventListener('scroll', late, { once: true, passive: true });

introStarted.then(() => { preloadChunks('sb-3d'); return import('./building.js'); }).then(({ createViewer }) => {
  late();
  viewer = createViewer($('viewer'), {
    onSelect: selectFromBuilding,
    onHover: (k, e, at) => {
      if (e && e.type === 'pointermove' && tip.dataset.cur !== String(k)) { tip.dataset.cur = String(k); window.SobanskiCursor?.set(k ? 'Ver' : 'Girar'); }
      showTip(k, at);
    },
  });
  if (new URLSearchParams(location.search).has('debug3d')) window.__viewer = viewer;
  hero.classList.add('ready');
  if (introState === 'playing' || introState === 'waiting') viewer.prime();
  viewer.whenReady.then(() => {
    viewerReady = true; calibrate(); introReady(); // só revela com o primeiro quadro do prédio desenhado
    // plantas 3D e shaders do estúdio preparados em segundo plano, nos momentos em que não aparece
    viewer.preload();
  });
}).catch((err) => {
  console.warn('Maquete 3D indisponível:', err);
  late();
  hero.classList.add('no3d');
  introReady();
});

/* ---------- Andamento da obra ----------
   ATUALIZE AQUI: percentual concluído de cada etapa (0 a 100), a previsão de entrega e a data da
   última atualização. A barra geral ("Obra") é a média das etapas. */
const OBRA = {
  prazo: '10/2029',
  atualizado: '',
  etapas: [
    ['Fundação', 0], ['Estrutura', 0], ['Alvenaria', 0], ['Elétrica e hidráulica', 0],
    ['Reboco', 0], ['Revestimento', 0], ['Gesso', 0], ['Pintura', 0],
    ['Esquadrias', 0], ['Paisagismo', 0],
  ],
};
{
  const geral = Math.round(OBRA.etapas.reduce((a, [, v]) => a + v, 0) / OBRA.etapas.length);
  const row = (n, v, cls = '') => `<li class="${cls}"><span>${n}</span><b>${v}%</b><i style="--p:${v / 100}"></i></li>`;
  $('obraStages').innerHTML = row('Obra', geral, 'total') + OBRA.etapas.map(([n, v]) => row(n, v)).join('');
  $('obraPrazo').textContent = OBRA.prazo;
  $('obraUpd').textContent = OBRA.atualizado ? `Atualizado em ${OBRA.atualizado}` : '';
  // as barras enchem quando a seção aparece
  new IntersectionObserver((es, ob) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('go'); ob.disconnect(); } }), { threshold: 0.3 }).observe($('obraStages'));
}

/* ---------- Rolagem: menu ---------- */
const nav = $('nav');
let ticking = false, navSolid = null;
const update = () => {
  ticking = false;
  const solid = hero.getBoundingClientRect().bottom < 80;
  if (solid !== navSolid) { navSolid = solid; nav.classList.toggle('solid', solid); }
};
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
update();

const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });

/* ---------- Menu ---------- */
const navMenu = $('navMenu'), navShade = $('navShade'), navToggle = $('navToggle');
const setNav = (open) => {
  if (open) dismissIntro();
  navMenu.hidden = navShade.hidden = !open;
  navToggle.setAttribute('aria-expanded', open);
  if (open) navMenu.querySelector('a')?.focus(); else navToggle.focus({ preventScroll: true });
};
navToggle.addEventListener('click', () => setNav(true));
$('navClose').addEventListener('click', () => setNav(false));
navShade.addEventListener('click', () => setNav(false));
navMenu.addEventListener('click', (e) => { if (e.target.closest('a')) setNav(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !navMenu.hidden) setNav(false); });

$('year').textContent = new Date().getFullYear();

/* ---------- Tour 360°: pré-carrega os módulos na intenção (mouse em cima, foco ou toque) ---------- */
// o build lista em meta tags os arquivos de cada parte (nomes com hash): pedidos todos de uma vez,
// em paralelo, em vez de um puxar o outro em cascata
function preloadChunks(name) {
  const list = document.querySelector(`meta[name="${name}"]`)?.content.split(',').filter(Boolean) || [];
  for (const href of list) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = href; document.head.appendChild(l); }
}
let tourWarm = false;
const warmTour = (e) => {
  if (tourWarm || !e.target.closest?.('a[href^="tour.html"]')) return;
  tourWarm = true;
  preloadChunks('sb-tour');
};
for (const ev of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(ev, warmTour, { passive: true });

/* ---------- Plantas: galeria de imagens e tour 360° de cada apartamento ---------- */
{
  const box = $('gbox'), img = $('gboxImg'), cap = $('gboxCap'), thumbs = $('gboxThumbs');
  let list = [], at = 0, model = null, lastFocus = null;
  const show = (i) => {
    at = (i + list.length) % list.length;
    const [src, c, alt] = list[at];
    img.src = best(src); img.alt = alt; cap.textContent = c;
    thumbs.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === at));
  };
  window.openGallery = (planId) => {
    const card = document.querySelector(`.g-plan[data-plan="${planId}"]`) || document.querySelector(`.g-plan[data-model="${planId}"]`);
    if (!card) return;
    model = card.dataset.model;
    const m = MODELS[model];
    list = m.media.filter(([src]) => !src.includes('planta-')); // a planta já está no cartão
    $('gboxTitle').textContent = card.querySelector('h3').textContent;
    thumbs.innerHTML = list.map(([src, c], i) => `<button type="button" data-i="${i}" aria-label="${c}"><img src="${thumb(src)}" alt="" loading="lazy"></button>`).join('');
    const tour = $('gboxTour'); tour.hidden = !m.tour; if (m.tour) tour.href = `tour.html#${m.tour}`;
    lastFocus = document.activeElement;
    box.hidden = false; document.body.classList.add('gbox-open');
    show(0); box.querySelector('.gbox-x').focus();
  };
  const close = () => { box.hidden = true; document.body.classList.remove('gbox-open'); lastFocus?.focus?.({ preventScroll: true }); };
  document.querySelector('.plans-x')?.addEventListener('click', (e) => { const b = e.target.closest('[data-gallery]'); if (b) openGallery(b.closest('.g-plan').dataset.plan); });
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target.closest('.gbox-x')) return close();
    if (e.target.closest('.prev')) return show(at - 1);
    if (e.target.closest('.next')) return show(at + 1);
    const t = e.target.closest('[data-i]'); if (t) return show(+t.dataset.i);
    if (e.target.closest('#gboxCta')) { close(); window.SobanskiChat?.open({ interest: model, where: '' }); }
  });
  addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') show(at - 1); else if (e.key === 'ArrowRight') show(at + 1);
  });
}
