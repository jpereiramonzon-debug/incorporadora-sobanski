// Maquete 3D do Edifício Santa Ana: giro 360°, unidades clicáveis na fachada e voo de câmera até a
// planta 3D isolada de cada apartamento num estúdio claro.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeStatic } from './merge.js';
import { enhanceMaterials, skyEnvironment, withFilm } from './lookdev.js';
import { buildPlanGroup, PLANS } from './plan3d.js';
import { loadPredio } from './predio.js';

// cartão de folhagem: tufo de folhas recortado por transparência (substitui as copas de esferas)
function leafCardTex() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.strokeStyle = 'rgba(70,52,30,.9)'; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(s / 2, s); g.quadraticCurveTo(s * (0.3 + r() * 0.4), s * 0.6, s * (0.15 + r() * 0.7), s * (0.15 + r() * 0.3)); g.stroke(); }
  for (let i = 0; i < 95; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * s * 0.42;
    const x = s / 2 + Math.cos(a) * d, y = s * 0.48 + Math.sin(a) * d * 0.9;
    const l = 46 + r() * 34 | 0;
    g.fillStyle = `hsl(${92 + r() * 26},${32 + r() * 22}%,${l}%)`;
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
    g.beginPath(); g.ellipse(0, 0, 9 + r() * 9, 4 + r() * 3.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,230,.18)'; g.beginPath(); g.ellipse(-2, -1, 5, 1.5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const FLOOR_Y = { S: -1.5, T: 1.5, 1: 4.5, 2: 7.5, 3: 10.5 };
const HOME_Y = 6.6; // um pouco mais baixo: a base do prédio (térreo e subsolo) entra no quadro

/* ---------- unidades na fachada ----------
   Cada andar (1º a 3º) tem 5 apartamentos. Cada "slot" diz onde fica a unidade no volume do prédio
   (caixa x0,x1,z0,z1), o ponto da fachada que a câmera mira (at), de que lado a câmera chega (az),
   e qual planta 3D é revelada no estúdio. Id da unidade = andar + final (ex.: 201).
   Posições aproximadas a partir das vistas oficiais: confirme com a incorporadora e ajuste aqui. */
// posição de cada unidade no pavimento tipo (projeto arquitetônico, AP 01 a AP 05), já no
// referencial da maquete: x = lateral (- esquerda, + direita, olhando da rua), z = profundidade
// (+14,35 = fachada da rua, -15,35 = fundos). box = área principal; boxes = áreas extras (o AP 01 é em L)
export const SLOTS = [
  { fin: '01', plan: 't01', box: [-0.35, 5.05, 7.48, 14.35], boxes: [[-5.05, -0.35, 11.65, 14.35]], at: [2.4, 14.35], az: 0.42 },
  { fin: '02', plan: 't02', box: [-5.05, -0.35, -0.65, 11.65], at: [-5.05, 5.5], az: -Math.PI / 2 + 0.34 },
  { fin: '03', plan: 't03', box: [-5.05, 0.25, -15.35, -5.1], at: [-5.05, -10.2], az: -Math.PI / 2 - 0.34 },
  { fin: '05', plan: 't05', box: [0.25, 5.05, -15.35, -4.6], at: [5.05, -10], az: Math.PI / 2 + 0.34 },
  { fin: '04', plan: 't04', box: [0.25, 5.05, -4.45, 7.48], at: [5.05, 1.5], az: Math.PI / 2 - 0.34 },
];
const SLAB = { 1: 3, 2: 6, 3: 9 };
const slotOf = (id) => SLOTS.find((s) => s.fin === id.slice(1));
const ease3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // power3.inOut
const clamp01 = (t) => Math.min(1, Math.max(0, t));

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---------- texturas ---------- */
const noiseTex = () => {
  const t = tex(256, 256, (g, w, h) => {
    const d = g.createImageData(w, h);
    const r = rng(7);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 118 + r() * 34;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  return t;
};

// reboco: manchas suaves de tom (desempenadeira) e grão fino, repetível nas 2 direções. Usada como cor
// (multiplica a cor do material): tira o aspecto de cor chapada das paredes, como nos renders oficiais
const plasterTex = () => {
  const t = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
    const r = rng(11);
    const blob = (x, y, rad, a) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${a > 0 ? '255,255,255' : '150,146,142'},${Math.abs(a)})`); gr.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    } };
    for (let i = 0; i < 90; i++) blob(r() * w, r() * h, 40 + r() * 120, (r() - 0.5) * 0.14);
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 14; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    g.putImageData(d, 0, 0);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.5, 1.5);
  return t;
};

const windowTex = (lit, tall, seed) => tex(320, tall ? 576 : 416, (g, W2, H2) => {
  g.scale(2, 2); const w = W2 / 2, h = H2 / 2;
  const r = rng(seed);
  g.fillStyle = '#121214'; g.fillRect(0, 0, w, h);
  const m = 9;
  const grad = g.createLinearGradient(0, 0, 0, h);
  if (lit) {
    const warm = r() > 0.4;
    grad.addColorStop(0, warm ? '#fff3d4' : '#fff8e8');
    grad.addColorStop(1, warm ? '#f1ab58' : '#f4c888');
  } else { grad.addColorStop(0, '#343b55'); grad.addColorStop(0.55, '#1c2132'); grad.addColorStop(1, '#141722'); }
  g.fillStyle = grad; g.fillRect(m, m, w - 2 * m, h - 2 * m);
  if (lit) { // cortinas e sombra do interior
    g.fillStyle = 'rgba(255,252,240,.6)';
    const c = 0.16 + r() * 0.18;
    g.fillRect(m, m, (w - 2 * m) * c, h - 2 * m);
    g.fillRect(w - m - (w - 2 * m) * c, m, (w - 2 * m) * c, h - 2 * m);
    g.fillStyle = 'rgba(120,70,20,.22)'; g.fillRect(m, h * 0.72, w - 2 * m, h * 0.28 - m);
  } else {
    g.fillStyle = 'rgba(255,190,150,.10)';
    g.beginPath(); g.moveTo(m, h * 0.5); g.lineTo(w - m, h * 0.2); g.lineTo(w - m, h * 0.36); g.lineTo(m, h * 0.7); g.fill();
  }
  g.fillStyle = '#121214';
  g.fillRect(w / 2 - 3, 0, 6, h);
  g.fillRect(0, h * (tall ? 0.2 : 0.3) - 2.5, w, 5);
});

// ferro trabalhado das varandas como nas imagens oficiais: faixas de argolas em cima e embaixo,
// balaústres e, a cada módulo, um ornamento central de volutas em lira com losango (fundo transparente)
const gradeTex = () => tex(512, 1024, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = '#0c0c0d'; g.lineCap = 'round'; g.lineJoin = 'round';
  const cx = w / 2;
  g.fillRect(0, 0, w, 24); g.fillRect(0, 118, w, 12); g.fillRect(0, h - 26, w, 26); g.fillRect(0, h - 126, w, 12);
  g.lineWidth = 8;
  for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(w / 8 + k * w / 4, 71, 25, 0, Math.PI * 2); g.stroke(); }
  for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(w / 8 + k * w / 4, h - 70, 22, 0, Math.PI * 2); g.stroke(); }
  for (const x of [0, w / 4, w / 2, 3 * w / 4, w]) g.fillRect(x - 7, 0, 14, h);
  // colares nos balaústres laterais
  for (const x of [w / 4, 3 * w / 4]) for (const y of [h * 0.34, h * 0.66]) g.fillRect(x - 15, y - 9, 30, 18);
  // ornamento central: volutas espelhadas em forma de lira, losango e flor
  g.lineWidth = 11;
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(cx, 250);
    g.bezierCurveTo(cx + s * 30, 270, cx + s * 110, 300, cx + s * 100, 380);
    g.bezierCurveTo(cx + s * 92, 430, cx + s * 40, 430, cx + s * 42, 395);
    g.bezierCurveTo(cx + s * 44, 370, cx + s * 72, 370, cx + s * 70, 392);
    g.stroke();
    g.beginPath(); g.moveTo(cx, h - 250);
    g.bezierCurveTo(cx + s * 30, h - 270, cx + s * 110, h - 300, cx + s * 100, h - 380);
    g.bezierCurveTo(cx + s * 92, h - 430, cx + s * 40, h - 430, cx + s * 42, h - 395);
    g.bezierCurveTo(cx + s * 44, h - 370, cx + s * 72, h - 370, cx + s * 70, h - 392);
    g.stroke();
    // folhas ao lado do losango
    g.beginPath(); g.moveTo(cx, h / 2);
    g.bezierCurveTo(cx + s * 50, h / 2 - 70, cx + s * 105, h / 2 - 20, cx + s * 85, h / 2 + 20);
    g.bezierCurveTo(cx + s * 70, h / 2 + 50, cx + s * 35, h / 2 + 35, cx + s * 45, h / 2 + 5);
    g.stroke();
  }
  g.beginPath(); g.moveTo(cx, h / 2 - 85); g.lineTo(cx + 40, h / 2); g.lineTo(cx, h / 2 + 85); g.lineTo(cx - 40, h / 2); g.closePath(); g.stroke();
  g.beginPath(); g.arc(cx, h / 2, 14, 0, Math.PI * 2); g.fill();
  for (const y of [215, h - 215]) { g.beginPath(); g.arc(cx, y, 20, 0, Math.PI * 2); g.fill(); }
});

const blockTex = () => tex(64, 1024, (g, w, h) => {
  g.fillStyle = '#a57b45'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 2; x++) {
    const gr = g.createRadialGradient(x * 32 + 16, y * 32 + 16, 2, x * 32 + 16, y * 32 + 16, 20);
    gr.addColorStop(0, '#fff6dd'); gr.addColorStop(1, '#f6c987');
    g.fillStyle = gr; g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
  }
});

const coneTex = () => tex(64, 128, (g, w, h) => {
  const v = g.createLinearGradient(0, h, 0, 0);
  v.addColorStop(0, 'rgba(255,205,140,.95)'); v.addColorStop(0.5, 'rgba(255,190,120,.3)'); v.addColorStop(1, 'rgba(255,190,120,0)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const hz = g.createLinearGradient(0, 0, w, 0);
  hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(0.5, 'rgba(0,0,0,1)'); hz.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hz; g.fillRect(0, 0, w, h);
});

// luz do LED lavando a parede logo abaixo da faixa (forte no alto, some em ~1 m)
const washTex = () => tex(16, 128, (g, w, h) => {
  const v = g.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(255,206,150,.85)'); v.addColorStop(0.25, 'rgba(255,196,140,.35)'); v.addColorStop(1, 'rgba(255,190,130,0)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
});

const glowTex = () => tex(256, 256, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,214,170,1)'); r.addColorStop(0.25, 'rgba(255,170,120,.45)'); r.addColorStop(1, 'rgba(255,150,110,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

const signTex = () => {
  const draw = (g, w, h) => {
    g.fillStyle = '#efe4cf'; g.fillRect(0, 0, w, h);
    const flag = (x, y, top, bottom) => { g.fillStyle = top; g.fillRect(x, y, 46, 15); g.fillStyle = bottom; g.fillRect(x, y + 15, 46, 15); };
    // a cor do texto é definida depois de cada bandeira (antes o nome saía no amarelo da última bandeira)
    const BROWN = '#5a3820'; g.textBaseline = 'middle';
    flag(60, 48, '#ffffff', '#d4213d'); g.fillStyle = BROWN; g.font = '40px Georgia, serif'; g.textAlign = 'left'; g.fillText('Witamy', 120, 64);
    flag(w - 106, 48, '#0057b7', '#ffd700'); g.fillStyle = BROWN; g.textAlign = 'right'; g.fillText('Laskavo prosymo', w - 120, 64);
    g.fillStyle = BROWN; g.textAlign = 'center'; g.font = 'italic 600 112px Georgia, serif'; g.fillText('Edifício Santa Ana', w / 2, h * 0.62);
  };
  return tex(1024, 310, draw);
};
const nameTex = () => tex(512, 150, (g, w, h) => {
  g.fillStyle = '#e8e2d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '500 92px Georgia, serif'; g.fillText('Sobanski', w / 2, h / 2);
});

/* ---------- cena ---------- */
export function createViewer(container, { onHover = () => {}, onSelect = () => {} } = {}) {
  // qualidade adaptada ao aparelho: celular e máquinas modestas usam menos pixels e efeitos
  const coarse = matchMedia('(pointer: coarse)').matches;
  const modest = coarse || (navigator.hardwareConcurrency || 8) <= 4;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  // densidade da TELA (fixa: mudar o tamanho do canvas apaga a imagem). Celular até 2x, desktop 1,5x
  // com MSAA 4x (indistinguível de 2x numa tela Retina). A resolução em que a cena é de fato
  // desenhada é escolhida à parte, conforme o aparelho aguenta (ver "resolução dinâmica").
  const PR = Math.min(devicePixelRatio, coarse ? 2 : 1.5);
  renderer.setPixelRatio(PR);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // a cena é estática: sombras calculadas uma vez
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12; // fachada mais clara e legível ao entardecer
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Maquete 3D do Edifício Santa Ana. Arraste para girar e clique em um andar.');
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x56665a, 0.0009); // névoa leve, verde-acinzentada como no render (Blender): o gramado se dissolve no horizonte sem lavar o prédio
  { // cúpula do céu ao entardecer, com brilho do pôr do sol e estrelas
    const g = new THREE.SphereGeometry(480, 48, 32);
    const stops = [[-1, 0x56665a], [0, 0x5f6e64], [0.025, 0xf2ad76], [0.075, 0xcdb4a8], [0.17, 0x9cb0d2], [0.38, 0x5a78b4], [1, 0x14224f]]; // azul do entardecer com o horizonte laranja, como nas imagens oficiais
    const c = new THREE.Color(), c2 = new THREE.Color(), cols = [];
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 480;
      let j = 1; while (j < stops.length - 1 && y > stops[j][0]) j++;
      const [y0, h0] = stops[j - 1], [y1, h1] = stops[j];
      c.set(h0).lerp(c2.set(h1), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
    const sunset = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, fog: false, depthWrite: false, opacity: 0.85 }));
    sunset.position.set(-330, 26, 250); sunset.scale.set(420, 200, 1); scene.add(sunset);
    const rs = rng(11), sp = [];
    for (let i = 0; i < 500; i++) {
      const a = rs() * Math.PI * 2, e = 0.35 + rs() * 1.2;
      sp.push(460 * Math.cos(e) * Math.cos(a), 460 * Math.sin(e), 460 * Math.cos(e) * Math.sin(a));
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })));
  }
  const camera = new THREE.PerspectiveCamera(29, 1, 2, 700); // lente um pouco mais longa: menos distorção, leitura de foto de arquitetura

  // céu HDR do entardecer como ambiente: reflexos coerentes em vidros e metais e luz ambiente suave
  scene.environment = skyEnvironment(renderer, { zenith: 0x0d1638, mid: 0x8fa2c8, horizon: 0xf2b07a, ground: 0x241e1a, sunDir: [-0.79, 0.07, 0.6], sunColor: 0xffd2a8, sunPower: 22 });
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight(0xb2bdbc, 0x3c4a30, 1.05)); // céu neutro e luz rebatida esverdeada do gramado
  const sun = new THREE.DirectionalLight(0xffdfc6, 1.75); // sol baixo, quente mas sem tingir a fachada greige de rosa
  sun.position.set(-34, 17, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(innerWidth < 860 ? 2048 : 3072); // 4096² ocupava 64 MB de GPU; 3072² (36 MB) mantém a nitidez da sombra
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 100 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xd6d4e6, 0.85); // luz de preenchimento do lado oposto ao sol
  fill.position.set(30, 14, -24); scene.add(fill);

  const noise = noiseTex();
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...o });
  const wall = M(0xb9b2a8, { bumpMap: noise, bumpScale: 1.2 });
  const wallDark = M(0x4d4944, { bumpMap: noise, bumpScale: 1.2 });
  const trim = M(0x35322f, { roughness: 0.8 });
  const muro = M(0xb5ab9c, { bumpMap: noise, bumpScale: 1 });
  const metal = M(0x1b1b1d, { roughness: 0.55, metalness: 0.4 });
  const glow = (hex, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) });
  const led = glow(0xffd29a, 1.15); // faixa de LED: brilho contido, sem apagar as esquadrias em volta
  const lamp = glow(0xffe2b8, 3.2);

  const box = (w, h, d, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    scene.add(m); return m;
  };
  const plane = (w, h, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  };

  // ===== o prédio: modelo 3D do projeto (SketchUp da arquiteta), carregado à parte (js/predio.js) =====
  // o chão em volta do lote; o lote, a rua, o muro e o prédio vêm do modelo
  // terreno em declive: na altura da rua na frente e descendo nos fundos até o nível do subsolo
  // (salão, kids e pet), para o subsolo aparecer quando o prédio está de costas. Dentro do lote vale
  // o terreno do próprio modelo; ali o chão afunda e fica escondido por baixo
  // gramado em volta do lote: textura em escala real (manchas de ~1 a 6 m) e fosco. Antes o ajuste
  // automático de acabamento punha uma variação de brilho esticada por centenas de metros, que
  // aparecia como ondas de água/lama no chão
  const grassTex = (() => {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = rng(7);
    g.fillStyle = '#38522b'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { // manchas suaves de tom (repetem sem emenda)
      const x = r() * S, y = r() * S, rad = 4 + r() * 22, v = r();
      g.fillStyle = v < 0.5 ? `rgba(28,36,20,${0.05 + r() * 0.08})` : `rgba(92,104,60,${0.04 + r() * 0.07})`;
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.arc(x + dx, y + dy, rad, 0, 7); g.fill(); }
    }
    const d = g.getImageData(0, 0, S, S); // grão fino de folhas
    for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 18; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n * 0.6; }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })();
  const groundM = M(0xffffff, { roughness: 1, map: grassTex });
  groundM.userData.flat = true; groundM.bumpMap = null;
  // longe do lote a textura se dissolve na cor média do gramado: repetida a 100+ m ela virava listras
  groundM.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGXZ;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGXZ;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.068, 0.024), smoothstep(30.0, 75.0, length(vGXZ - vec2(2.0, 9.0))));');
  };
  groundM.customProgramCacheKey = () => 'ground-fade';
  const worldUV = (g, k = 1 / 7) => { // textura presa ao chão (7 m por repetição), igual em todas as faixas
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * k, p.getZ(i) * k);
  };
  const LOT = [-15.3, 20.6, -16.7, 34.8]; // x0, x1, z0, z1 do terreno do modelo, no referencial da maquete
  // altura do gramado de fora: a mesma do gramado do lote na divisa (medida no modelo: 0 na rua,
  // -2,55 m no fundo), e depois do fundo segue descendo até -3,2. Antes ficava na altura da rua até
  // z = -12 e o lote, mais baixo, virava um degrau de até 1,7 m com a borda solta na frente do subsolo
  const LOT_H = [[24.85, 0], [20, -0.13], [10, -0.53], [5, -0.73], [0, -0.92], [-3, -1.04], [-6, -1.16], [-8, -1.24], [-10, -1.39], [-12, -1.74], [-14, -2.1], [-16.7, -2.56], [-20, -2.95], [-24, -3.2]];
  const slope = (z) => {
    if (z >= LOT_H[0][0]) return 0;
    for (let i = 1; i < LOT_H.length; i++) {
      const [z1, h1] = LOT_H[i];
      if (z >= z1) { const [z0, h0] = LOT_H[i - 1]; return h1 + (h0 - h1) * (z - z1) / (z0 - z1); }
    }
    return -3.2;
  };
  // o terreno de fora é feito de 4 faixas que terminam exatamente na borda do lote: nenhuma face
  // inclinada atravessa a divisa (antes, uma grade de 2,5 m descia em rampa para dentro do lote e
  // invadia o pátio do subsolo, onde ficam salão, kids e pet)
  const patch = (x0, x1, z0, z1, sx, sz) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.max(1, Math.round((x1 - x0) / sx)), Math.max(1, Math.round((z1 - z0) / sz)));
    g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, slope(p.getZ(i)) - 0.03);
    g.computeVertexNormals(); worldUV(g);
    const m = new THREE.Mesh(g, groundM); m.receiveShadow = true; scene.add(m);
  };
  const [lx0, lx1, lz0, lz1] = LOT, E = 120;
  patch(-E, E, -E, lz0, 2.5, 0.8); // fundos (onde o terreno desce)
  patch(-E, E, lz1, E, 2.5, 4); // frente, depois da rua
  // laterais: vão até a calçada da rua. À direita o gramado do modelo acaba em x = 15,3 (antes ficava
  // uma faixa sem chão até 20,6, onde aparecia o fundo escuro)
  const ZS = 24.85; // alinhamento do lote com a calçada
  patch(-E, lx0, lz0, ZS, 2.5, 0.8);
  patch(15.3, E, lz0, ZS, 2.5, 0.8);
  // faixa de grama entre a lateral esquerda do prédio e o gramado do modelo (x -5,02 a -5,5, z -9,6 a
  // 23,4): o modelo deixava ali um vão de 45 cm até o piso do subsolo, e de perto aparecia o fundo
  // escuro. Junto ao prédio segue o terreno; na frente sobe até o nível do piso de concreto
  {
    const g = new THREE.PlaneGeometry(0.48, 33, 1, 66);
    g.rotateX(-Math.PI / 2); g.translate(-5.26, 0, 6.9);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), inner = x > -5.26;
      p.setY(i, inner && z > 14.3 ? -0.005 : slope(z) - 0.02);
    }
    g.computeVertexNormals(); worldUV(g);
    const gm = groundM.clone(); gm.onBeforeCompile = groundM.onBeforeCompile; gm.customProgramCacheKey = groundM.customProgramCacheKey;
    Object.assign(gm, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }); // por baixo do gramado onde encosta
    const m = new THREE.Mesh(g, gm); m.receiveShadow = true; scene.add(m);
  }
  // rua na frente do prédio, inteira: o asfalto do modelo era só um triângulo (meia rua na diagonal,
  // com buracos dos lados). Calçada de concreto dos dois lados, asfalto e faixa central tracejada
  {
    const tex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const speck = (g, w, h, base, n, a) => { const r = rng(n); g.fillStyle = base; g.fillRect(0, 0, w, h); const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const k = (r() - 0.5) * a; d.data[i] += k; d.data[i + 1] += k; d.data[i + 2] += k; } g.putImageData(d, 0, 0); };
    const asphalt = tex(256, 256, (g, w, h) => speck(g, w, h, '#3a3a3d', 5, 34));
    const curbT = tex(256, 64, (g, w, h) => { speck(g, w, h, '#a39e95', 9, 22); g.strokeStyle = 'rgba(60,56,50,.45)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } });
    const strip = (x0, x1, z0, z1, y, mat, ku, kv) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * ku, p.getZ(i) * kv);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
    };
    const flat = (o) => { const m = M(0xffffff, { roughness: 0.95, ...o }); m.userData.flat = true; return m; };
    const ZR0 = 26.4, ZR1 = 33.3; // asfalto entre as duas calçadas
    strip(-E, E, ZS, ZR0, 0.0, flat({ map: curbT }), 1 / 2.4, 1 / 1.55);
    strip(-E, E, ZR1, lz1, 0.0, flat({ map: curbT }), 1 / 2.4, 1 / 1.5);
    strip(-E, E, ZR0, ZR1, -0.02, flat({ map: asphalt, roughness: 0.9 }), 1 / 5, 1 / 5);
    const paint = new THREE.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }); paint.userData.flat = true;
    const zc = (ZR0 + ZR1) / 2;
    for (let x = -E; x < E; x += 6) strip(x, x + 3, zc - 0.06, zc + 0.06, -0.015, paint, 1, 1);
  }
  const far = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), M(0x37502b, { roughness: 1 })); // horizonte: cor média do gramado, lisa (textura ao longe vira listras)
  far.material.userData.flat = true;
  far.geometry.rotateX(-Math.PI / 2); worldUV(far.geometry); far.position.y = -3.4; scene.add(far);
  const plaster = plasterTex();
  // paredes do prédio sem relevo de ruído: em muitos celulares o relevo é calculado em blocos de
  // 2×2 pixels e a parede, vista de lado ao girar, piscava em quadradinhos. A textura de reboco
  // (manchas de tom) continua; "flat" também evita que o ajuste automático use o reboco como relevo
  const dark = M(0x6a606b, { map: plaster }); // volumes em grafite-taupe, como nas imagens oficiais (vista dos fundos)
  const light = M(0xe3dde6, { map: plaster }); // painéis claros greige entre as janelas
  dark.userData.flat = true; light.userData.flat = true;
  // o modelo do SketchUp tem faces de materiais diferentes no mesmo plano (painel claro sobre parede
  // escura, esquadria, pedra e forro sobre a parede). Sem ordem definida, cada GPU escolhe uma por
  // pixel e, no celular, a parede piscava em retângulos ao girar. Aqui a ordem é fixa em todo aparelho:
  // detalhes por cima, depois a parede escura, o grafite e o painel claro (como já aparecia no computador)
  Object.assign(dark, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  Object.assign(light, { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 });
  const corn = M(0x222120, { roughness: 0.6, metalness: 0.2 }); // esquadrias pretas
  // esquadria preta no mesmo plano do painel claro (linhas dos andares): o painel fica por cima
  Object.assign(corn, { polygonOffset: true, polygonOffsetFactor: 1.8, polygonOffsetUnits: 6 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0x1b2026, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.14, envMapIntensity: 1.4, depthWrite: false });
  // interiores acesos (cortinas vistas pelas janelas): a cor vem quase toda da luz interna, então todas
  // as janelas ficam com o mesmo brilho, estejam no sol, na sombra do recuo ou do outro lado do prédio
  const roomGlow = M(0x3b352f, { emissive: 0xffdcb0, emissiveIntensity: 1.1, roughness: 0.9 });
  roomGlow.userData.flat = true;
  // no modelo, partes desse interior aceso ficam coladas na fachada (a 1 mm da parede): as duas disputavam
  // o mesmo pixel e a luz vazava como fios e pontinhos brancos. Com o deslocamento de profundidade a parede
  // sempre ganha; as cortinas, que ficam bem atrás das janelas, continuam aparecendo
  Object.assign(roomGlow, { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
  // luz de ambiente de verdade: mais clara perto do teto de cada andar (pé-direito de 3 m) e mais
  // quente e suave embaixo, em vez de um retângulo bege chapado. Igual em todas as janelas
  roomGlow.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRoomY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRoomY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRoomY;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n'
        + 'float roomH = fract(vRoomY / 3.0);\n'
        + 'totalEmissiveRadiance *= mix(vec3(0.78, 0.7, 0.6), vec3(1.12, 1.08, 1.02), smoothstep(0.15, 0.92, roomH));');
  };
  roomGlow.customProgramCacheKey = () => 'room-glow-grad';
  // portão da garagem e ferragens do muro da frente: grafite com leve brilho (no modelo era preto puro,
  // sem nenhuma forma visível)
  const graphite = M(0x34332f, { roughness: 0.48, metalness: 0.35, name: 'look-graphite' });
  // onde o grafite está no mesmo plano da parede escura (bordas das lajes), a parede fica por cima,
  // como já aparecia no computador; o portão e as ferragens não estão nesse plano e seguem visíveis
  Object.assign(graphite, { polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 3 });
  const blockGlow = M(0xe9ece6, { emissive: 0xffe6c2, emissiveIntensity: 0.55, roughness: 0.3 });
  // acabamentos do entardecer das imagens oficiais, aplicados pelo nome do material do SketchUp
  const LOOK = {
    Color_M02: dark, __Color_M01_1: light, Color_M01: light, Color_M08: corn, __Color_009_5: corn,
    Color_E05: roomGlow, bloco_de_vidro_2: blockGlow,
  };
  Object.assign(dark, { name: 'look-dark' }); Object.assign(light, { name: 'look-light' }); Object.assign(corn, { name: 'look-corn' });
  Object.assign(roomGlow, { name: 'look-room' }); Object.assign(blockGlow, { name: 'look-block' }); glassM.name = 'look-glass';
  // corrimão, travessa de baixo e montantes reais em cada painel de guarda-corpo: o ferro ganha
  // volume e continua legível quando o prédio gira e o painel fica de lado
  function railBars(root) {
    const bars = [], v = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.material.name !== 'guarda-corpo') return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index;
      // cada painel é um retângulo isolado: agrupa os triângulos por vértices em comum
      const parent = new Int32Array(pos.count).map((_, i) => i);
      const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
      const key = (i) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      const same = new Map(); for (let i = 0; i < pos.count; i++) { const k = key(i); if (same.has(k)) parent[find(i)] = find(same.get(k)); else same.set(k, i); }
      const n = idx ? idx.count : pos.count;
      for (let t = 0; t < n; t += 3) { const a = idx ? idx.getX(t) : t; for (let j = 1; j < 3; j++) parent[find(idx ? idx.getX(t + j) : t + j)] = find(a); }
      const boxes = new Map();
      for (let i = 0; i < pos.count; i++) { const r = find(i); if (!boxes.has(r)) boxes.set(r, new THREE.Box3()); boxes.get(r).expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)); }
      for (const b of boxes.values()) bars.push(b);
      o.visible = false; // o painel exportado vira o ferro desenhado abaixo
    });
    const ironM = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.42, metalness: 0.6 });
    const geo = new THREE.BoxGeometry(1, 1, 1), list = [];
    for (const b of bars) {
      const s = b.getSize(v.set(0, 0, 0)).clone(), c = b.getCenter(new THREE.Vector3()), alongX = s.x >= s.z, w = alongX ? s.x : s.z;
      const put = (dw, h, dy, off = 0) => list.push([alongX ? c.x + off : c.x, c.y + dy, alongX ? c.z : c.z + off, alongX ? dw : 0.045, h, alongX ? 0.045 : dw]);
      put(w + 0.04, 0.05, s.y / 2 - 0.025); // corrimão
      put(w, 0.03, -s.y / 2 + 0.06); // travessa de baixo
      for (const k of [-1, 1]) put(0.04, s.y, 0, k * (w / 2 - 0.02)); // montantes nas pontas
    }
    const im = new THREE.InstancedMesh(geo, ironM, list.length), o = new THREE.Object3D();
    list.forEach(([x, y, z, sx, sy, sz], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
    // a grade em si: um plano por painel com o ferro trabalhado, módulos de ~0,55 m repetidos na largura
    const P = [], U = [], I = [];
    for (const b of bars) {
      const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), alongX = s.x >= s.z, w = alongX ? s.x : s.z;
      const y0 = b.min.y + 0.03, y1 = b.max.y - 0.025, u = Math.max(1, Math.round(w / 0.55)), n = P.length / 3;
      const at = (t) => (alongX ? [c.x + t, c.z] : [c.x, c.z + t]);
      for (const [t, y] of [[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]]) { const [x, z] = at(t); P.push(x, y, z); }
      U.push(0, 0, u, 0, u, 1, 0, 1); I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    if (!P.length) return;
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); gg.setIndex(I);
    gg.computeVertexNormals();
    const map = gradeTex(); map.wrapS = THREE.RepeatWrapping; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const gradeM = new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide, transparent: true, depthWrite: false, alphaTest: 0.02, name: 'look-grade' });
    // translúcido (não recorte): de longe o mipmap mistura o ferro fino num rendado escuro, como nas fotos,
    // em vez de sumir no recorte; desenhado depois do vidro da varanda
    const grade = new THREE.Mesh(gg, gradeM); grade.renderOrder = 2;
    grade.castShadow = true; grade.receiveShadow = true;
    grade.customDepthMaterial = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
    scene.add(grade);
  }

  // subsolo (salão, kids e pet) aceso nos fundos, como na imagem oficial ao entardecer: luz quente
  // no pátio e nas janelas, que aparecem por cima do muro de contenção
  function subsoloLights() {
    for (const x of [-3.2, 0, 3.2]) { const l = new THREE.PointLight(0xffc48a, 9, 7.5, 1.6); l.position.set(x, -0.9, -16.1); scene.add(l); }
    // (os dois brilhos retangulares na parede dos fundos saíram: pareciam dois painéis de luz que não existem no projeto)
  }

  // esquadrias de 2 folhas: no modelo exportado só veio o caixilho de cima (as folhas param ~0,58 m acima
  // do peitoril e a parte de baixo ficava só com a cortina). Completa a parte fixa de baixo de cada folha:
  // montantes, travessa no peitoril e travessa no encontro com a folha de cima
  function windowBottoms(root) {
    const list = [], glass = [], M4 = new THREE.Matrix4(), bb = new THREE.Box3(), s = new THREE.Vector3(), c = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      // ID14547: folhas da frente (faltam 0,58 m embaixo). ID66729: janela da lateral perto da frente — o modelo
      // só trouxe o perfil fino das folhas (sem o caixilho preto) e falta 0,47 m embaixo até o peitoril
      const kind = { ID14547: { h: 0.58, full: false }, ID66729: { h: 0.47, full: true } }[o.name];
      if (!o.isInstancedMesh || !kind) return;
      o.geometry.computeBoundingBox();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M4); bb.copy(o.geometry.boundingBox).applyMatrix4(M4.premultiply(o.matrixWorld));
        bb.getSize(s); bb.getCenter(c);
        const alongX = s.x >= s.z, w = alongX ? s.x : s.z, d = Math.max(kind.full ? 0.07 : 0.035, alongX ? s.z : s.x), h = kind.h, y0 = bb.min.y - h, t = kind.full ? 0.075 : 0.05; // perfil fino do modelo: caixilho mais largo, como as vizinhas
        const put = (off, y, bw, bh) => list.push([alongX ? c.x + off : c.x, y, alongX ? c.z : c.z + off, alongX ? bw : d, bh, alongX ? d : bw]);
        const top = kind.full ? bb.max.y : bb.min.y; // caixilho inteiro: montantes até o alto e travessa de cima
        for (const k of [-1, 1]) put(k * (w / 2 - t / 2), (y0 + top) / 2, t, top - y0); // montantes
        put(0, y0 + t / 2, w, t); // travessa de baixo
        put(0, bb.min.y - t / 2, w, t); // travessa do meio
        if (kind.full) { put(0, bb.max.y - t / 2, w, t); glass.push([c.x, y0 + h / 2, c.z, alongX ? w : 0.004, h, alongX ? 0.004 : w]); }
      }
    });
    if (!list.length) return;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), LOOK.Color_M08, list.length), o = new THREE.Object3D();
    list.forEach(([x, y, z, sx, sy, sz], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
    if (glass.length) { // vidro da parte fixa de baixo
      const gi = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), glassM, glass.length);
      glass.forEach(([x, y, z, sx, sy, sz], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); gi.setMatrixAt(i, o.matrix); });
      scene.add(gi);
    }
  }

  // muro da placa na frente (entre o portão da garagem e o portão de ferro): no modelo era um bloco preto.
  // Como nas imagens oficiais: muro claro com a placa "Edifício Santa Ana" e as bandeiras
  function frontSign() {
    const x0 = -2.27, x1 = 0.74, z = 23.675, y1 = 2.09;
    const wallFace = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1), light);
    wallFace.position.set((x0 + x1) / 2, y1 / 2, z); wallFace.receiveShadow = true; scene.add(wallFace);
    const signM = new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.85, name: 'look-sign' });
    signM.map.colorSpace = THREE.SRGBColorSpace;
    const sw = 2.5, sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 310 / 1024), signM);
    sign.position.set((x0 + x1) / 2, 1.05, z + 0.012); sign.receiveShadow = true; scene.add(sign);
  }

  // faixas de LED das imagens oficiais: sob as lajes da coluna de varandas da frente, dobrando a
  // quina esquerda até a coluna de tijolo de vidro, com a luz lavando a parede lateral
  function ledStrips() {
    const wash = new THREE.MeshBasicMaterial({ map: washTex(), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    for (const y of [2.94, 5.94, 8.94, 11.9]) {
      box(4.46, 0.045, 0.05, led, -2.87, y, 14.42, false); // frente (varandas)
      box(0.05, 0.045, 4.44, led, -5.1, y, 12.2, false); // lateral até o tijolo de vidro
      const wl = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.15), wash); wl.rotation.y = -Math.PI / 2; wl.position.set(-5.11, y - 0.6, 12.2); scene.add(wl);
    }
  }

  // luz gravada no Blender (oclusão de ambiente calculada no Cycles): sombra suave sob sacadas e beirais,
  // nos cantos e junto ao chão, nas peças grandes do prédio (paredes, lajes, pisos e gramado do lote),
  // que têm uma segunda UV só para ela. Baixa junto com o modelo; se falhar, o prédio aparece sem ela
  const aoReady = new THREE.TextureLoader().loadAsync('assets/predio-ao.webp').then((t) => {
    t.flipY = false; t.channel = 1; t.colorSpace = THREE.SRGBColorSpace;
    // sem mipmaps: nas versões reduzidas as ilhas vizinhas da textura se misturam e, com a parede
    // vista de lado (celulares sem filtro anisotrópico), a luz virava blocos de 1 a 2 m. A luz gravada
    // é suave, então a textura cheia não serrilha
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
  }).catch((e) => { console.warn('luz gravada indisponível', e); return null; });
  const bakedLight = (g, ao) => {
    if (!ao) return;
    const users = new Map();
    g.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) { if (!users.has(o.material)) users.set(o.material, []); users.get(o.material).push(o); } });
    for (const [m, list] of users) {
      const lm = list.filter((o) => o.geometry.attributes.uv1);
      if (!lm.length) continue;
      // material dividido com peças sem a UV de luz: só as que têm recebem uma cópia com ela
      let mm = m;
      if (lm.length < list.length) { mm = m.clone(); mm.onBeforeCompile = m.onBeforeCompile; mm.customProgramCacheKey = m.customProgramCacheKey; }
      mm.aoMap = ao; mm.aoMapIntensity = 1; mm.needsUpdate = true;
      // paredes laterais da base (lado de fora, junto ao chão): sem luz gravada, lisas e iguais dos
      // dois lados. Ali a textura, vista de lado ao girar, mostrava blocos em alguns celulares
      const prev = mm.onBeforeCompile, prevKey = mm.customProgramCacheKey;
      mm.onBeforeCompile = (sh, r) => {
        prev?.call(mm, sh, r);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAoW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvAoW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAoW;')
          .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('aoMapIntensity + 1.0;',
            'aoMapIntensity + 1.0;\n\tambientOcclusion = mix(ambientOcclusion, 1.0, step(4.85, abs(vAoW.x)) * (1.0 - smoothstep(2.7, 2.95, vAoW.y)));'));
      };
      mm.customProgramCacheKey = () => (prevKey ? prevKey.call(mm) : '') + '|ao-base';
      for (const o of lm) o.material = mm;
    }
  };
  const predioReady = loadPredio('assets/predio.glb', {
    onMaterial(m) {
      if (LOOK[m.name]) return LOOK[m.name];
      if (m.name === 'Color_5') return graphite;
      if (/vidro|glass/i.test(m.name) && m.name !== 'bloco_de_vidro_2') return glassM;
      if (m.name === 'guarda-corpo') { // painel com a imagem do ferro trabalhado: recorte suave (alpha-to-coverage + MSAA), sem cintilar ao girar
        m.side = THREE.DoubleSide; m.metalness = 0.55; m.roughness = 0.4;
        m.alphaTest = 0.5; m.alphaToCoverage = true; m.transparent = false;
        if (m.map) { m.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); m.map.minFilter = THREE.LinearMipmapLinearFilter; m.map.needsUpdate = true; }
        m.userData.noShadow = false; return m;
      }
      return m;
    },
  }).then((g) => aoReady.then((ao) => { bakedLight(g, ao); return g; })).then((g) => {
    // o asfalto do modelo (meio triângulo) sai: a rua inteira é desenhada acima
    g.traverse((o) => { if (o.isMesh && [].concat(o.material).some((m) => m.name === 'Blacktop_Old_01')) o.visible = false; });
    scene.add(g);
    enhanceMaterials(g, { normalScale: 0.6, anisotropy: renderer.capabilities.getMaxAnisotropy() });
    railBars(g);
    windowBottoms(g);
    frontSign();
    ledStrips();
    subsoloLights();
    renderer.shadowMap.needsUpdate = true; dirty = true;
    return g;
  });

  // vegetação
  const rt = rng(3);
  // árvores fora do lote do projeto (o lote, o muro e a palmeira da frente vêm do modelo). A primeira ficava
  // na frente da lateral (-19,5; 9) e jogava uma sombra preta na parede: foi para trás e mais longe, onde a sombra cai fora do prédio e não fica na frente da vista inicial
  const trees = [[-36, -12, 1.15], [-21, -3, 1.2], [-19, -14, 1.3], [24, 10, 1.05], [25.5, -2, 1.2], [24, -13, 1.05], [-15, -27, 1.3], [17, -27, 1.2], [-9, -38, 1.4], [9, -40, 1.3], [-30, 14, 1], [32, 16, 1.1], [-30, -24, 1.5], [31, -26, 1.4]];
  const BLOBS = 170;
  const leafTex = leafCardTex();
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82, envMapIntensity: 0.35, userData: { flat: true } });
  const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 1.7), leafMat, trees.length * BLOBS);
  leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.5 }); // sombra recortada pelas folhas
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.24, 1, 8), M(0x2c211a), trees.length);
  const o = new THREE.Object3D(); const col = new THREE.Color(); let n = 0;
  trees.forEach(([x, z, s], i) => {
    const gy = slope(z); o.position.set(x, gy + 2.6 * s, z); o.scale.set(s, 5.2 * s, s); o.rotation.set(0, 0, 0); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
    for (let b = 0; b < BLOBS; b++) { // copa: muitos tufos pequenos sobre um elipsoide
      const a = rt() * Math.PI * 2, v = rt() * 2 - 1, sh = 0.55 + rt() * 0.45;
      const hr = Math.sqrt(1 - v * v) * 2.7 * s * sh;
      const k = (0.55 + rt() * 0.55) * s;
      o.position.set(x + Math.cos(a) * hr, gy + 6.6 * s + v * 2.3 * s * sh + (v < 0 ? 0.5 : 0), z + Math.sin(a) * hr);
      o.scale.set(k * 1.15, k * 0.8, k * 1.15); o.rotation.set(rt() * 3, rt() * 3, rt() * 3); o.updateMatrix();
      leaves.setMatrixAt(n, o.matrix);
      leaves.setColorAt(n++, col.setHSL(0.24 + rt() * 0.05, 0.3 + rt() * 0.12, 0.2 + rt() * 0.1 + (v > 0.3 ? 0.07 : 0))); // copa: mais clara no topo, onde o céu ilumina
    }
  });
  for (let i = 0; i < 0; i++) { // canteiro: agora vem do modelo do projeto
    const x = -3.85 + (i / 59) * 5.1, k = 0.24 + rt() * 0.16;
    o.position.set(x, 0.55 + rt() * 0.1, 12.66 + rt() * 0.14); o.scale.set(k, k, k); o.rotation.set(rt() * 3, rt() * 3, 0); o.updateMatrix();
    leaves.setMatrixAt(n, o.matrix);
    leaves.setColorAt(n++, col.setHSL(0.22 + rt() * 0.06, 0.25, 0.2 + rt() * 0.1));
  }
  leaves.castShadow = trunks.castShadow = true; leaves.receiveShadow = true;
  scene.add(leaves, trunks);
  // ao aproximar um andar, as árvores ficam translúcidas para não esconder o prédio
  const foliage = [leaves.material, trunks.material];
  foliage.forEach((m) => { m.transparent = true; });
  let fade = 0;

  // áreas clicáveis: uma por unidade (andar + final) e o térreo inteiro (áreas sociais)
  const hitBox = (k, floor, x0, x1, y0, y1, z0, z1) => {
    const g = new THREE.BoxGeometry(x1 - x0 + 0.08, y1 - y0 - 0.1, z1 - z0 + 0.08);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.userData = { k, floor, a: 0, target: 0 };
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: new THREE.Color(0xffdca6).multiplyScalar(2), transparent: true, opacity: 0 }));
    m.add(e); m.visible = false; scene.add(m);
    return m;
  };
  // subsolo (áreas sociais, na parte dos fundos) e térreo (garagem, bicicletário e hall)
  const hits = [hitBox('S', 'S', -5.05, 5.05, -3, 0, -15.4, 0.3), hitBox('T', 'T', -5.05, 5.05, 0, 3, -15.4, 14.4)];
  for (const f of [1, 2, 3]) for (const sl of SLOTS) for (const [x0, x1, z0, z1] of [sl.box, ...(sl.boxes || [])]) hits.push(hitBox(`${f}${sl.fin}`, String(f), x0, x1, SLAB[f], SLAB[f] + 3, z0, z1));

  // relevo e variação de rugosidade nos acabamentos, antes de unir as peças por material
  enhanceMaterials(scene, { normalScale: 0.6, anisotropy: renderer.capabilities.getMaxAnisotropy() });
  // junta as peças estáticas por material: centenas de chamadas de desenho viram poucas dezenas
  mergeStatic(scene);

  /* ---------- pós-processamento ---------- */
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  // só a cena precisa de MSAA. O segundo buffer recebe apenas passes de tela cheia (GTAO, saída),
  // onde as amostras extras seriam idênticas: sem elas, ~40% menos memória de GPU nos buffers e uma
  // resolução de MSAA a menos por quadro. A cena sempre é desenhada no buffer com MSAA (sceneFirst).
  composer.renderTarget2.samples = 0;
  const sceneFirst = (c) => { if (c.readBuffer !== c.renderTarget1) c.swapBuffers(); return c; };
  composer.addPass(new RenderPass(scene, camera));
  // oclusão de ambiente (sombras de contato sob beirais, sacadas e junto ao chão). No celular também
  // (menos amostras): sem ela o prédio parecia chapado. Se o aparelho não sustenta, o governador de
  // qualidade desliga primeiro o brilho e depois a oclusão, antes de baixar a resolução
  let gtaoPass = null; // referência para o governador de qualidade
  {
    const gtao = gtaoPass = new GTAOPass(scene, camera, 1, 1);
    // oclusão em meia resolução: a sombra de contato é suave (baixa frequência), então o resultado é
    // o mesmo à vista, mas o passe de normais (que redesenha a cena inteira) e o cálculo de AO
    // custam ~1/4. A mistura final continua na resolução cheia.
    const gtaoSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.2, thickness: 3, scale: 1.15, samples: coarse ? 8 : 12, distanceFallOff: 1 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: coarse ? 8 : 12 });
    gtao.blendIntensity = 0.9;
    composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.4, 1.0);
  composer.addPass(bloom);
  // conversão de cor + vinheta e grão de filme num único passe (antes eram dois passes de tela cheia):
  // o grão é aplicado depois da conversão para sRGB, exatamente como antes, sobre a imagem final
  const film = withFilm(new OutputPass(), { grain: coarse ? 0.02 : 0.03 });
  composer.addPass(film);

  /* ---------- câmera e interação ---------- */
  // a câmera orbita um alvo (tx, ty, tz): o centro do prédio na vista normal, a unidade no voo
  // enquadramento de repouso do prédio. Com a volta renderizada por cima (setLook), a câmera usa
  // exatamente a pose das imagens: mais do alto, mais longe e mirando o centro do lote
  const HOME = { pol: 1.5, tz: 0, ty: HOME_Y, k: 46, fov: 29, look: null };
  const cur = { az: -0.72, pol: 1.5, rad: 60, tx: 0, ty: HOME_Y, tz: 0, shift: 0 };
  const goal = { ...cur };
  const KEYS = Object.keys(cur);
  let covered = false;
  // imagens renderizadas com distância própria por ângulo (o prédio inteiro cabe em todos): a maquete
  // usa a mesma tabela, interpolada, para continuar exatamente na pose das imagens
  const TAU = Math.PI * 2;
  const lookRad = (az) => {
    const L = HOME.look; if (!L.rads) return L.rad;
    const n = L.rads.length; let f = (((az - L.az0) / TAU) * n) % n; if (f < 0) f += n;
    const i = Math.floor(f) % n, t = f - Math.floor(f);
    return L.rads[i] + (L.rads[(i + 1) % n] - L.rads[i]) * t;
  };
  let baseRad = 50, W = 1, H = 1, hovered = null, selected = null, panelOpen = false;
  // giro automático: volta pouco depois de soltar o prédio, acelerando suavemente (sem tranco)
  const SPIN_WAIT = 1200; let spinAmt = 0;
  const spinStep = (on, dt) => { spinAmt = on ? Math.min(1, spinAmt + dt / 1.6) : 0; return spinAmt * spinAmt * (3 - 2 * spinAmt); };
  let lastTouch = 0, visible = true, raf = 0, prev = performance.now(), dirty = true, lastDraw = 0;
  // shaders compilados em paralelo antes do primeiro quadro: a abertura (letras SOBANSKI) não engasga
  // enquanto a GPU prepara o prédio, e o primeiro quadro já sai completo, sem "pop"
  let ready = false, holdIntro = false, firstFrame;
  const whenReady = new Promise((r) => { firstFrame = r; });
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  // compila TODOS os materiais (não só os que estão no enquadramento): sem isso, cada objeto que
  // entrava na tela pela primeira vez durante a descida da câmera travava a animação
  // compila já na variante "desenho em textura" (sem tom de cor no material), que é a usada de fato
  // pelo pós-processamento; com o alvo nulo a variante era outra e a compilação se repetia depois
  const asTarget = (rt, fn) => { const t = renderer.getRenderTarget(); renderer.setRenderTarget(rt); const r = fn(); renderer.setRenderTarget(t); return r; };
  // só compila depois que o modelo do prédio chegou (a abertura segura a tela até lá)
  predioReady.catch((e) => console.error('modelo do prédio', e)).then(() => asTarget(composer.renderTarget1, () => (parallel ? renderer.compileAsync(scene, camera).catch(() => {}) : Promise.resolve(renderer.compile(scene, camera))))).then(() => {
    // envia já todas as texturas para a GPU (ainda atrás da abertura): o que só entra no quadro no
    // meio da descida da câmera não causa mais um envio de textura justamente durante o movimento
    const seen = new Set();
    scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t?.isTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } } });
    ready = true; dirty = true;
  });

  /* ---------- estúdio claro: a planta 3D isolada (cutaway, sem teto) da unidade ----------
     Fica numa segunda cena, desenhada pelo MESMO renderer e pela mesma câmera: nada de novo
     contexto WebGL nem tela preta. A troca prédio -> estúdio é um dissolve feito na GPU. */
  const studio = new THREE.Scene();
  studio.add(new THREE.HemisphereLight(0xfffaf2, 0xd8c8b0, 0.62));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.2); // luz principal suave, de cima e da esquerda (~5200 K)
  key.castShadow = true; key.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
  key.shadow.radius = 5; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
  const rimL = new THREE.DirectionalLight(0xe9eefc, 0.55); // contraluz frio, separa as paredes do fundo
  studio.add(key, key.target, rimL, rimL.target);
  // chão do estúdio que só recebe sombra (o fundo creme continua limpo) + sombra de contato difusa
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.2 }));
  catcher.rotation.x = -Math.PI / 2; catcher.receiveShadow = true; studio.add(catcher);
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(0.55, 'rgba(0,0,0,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  let studioEnvDone = false;
  const studioEnv = () => { // reflexos de estúdio (softbox) para os materiais PBR da planta
    if (studioEnvDone) return; studioEnvDone = true;
    const pm = new THREE.PMREMGenerator(renderer);
    studio.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    studio.environmentIntensity = 0.38; pm.dispose();
  };

  const SCALE = 0.62; // planta em escala de maquete dentro do volume da unidade
  const apts = new Map();
  const setOpacity = (a, o) => { a.op = o; a.group.visible = o > 0.003; for (const m of a.mats) m.opacity = o; };
  function apt(planId) { // monta (uma vez) a maquete da planta; depois só reposiciona
    if (apts.has(planId)) return apts.get(planId);
    const b = buildPlanGroup(PLANS[planId]);
    const g = b.group;
    mergeStatic(g); // centenas de peças viram poucas malhas
    const mats = [...new Set(b.mats)];
    mats.forEach((m) => { m.transparent = true; });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.scale.set(b.size[0] * 1.22, b.size[1] * 1.22, 1); blob.position.y = -0.335; blob.renderOrder = -1;
    g.add(blob); mats.push(blob.material);
    g.scale.setScalar(SCALE);
    studio.add(g);
    const a = { id: planId, group: g, mats, size: b.size, op: 0, anim: null };
    setOpacity(a, 0);
    apts.set(planId, a);
    return a;
  }
  const unitCenter = (id) => { const [x0, x1, z0, z1] = slotOf(id).box; return new THREE.Vector3((x0 + x1) / 2, SLAB[id[0]], (z0 + z1) / 2); };
  let studioShadow = false;
  const place = (a, id) => placeAt(a, unitCenter(id), slotOf(id).az);
  function placeAt(a, c, az) { // c = ponto do piso da unidade; luzes e chão do estúdio acompanham
    a.group.position.set(c.x, c.y + 0.34 * SCALE, c.z);
    a.group.rotation.y = az;
    const span = Math.hypot(...a.size) * SCALE * 0.75;
    key.position.set(c.x - 7, c.y + 12, c.z + 6); key.target.position.copy(c);
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 40 });
    key.shadow.camera.updateProjectionMatrix();
    rimL.position.set(c.x + 9, c.y + 6, c.z - 9); rimL.target.position.copy(c);
    catcher.position.set(c.x, c.y + 0.001, c.z);
    studioShadow = true;
  }
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));
  let studioCompiled = null;
  function precompileStudio() { // programas do estúdio prontos antes do clique: a transição começa na hora
    if (studioCompiled) return studioCompiled;
    studioEnv();
    const vis = [...apts.values()].map((a) => [a, a.group.visible]);
    vis.forEach(([a]) => { a.group.visible = true; });
    // compilação em paralelo (a página não espera) e na variante usada no estúdio (desenho em textura)
    studioCompiled = asTarget(composerB.renderTarget1, () => (parallel ? renderer.compileAsync(studio, camera).catch(() => {}) : Promise.resolve(renderer.compile(studio, camera))));
    vis.forEach(([a, v]) => { a.group.visible = v; });
    return studioCompiled;
  }
  // aquecimento: desenha uma vez, fora da tela, tudo o que a transição usa (estúdio, sombras do
  // estúdio, composição e dissolve). Sem isso esses programas compilavam no primeiro quadro do
  // dissolve e a animação engasgava justamente no meio da transição.
  let warmed = false, onWarm = null;
  function warmUp(force) {
    if (mode !== 'orbit' || warmed) return;
    // nunca durante a rolagem nem com o topo fora da tela: espera um momento calmo (o clique força)
    if (force !== true && (performance.now() - lastScroll < 1200 || heroRatio < 0.5 || document.hidden)) { setTimeout(() => idle(warmUp), 1500); return; }
    warmed = true;
    const vis = [...apts.values()].map((a) => [a, a.group.visible, a.op]);
    vis.forEach(([a]) => { a.group.visible = true; for (const m of a.mats) m.opacity = 0.001; });
    const any = vis[0]?.[0]; if (any) place(any, `1${slotOf('101').fin}`);
    renderer.shadowMap.needsUpdate = true;
    composerB.setSize(64, 64); // compila tudo num alvo minúsculo: a memória cheia só é usada ao abrir uma unidade
    sceneFirst(composerB).render();
    composer.renderToScreen = false; sceneFirst(composer).render(); composer.renderToScreen = true; // variantes "fora da tela" do prédio
    const rt = new THREE.WebGLRenderTarget(4, 4), u = mixQuad.material.uniforms;
    u.tA.value = composer.readBuffer.texture; u.tB.value = composerB.readBuffer.texture;
    renderer.setRenderTarget(rt); mixQuad.render(renderer); renderer.setRenderTarget(null);
    rt.dispose(); u.tB.value = null;
    composerB.setSize(W, H); // volta ao tamanho da tela sem alocar: a memória só é usada ao abrir uma unidade
    vis.forEach(([a, v, op]) => { setOpacity(a, op); a.group.visible = v; });
    dirty = true;
    onWarm?.(); onWarm = null;
  }

  // composição: prédio (composer A) e estúdio (composer B) misturados num shader de dissolve
  const targetB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: coarse ? 2 : 4 });
  const composerB = new EffectComposer(renderer, targetB);
  composerB.renderTarget2.samples = 0;
  composerB.addPass(new RenderPass(studio, camera, null, new THREE.Color(0, 0, 0), 0)); // fundo transparente: só a maquete
  composerB.addPass(new OutputPass());
  composerB.renderToScreen = false;
  // RawShaderMaterial: um único programa serve para a tela e para o aquecimento fora dela
  const mixQuad = new FullScreenQuad(new THREE.RawShaderMaterial({
    uniforms: { tA: { value: null }, tB: { value: null }, k: { value: 0 }, useA: { value: 1 }, back: { value: 0 }, uTime: { value: 0 }, cream: { value: new THREE.Vector3(241 / 255, 236 / 255, 229 / 255) } },
    vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; uniform sampler2D tA, tB; uniform float k, useA, back, uTime; uniform vec3 cream; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
      void main(){
        vec4 b = texture2D(tB, vUv);                                   // maquete (cor pré-multiplicada + alfa)
        vec2 d = vUv - 0.5;
        vec3 bg = cream * (1.0 - 0.06 * smoothstep(0.2, 0.9, dot(d, d) * 2.2)); // fundo creme com vinheta suave
        vec3 st = b.rgb + bg * (1.0 - b.a) + (h(vUv * 1024.0) - 0.5) * 0.01;
        vec3 a = useA > 0.5 ? texture2D(tA, vUv).rgb : st;
        // ida: a maquete aparece antes e o prédio se dissolve em creme logo depois;
        // volta: a maquete some primeiro, para não ficar flutuando diante da fachada
        float wa = mix(smoothstep(0.0, 0.55, k), smoothstep(0.5, 1.0, k), back);
        float w = mix(smoothstep(0.2, 1.0, k), wa, b.a);
        gl_FragColor = vec4(mix(a, st, w), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  }));

  const paint = () => { dirty = true; hits.forEach((m) => {
    const u = m.userData;
    u.target = u.floor === selected ? 0.2 : (hovered && (u.k === hovered || u.floor === hovered)) ? 0.16 : 0;
  }); };
  // destaque com fade suave (sobe e desce em ~150 ms)
  const stepHits = (dt) => {
    let busy = false;
    for (const m of hits) {
      const u = m.userData, t = u.target || 0;
      if (Math.abs(u.a - t) < 0.002) { if (u.a !== t) { u.a = t; busy = true; } } else { u.a += (t - u.a) * (1 - Math.exp(-dt * 14)); busy = true; }
      m.material.opacity = u.a; m.children[0].material.opacity = u.a * 4;
      m.visible = u.a > 0.002; // caixa só é desenhada quando destacada (o clique funciona mesmo invisível)
    }
    return busy;
  };
  const frame = () => {
    // subsolo: aproxima mais e mira mais baixo, por cima do muro de contenção do pátio dos fundos
    goal.rad = baseRad * (selected ? 0.86 : 1);
    goal.tz = selected ? 0 : HOME.tz;
    // no celular o painel cobre a metade de baixo: o subsolo precisa subir para a parte visível
    goal.ty = selected === 'S' ? (W > 860 ? 3.2 : -3.8) : selected ? FLOOR_Y[selected] * 0.5 + HOME_Y * 0.5 : HOME.ty;
    if (selected === 'S') goal.pol = 1.34;
    goal.shift = panelOpen ? 1 : 0;
  };
  const resize = () => {
    W = container.clientWidth; H = container.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H); composer.setSize(W, H); composerB.setSize(W, H); dirty = true;
    camera.aspect = W / H;
    baseRad = HOME.look ? lookRad(goal.az) : HOME.k / Math.min(1, Math.max(0.5, (W / H) * 1.08)); // com imagens renderizadas, a distância delas
    // tela mais larga que as imagens (16:9): a imagem cobre pela largura, então a lente fecha junto
    const a = W / H, ia = HOME.look ? HOME.look.aspect : 0;
    camera.fov = ia && a > ia ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(HOME.fov / 2)) * ia / a)) : HOME.fov;
    camera.updateProjectionMatrix();
    if (mode === 'orbit') frame();
    else if (mode === 'studio' && unit) studioBase = studioRad(unit); // reenquadra sem girar nem pular
    // mudar o tamanho apaga o canvas: redesenha no mesmo quadro (no celular a barra de endereço
    // muda a altura ao rolar, e isso dava um piscar escuro na maquete)
    if (ready) draw(performance.now());
  };
  let mode = 'orbit', unit = null, flight = null, mixAnim = null, mix = 0, mixBack = 0, homeAz = 0;
  new ResizeObserver(resize).observe(container);
  resize();
  cur.rad = goal.rad * 1.25;
  let slowUntil = 0;

  /* ---------- voo de câmera (tween) ---------- */
  function fly(to, dur, { done, progress, radLate = false } = {}) {
    const from = {}; for (const p of KEYS) from[p] = cur[p];
    const t = { ...from, ...to };
    t.az = from.az + Math.atan2(Math.sin(t.az - from.az), Math.cos(t.az - from.az)); // menor caminho
    flight = { from, to: t, t0: performance.now(), dur: calm ? 1 : dur, done, progress, radLate };
  }
  function stepFlight(now) {
    const f = flight, t = clamp01((now - f.t0) / f.dur), e = ease3(t);
    // no voo de ida a aproximação se concentra no fim (primeiro orbita, depois mergulha), como no vídeo
    const er = f.radLate ? ease3(clamp01((t - 0.22) / 0.78)) : e;
    for (const p of KEYS) cur[p] = f.from[p] + (f.to[p] - f.from[p]) * (p === 'rad' ? er : e);
    f.progress?.(t);
    if (t >= 1 && flight === f) { flight = null; f.done?.(); }
  }
  const fadeMix = (to, dur) => { mixAnim = { from: mix, to, t0: performance.now(), dur: calm ? 1 : dur }; };
  const stepMix = (now) => {
    const m = mixAnim, t = clamp01((now - m.t0) / m.dur);
    mix = m.from + (m.to - m.from) * t * t * (3 - 2 * t);
    if (t >= 1) mixAnim = null;
  };
  const animOpacity = (a, to, dur, delay = 0) => { a.anim = { from: a.op, to, t0: performance.now() + delay, dur: calm ? 1 : dur }; if (to > 0) a.group.visible = true; };
  const stepApts = (now) => {
    let busy = false;
    for (const a of apts.values()) {
      if (!a.anim) continue; busy = true;
      const t = clamp01((now - a.anim.t0) / a.anim.dur);
      setOpacity(a, a.anim.from + (a.anim.to - a.anim.from) * t * t * (3 - 2 * t));
      if (t >= 1) a.anim = null;
    }
    return busy;
  };
  const fit = () => Math.min(1, Math.max(0.45, (W / H) * 1.08));
  const approachPose = (id) => { const sl = slotOf(id); return { az: sl.az, pol: 1.38, rad: 17 / fit(), tx: sl.at[0], ty: SLAB[id[0]] + 1.5, tz: sl.at[1], shift: 0 }; };
  // área livre da tela para a maquete (px): o que sobra entre o botão de voltar, as pílulas e o
  // cartão. O main.js mede os elementos reais e informa; aqui há um padrão até a primeira medida.
  let safe = null, zoom = 1, studioBase = 20, flat2d = false; // flat2d: unidade mostrada só pela planta 2D
  const ZMIN = 0.4, ZMAX = 1.5;
  const freeBox = () => {
    const s = safe || (W > 860 ? { t: 70, r: Math.min(460, W * 0.42), b: 80, l: 0 } : { t: 170, r: 0, b: H * 0.47, l: 0 });
    const fw = Math.max(140, W - s.l - s.r), fh = Math.max(140, H - s.t - s.b);
    return { fw, fh, cx: s.l + fw / 2, cy: s.t + fh / 2 };
  };
  // distância que faz a maquete caber inteira na área livre (largura: diagonal da planta, que é o
  // pior caso enquanto ela gira; altura: a planta vista de cima a ~52° mais a altura das paredes)
  const studioRad = (id) => {
    const a = apt(slotOf(id).plan), span = Math.hypot(...a.size) * SCALE, f = freeBox();
    const k = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    return Math.max(span * k / (f.fw * 0.92), (span * 0.66 + 0.9) * k / (f.fh * 0.9));
  };
  const studioPose = (id, c = unitCenter(id), az = slotOf(id).az + 0.62) => {
    studioBase = studioRad(id); zoom = 1;
    return { az, pol: 0.9, rad: studioBase, tx: c.x, ty: c.y + 0.2, tz: c.z, shift: 1 };
  };

  const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2();
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    return ray.intersectObjects(hits, false)[0]?.object.userData.k ?? null;
  };
  let drag = null, pinch = null, lastTap = 0;
  const pts = new Map(); // dedos na tela (pinça para zoom no estúdio)
  const touched = () => { lastTouch = performance.now(); };
  const setZoom = (z) => { zoom = THREE.MathUtils.clamp(z, ZMIN, ZMAX); touched(); };
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ponteiro já liberado */ }
    touched();
    if (pts.size === 2 && mode === 'studio') { pinch = { d: Math.max(20, dist()), z: zoom }; drag = null; return; }
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) { setZoom(pinch.z * pinch.d / Math.max(20, dist())); return; } // afastar os dedos aproxima
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (mode === 'fly') return;
      goal.az -= dx * 0.0065;
      if (mode === 'orbit' && e.pointerType === 'mouse' && !HOME.look) goal.pol = THREE.MathUtils.clamp(goal.pol - dy * 0.004, 1.05, 1.53);
      if (mode === 'studio') goal.pol = THREE.MathUtils.clamp(goal.pol - dy * 0.0045, 0.32, 1.25); // arrastar na vertical: ver mais de cima
      canvas.classList.add('dragging'); touched();
      if (drag.moved > 6 && hovered) { hovered = null; paint(); onHover(null, e); }
    } else if (e.pointerType === 'mouse' && mode === 'orbit') {
      const k = pick(e);
      if (k) touched(); // parado sobre uma unidade: o giro automático espera
      if (k !== hovered) { hovered = k; paint(); canvas.style.cursor = k ? 'pointer' : ''; if (k && k !== 'T') apt(slotOf(k).plan); } // já monta a planta no hover
      onHover(k, e, k ? anchorOf(k) : null);
    }
  });
  const end = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!drag) return;
    const click = drag.moved < 7; drag = null; canvas.classList.remove('dragging');
    if (click && e.type === 'pointerup' && mode === 'orbit') { const k = pick(e); if (k) { hovered = null; paint(); onHover(null, e); onSelect(k); } }
    if (click && e.type === 'pointerup' && mode === 'studio' && e.pointerType !== 'mouse') { // duplo toque: aproxima / volta
      const now = performance.now();
      if (now - lastTap < 320) { setZoom(zoom > 0.8 ? 0.55 : 1); lastTap = 0; } else lastTap = now;
    }
  };
  // rodinha do mouse e duplo clique: zoom na maquete (só no estúdio; no prédio a rodinha rola a página)
  canvas.addEventListener('wheel', (e) => { if (mode !== 'studio') return; e.preventDefault(); setZoom(zoom * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (mode === 'studio') setZoom(zoom > 0.8 ? 0.55 : 1); });
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', (e) => { if (!drag && hovered) { hovered = null; paint(); canvas.style.cursor = ''; onHover(null, e); } });
  canvas.addEventListener('keydown', (e) => {
    if (mode === 'fly') return;
    if (e.key === 'ArrowLeft') goal.az -= 0.35; else if (e.key === 'ArrowRight') goal.az += 0.35; else return;
    e.preventDefault(); touched();
  });
  // ponto da fachada onde o cartão do hover se ancora (coordenadas da tela)
  const av = new THREE.Vector3();
  function anchorOf(k) {
    if (k === 'T') av.set(0, 1.6, 14.4); else if (k === 'S') av.set(0, -1.4, -15.4); else { const sl = slotOf(k); av.set(sl.at[0], SLAB[k[0]] + 1.5, sl.at[1]); }
    av.project(camera);
    return { x: (av.x + 1) / 2 * W, y: (1 - av.y) / 2 * H };
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const rawDt = now - prev;
    const dt = Math.min(0.05, rawDt / 1000); prev = now;
    if (!ready || calibrating || (holdIntro && !dirty)) return; // atrás da abertura: um único quadro pronto, depois espera
    const hl = stepHits(dt);
    // voo, dissolve e estúdio. O estado avança a cada atualização de tela; o desenho segue a cadência
    // do tipo de movimento (ver frameDraw)
    if (mode !== 'orbit' || flight || mixAnim) {
      // unidade aberta só com a planta 2D (opaca, por cima): nada a desenhar até o próximo voo
      if (flat2d && mode === 'studio' && !flight && !mixAnim) return;
      if (flight) stepFlight(now);
      if (mixAnim) stepMix(now);
      const fading = stepApts(now);
      let quick = !!(flight || mixAnim || fading || drag || pinch), spinS = false, moving = quick;
      if (mode === 'studio' && !flight) {
        spinS = !flat2d && !calm && !drag && !pinch && now - lastTouch > SPIN_WAIT;
        if (spinS) goal.az += dt * 0.05 * spinStep(true, dt); else spinStep(false); // a maquete continua girando devagar sozinha
        goal.rad = studioBase * zoom;
        const ks = 1 - Math.exp(-dt * 6);
        if (Math.abs(goal.rad - cur.rad) > cur.rad * 0.004 || Math.abs(goal.pol - cur.pol) > 0.002 || Math.abs(goal.az - cur.az) > 0.02) quick = true;
        for (const p of ['az', 'pol', 'rad']) if (Math.abs(goal[p] - cur[p]) > 1e-4) moving = true;
        cur.az += (goal.az - cur.az) * ks; cur.pol += (goal.pol - cur.pol) * ks; cur.rad += (goal.rad - cur.rad) * ks;
      }
      if (fading) studioShadow = true;
      if (!moving && !spinS && !dirty && !hl && !studioShadow) return; // estúdio parado: nada a redesenhar
      frameDraw(now, quick);
      return;
    }
    // giro automático com o topo bem à vista e a página parada: depois de girar com o dedo/mouse,
    // a maquete volta a girar devagar sozinha; espera o pré-carregamento em segundo plano terminar
    const spinning = !calm && !drag && !selected && !preloading && now - lastTouch > SPIN_WAIT && heroRatio >= 0.5 && now - lastScroll > 220;
    // rolando a página: a maquete congela no último quadro (sem nenhum desenho WebGL) até a rolagem parar
    if (now - lastScroll < 220 && !dirty && !drag && !hl) { if (!spinning) goal.az = cur.az; return; }
    if (spinning) goal.az += dt * 0.07 * spinStep(true, dt); else spinStep(false);
    if (HOME.look?.rads && !flight) { const b = lookRad(goal.az); if (Math.abs(b - baseRad) > 1e-4) { baseRad = b; goal.rad = baseRad * (selected ? 0.86 : 1); } }
    // a volta renderizada cobre a tela: a câmera segue andando (a imagem acompanha a pose), sem desenhar
    if (covered) {
      const k = 1 - Math.exp(-dt * 5.5); for (const p of KEYS) cur[p] += (goal[p] - cur[p]) * k;
      // a câmera acompanha (o toque/hover nos andares mira por ela), só não desenha
      const s = Math.sin(cur.pol);
      camera.position.set(cur.tx + cur.rad * s * Math.sin(cur.az), Math.max(1.2, cur.ty + cur.rad * Math.cos(cur.pol)), cur.tz + cur.rad * s * Math.cos(cur.az));
      camera.lookAt(cur.tx, cur.ty, cur.tz); camera.updateMatrixWorld();
      return;
    }
    let moving = dirty || hl || Math.abs(fade - (selected ? 1 : 0)) > 0.002;
    for (const p of KEYS) if (Math.abs(goal[p] - cur[p]) > 1e-4) moving = true;
    if (!moving) {
      // câmera parada: um quadro final na resolução cheia da tela (custo de um quadro só)
      if (!stillHQ && !holdIntro && now - lastDraw > 180 && qNow < PR - 0.01) { stillHQ = true; useQ(PR); draw(now); }
      return;
    }
    stillHQ = false;
    const k = holdIntro ? 0 : 1 - Math.exp(-dt * (now < slowUntil ? 1.1 : 5.5));
    for (const p of KEYS) cur[p] += (goal[p] - cur[p]) * k;
    fade += ((selected ? 1 : 0) - fade) * k;
    // movimento rápido (descida da abertura, arrastar, enquadrar um andar) ou só o giro lento
    let quick = !!drag || Math.abs(fade - (selected ? 1 : 0)) > 0.01;
    for (const p of KEYS) if (Math.abs(goal[p] - cur[p]) > QUICK[p]) { quick = true; break; }
    frameDraw(now, quick);
  };
  // diferença entre onde a câmera está e para onde vai que conta como movimento rápido (no giro
  // automático a câmera fica ~0,013 rad atrás do alvo: isso é movimento lento)
  const QUICK = { az: 0.025, pol: 0.003, rad: 0.05, tx: 0.02, ty: 0.02, tz: 0.02, shift: 0.01 };

  /* ---------- resolução dinâmica e cadência uniforme ----------
     O canvas fica sempre na densidade da tela; o que muda é a resolução INTERNA em que a cena é
     desenhada (o último passe amplia com filtro, já com o grão de filme na resolução da tela).
     Cada aparelho recebe a maior resolução que sustenta sem perder quadros:
       - movimento rápido (descida da abertura, arrastar, voos até a unidade): 60 qps
       - movimento lento (giro automático): 30 qps, sempre a cada 2 atualizações de tela (sem tranco)
     Numa GPU fraca, 30 qps nítidos e regulares no lugar de 60 qps borrados.
     O custo da GPU é medido durante a abertura (atrás da tela preta, invisível) e conferido a cada
     quadro: se quadros começam a atrasar, a resolução desce um degrau na hora; se sobra folga por
     bastante tempo, sobe um degrau. No computador, brilho (bloom) e oclusão (GTAO) saem antes. */
  // ?q3d=1.5 na URL fixa a resolução interna (para comparar visual em testes)
  const FORCE = Math.min(PR, +new URLSearchParams(location.search).get('q3d') || 0);
  // celular: piso de 1,25x (antes descia a 0,75x e a maquete ficava borrada numa tela 2x/3x); se a GPU
  // não acompanha 60 qps nesse piso, o movimento vai a 30 qps regulares, nunca abaixo do piso
  const LV = FORCE ? [FORCE] : (coarse ? [2, 1.75, 1.5, 1.25] : [1.5, 1.3, 1.15, 1, 0.85, 0.75]).filter((q) => q <= PR + 1e-3);
  if (!FORCE && (!LV.length || LV[0] < PR - 1e-3)) LV.unshift(PR);
  const MIN60 = coarse ? 1.25 : 0.85; // abaixo disso a imagem amolece demais: melhor 30 qps nítidos
  const B60 = 12, B30 = 26; // ms de GPU por quadro: deixa folga para o navegador compor a página
  const SIG = `${screen.width}x${screen.height}@${devicePixelRatio}|${coarse}`;
  const saved = (() => { try { const o = JSON.parse(localStorage.getItem('sb3d') || 'null'); return o?.sig === SIG ? o : null; } catch { return null; } })();
  let kCost = saved?.k ?? (coarse ? 6 : 2); // ms de GPU por quadro com 1 px interno por px de CSS (∝ q²)
  let cFix = saved?.c ?? 0; // ms fixos por quadro (não dependem da resolução interna)
  let noProbe = false;
  // a medida fica guardada no aparelho: se a abertura não der tempo de medir, já começa certo
  const keep = () => { try { localStorage.setItem('sb3d', JSON.stringify({ sig: SIG, k: kCost, c: cFix })); } catch { /* sem armazenamento */ } };
  const CLS = { fast: { q: PR, int: 1000 / 60 }, slow: { q: PR, int: 1000 / 30 } };
  const pickQ = (budget) => LV.find((q) => kCost * q * q + cFix <= budget) ?? LV[LV.length - 1];
  function plan() {
    const q60 = pickQ(B60), q30 = pickQ(B30);
    CLS.slow.q = q30;
    if (q60 >= MIN60 || q60 === LV[0]) { CLS.fast.q = q60; CLS.fast.int = 1000 / 60; } else { CLS.fast.q = q30; CLS.fast.int = 1000 / 30; }
  }
  plan();
  let qNow = 0;
  const useQ = (q) => {
    if (q === qNow) return; qNow = q; composer.setPixelRatio(q); composerB.setPixelRatio(q);
    film.uniforms.uSharp.value = q < PR - 0.01 ? Math.min(0.8, (PR - q) / PR * 1.6) : 0; // nitidez só abaixo da tela
  };
  // ritmo: mede o intervalo real entre quadros desenhados em sequência
  let stillHQ = false;
  let cls = 'slow', lastQuick = -1e9, runCls = '', pWin = 0, pLate = 0, okRun = 0, probedAt = -1e9, slowedAt = -1e9;
  function slower(now) {
    if (FORCE) return;
    if (bloom.enabled) bloom.enabled = false; // computador: primeiro os efeitos, do menos perceptível
    else if (gtaoPass?.enabled) gtaoPass.enabled = false;
    else { if (probedAt > slowedAt) noProbe = true; kCost *= 1.3; plan(); keep(); } // subida que não se sustentou: não tenta de novo
    slowedAt = now;
  }
  function frameDraw(now, quick) {
    if (quick) lastQuick = now;
    const c = now - lastQuick < 350 ? 'fast' : 'slow'; // volta ao lento só depois de um respiro
    const I = CLS[c].int;
    if (now - lastDraw < I - 4) return; // cadência uniforme (60 qps ou 30 qps exatos)
    const d = now - lastDraw;
    if (runCls === c && d < I * 3 + 30) { // quadro seguido do anterior: dá para medir o ritmo
      pWin++;
      if (d > I + 8) { pLate++; okRun = 0; } else okRun++;
      if (pWin >= 8) { if (pLate >= 4 && now - slowedAt > 300) slower(now); pWin = 0; pLate = 0; }
      // folga mantida por ~3 s de movimento: tenta um degrau acima (uma vez por vez)
      if (okRun >= (c === 'fast' ? 180 : 100) && !noProbe && CLS[c].q < LV[0] && now - slowedAt > 4000) { okRun = 0; probedAt = now; kCost /= 1.3; plan(); }
    } else { pWin = 0; pLate = 0; }
    runCls = c; cls = c;
    useQ(CLS[c].q);
    draw(now);
  }
  // medição do custo da GPU, chamada pela página durante a pausa da abertura (tela preta por cima,
  // nada se mexe): desenha alguns quadros no enquadramento normal em duas resoluções e espera a GPU
  // terminar cada um (cerca de sincronização da GPU, sem travar a página), o que dá o tempo real de GPU.
  let calibrating = false, calSave = null;
  const glc = renderer.getContext();
  const gpuDone = (t0) => new Promise((res) => {
    const f = glc.fenceSync(glc.SYNC_GPU_COMMANDS_COMPLETE, 0); glc.flush();
    const poll = () => { if (glc.getSyncParameter(f, glc.SYNC_STATUS) === glc.SIGNALED) { glc.deleteSync(f); res(performance.now() - t0); } else setTimeout(poll, 1); };
    setTimeout(poll, 0);
  });
  function calibrate() {
    if (FORCE || !ready || calibrating || mode !== 'orbit' || !holdIntro || document.hidden) return Promise.resolve();
    calibrating = true;
    calSave = { ...cur }; const qa = LV[0], qb = LV[LV.length - 1];
    Object.assign(cur, goal);
    const runs = [[qa, []], [qb, []]];
    let r = 0, n = 0;
    const tEnd = performance.now() + 900; // GPU muito lenta: encerra com o que já mediu
    return new Promise((res) => {
      // volta a câmera para onde estava, a não ser que a abertura já a tenha pousado no meio da medição
      const finish = () => { Object.assign(cur, calSave || goal); calSave = null; calibrating = false; dirty = true; useQ(CLS.fast.q); draw(performance.now()); };
      const step = () => {
        // a abertura já saiu (aparelho muito lento): para na hora, sem mostrar os quadros de medição
        if (!holdIntro && !runs[0][1].length) { finish(); res(null); return; }
        const [q, ts] = runs[r]; // resolução desta rodada e tempos medidos
        useQ(q); cur.az = goal.az + n * 0.003;
        const t0 = performance.now(); draw(t0);
        gpuDone(t0).then((dt) => { if (n++ >= 2) ts.push(dt); next(ts); }); // os 2 primeiros incluem envio de texturas
      };
      const next = (ts) => {
        const late = (performance.now() > tEnd || !holdIntro) && runs[0][1].length;
        if (ts.length < 3 && !late) { requestAnimationFrame(step); return; }
        if (!late && ++r < runs.length && qb < qa) { n = 0; requestAnimationFrame(step); return; }
        const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
        const ta = med(runs[0][1]), tb = runs[1][1].length ? med(runs[1][1]) : ta;
        // custo = parte que cresce com os pixels (k·q²) + parte fixa (passe final na tela, sombras...)
        kCost = qb < qa && runs[1][1].length ? Math.max(0.2, (ta - tb) / (qa * qa - qb * qb)) : ta / (qa * qa);
        cFix = Math.max(0, Math.min(ta - kCost * qa * qa, tb - kCost * qb * qb));
        // computador que não acompanha com os efeitos: desliga brilho e oclusão e mede de novo
        if (!coarse && !late && (bloom.enabled || gtaoPass?.enabled) && pickQ(B60) < LV[0]) {
          bloom.enabled = false; if (gtaoPass) gtaoPass.enabled = false;
          runs.forEach((x) => { x[1].length = 0; }); r = 0; n = 0; requestAnimationFrame(step); return;
        }
        plan(); keep();
        finish(); // o quadro inicial da abertura, já na resolução certa
        res({ k: kCost, c: cFix, fast: CLS.fast, slow: CLS.slow });
      };
      requestAnimationFrame(step);
    });
  }
  function draw(now) {
    // ao destacar um andar as árvores somem de vez (translúcidas, viravam manchas marrons na frente do prédio)
    foliage.forEach((m) => { m.opacity = 1 - fade; m.depthWrite = fade < 0.5; });
    leaves.visible = trunks.visible = fade < 0.97;
    const s = Math.sin(cur.pol);
    camera.position.set(cur.tx + cur.rad * s * Math.sin(cur.az), cur.ty + cur.rad * Math.cos(cur.pol), cur.tz + cur.rad * s * Math.cos(cur.az));
    if (mode === 'orbit') camera.position.y = Math.max(1.2, camera.position.y);
    camera.lookAt(cur.tx, cur.ty, cur.tz);
    // abre espaço para o painel/cartão: desloca a imagem para a esquerda (desktop) ou para cima (celular)
    const wide = W > 860;
    let ox = wide ? Math.min(480, W * 0.42) / 2 * cur.shift : 0;
    let oy = wide ? 0 : H * 0.24 * cur.shift;
    if (unit) { const f = freeBox(); ox = (W / 2 - f.cx) * cur.shift; oy = (H / 2 - f.cy) * cur.shift; } // centraliza na área livre
    camera.setViewOffset(W, H, ox, oy, W, H);
    const tsec = (now * 0.001) % 97;
    film.uniforms.uTime.value = tsec;
    film.uniforms.uTexel.value.set(1 / composer.renderTarget1.width, 1 / composer.renderTarget1.height);
    if (mix <= 0.0005) { composer.renderToScreen = true; sceneFirst(composer).render(); }
    else {
      const useA = mix < 0.9995; // estúdio pleno: o prédio nem é desenhado (economia de GPU)
      if (useA) { composer.renderToScreen = false; sceneFirst(composer).render(); }
      if (studioShadow) { renderer.shadowMap.needsUpdate = true; studioShadow = false; }
      sceneFirst(composerB).render();
      const u = mixQuad.material.uniforms;
      u.tA.value = composer.readBuffer.texture; u.tB.value = composerB.readBuffer.texture;
      u.k.value = mix; u.useA.value = useA ? 1 : 0; u.back.value = mixBack; u.uTime.value = tsec;
      renderer.setRenderTarget(null); mixQuad.render(renderer);
    }
    if (hovered && mode === 'orbit' && (hovered === 'T' || hovered === 'S' || hovered.length === 3)) onHover(hovered, null, anchorOf(hovered)); // o cartão acompanha a unidade (não no destaque de andar)
    dirty = false; lastDraw = now;
    firstFrame();
  }
  // laço 3D só roda com a maquete na tela e a aba visível; o giro pausa ao rolar
  let heroRatio = 1, lastScroll = 0, ioFirst = true, preloading = false;

  const wake = () => { cancelAnimationFrame(raf); if (visible && !document.hidden) { prev = performance.now(); dirty = true; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(([e]) => {
    heroRatio = e.intersectionRatio;
    if (ioFirst || visible !== e.isIntersecting) { ioFirst = false; visible = e.isIntersecting; wake(); } // o 1º aviso dá a partida
  }, { threshold: [0, 0.5, 1] }).observe(container);
  document.addEventListener('visibilitychange', wake);
  addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });

  /* ---------- pré-carregamento em segundo plano ----------
     Depois que a maquete aparece, as plantas são montadas uma por vez em momentos ociosos do
     navegador e os shaders do estúdio são compilados: o clique dispara a transição sem espera. */
  /* Cada etapa ocupa o processador por alguns instantes (montar uma planta, gerar os reflexos do
     estúdio, compilar shaders). Elas só rodam quando isso não aparece na tela: atrás da abertura
     (depois da medição da GPU) ou com a câmera já pousada; nunca durante a descida da câmera nem
     com uma unidade aberta. O giro automático espera terminar (no máximo 12 s). */
  let preloaded = false, quietAt = 0;
  function preload() {
    if (preloaded) return; preloaded = preloading = true;
    const done = () => { preloading = false; };
    setTimeout(done, 12000);
    const steps = [...new Set(SLOTS.map((s) => s.plan))].map((id) => () => { apt(id); });
    steps.push(studioEnv, precompileStudio, () => (warmed ? null : new Promise((r) => { onWarm = r; warmUp(); })));
    const ok = () => !calibrating && mode === 'orbit' && (holdIntro || performance.now() > quietAt);
    const run = () => {
      if (!steps.length) { done(); return; }
      if (!ok()) { setTimeout(() => idle(run), 300); return; }
      Promise.resolve(steps.shift()()).then(() => idle(run));
    };
    idle(run);
  }

  return {
    select(k) {
      if (mode !== 'orbit') return;
      // o subsolo (salão, kids e pet) fica nos fundos: gira o prédio de costas, um pouco de lado
      if (k === 'S' && selected !== 'S') { const back = Math.PI - 0.38; goal.az = cur.az + Math.atan2(Math.sin(back - cur.az), Math.cos(back - cur.az)); }
      if (selected === 'S' && k !== 'S') goal.pol = HOME.pol; // saindo do subsolo: volta à altura normal
      if (!k) goal.pol = HOME.pol;
      selected = k; frame(); paint(); touched();
    },
    highlight(k) { if (mode !== 'orbit') return; hovered = k; paint(); },
    setPanel(open) { if (mode !== 'orbit') return; panelOpen = open; frame(); },
    rotate(d) { goal.az += d; touched(); },
    whenReady, preload, calibrate,
    get az() { return cur.az; },
    // pose atual da câmera, para a volta renderizada saber se está alinhada com ela
    get pose() { return { mode, az: cur.az, pol: cur.pol, rad: cur.rad, ty: cur.ty, tz: cur.tz, shift: cur.shift, base: baseRad, goalAz: goal.az, hovered, selected, fov: camera.fov }; },
    // liga/desliga a pose das imagens renderizadas: { pol, ty, tz, rad | rads+az0, aspect } ou null (pose original)
    // a volta renderizada está cobrindo a maquete (ver spin.js): só a pose da câmera precisa andar
    setCovered(v) { if (covered === !!v) return; covered = !!v; if (!covered) dirty = true; },
    setLook(look) {
      HOME.look = look; HOME.pol = look ? look.pol : 1.5; HOME.tz = look ? look.tz : 0; HOME.ty = look?.ty ?? HOME_Y; HOME.k = look?.rad ?? 46;
      resize();
      if (mode === 'orbit' && !selected) { goal.pol = HOME.pol; goal.tz = HOME.tz; goal.ty = HOME.ty; frame(); }
      touched();
    },
    get cam() { return [camera.position.x, camera.position.y, camera.position.z, cur.az, goal.az]; },
    setAz(a) { cur.az = goal.az = a; touched(); dirty = true; }, // diagnóstico: vista fixa
    get scene() { return scene; }, // diagnóstico
    get camera() { return camera; }, // diagnóstico
    setView(o) { Object.assign(cur, o); Object.assign(goal, o); touched(); dirty = true; }, // diagnóstico: vista livre
    probe(x, z) { // diagnóstico: o que há no chão em (x, z), olhando de cima
      const rc = new THREE.Raycaster(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0)); rc.camera = camera;
      const h = rc.intersectObjects(scene.children, true).find((h) => h.object.isMesh && !h.object.isInstancedMesh && h.point.y < 1.2);
      return h ? [+h.point.y.toFixed(2), [].concat(h.object.material)[0]?.name || '?'] : null;
    },
    ray(o, d) { // diagnóstico: o que um raio a partir do ponto o, na direção d, atravessa
      const rc = new THREE.Raycaster(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize()); rc.camera = camera;
      return rc.intersectObjects(scene.children, true).filter((h) => h.object.visible && h.object.name).slice(0, 3).map((h) => ({ name: h.object.name, mat: [].concat(h.object.material)[0]?.name, pt: h.point.toArray().map((v) => +v.toFixed(2)) }));
    },
    pick(nx, ny) { // diagnóstico: o que está no pixel (coordenadas normalizadas -1..1)
      const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
      return rc.intersectObjects(scene.children, true).slice(0, 4).map((h) => { const b = new THREE.Box3().setFromObject(h.object); return { name: h.object.name, par: h.object.parent?.name, mat: [].concat(h.object.material)[0]?.name, d: +h.distance.toFixed(1), pt: h.point.toArray().map((v) => +v.toFixed(2)), min: b.min.toArray().map((v) => +v.toFixed(2)), max: b.max.toArray().map((v) => +v.toFixed(2)) }; });
    },
    // diagnóstico (com ?debug3d na URL fica em window.__viewer): chamadas de desenho por quadro,
    // triângulos, texturas e uma estimativa da memória de GPU ocupada
    stats() {
      const tex = new Set(), geo = new Set(), mats = new Set();
      for (const sc of [scene, studio]) sc.traverse((o) => {
        if (o.geometry) geo.add(o.geometry);
        for (const m of [].concat(o.material || [])) { mats.add(m); for (const k in m) if (m[k]?.isTexture) tex.add(m[k]); }
      });
      for (const e of [scene.environment, studio.environment]) if (e) tex.add(e);
      const texBytes = (t) => { const i = t.image; const w = i?.width || 0, h = i?.height || 0; return w * h * (t.type === THREE.HalfFloatType ? 8 : t.type === THREE.FloatType ? 16 : 4) * (t.generateMipmaps !== false && t.minFilter !== THREE.LinearFilter ? 1.33 : 1); };
      let tb = 0; const tlist = [];
      for (const t of tex) { const b = texBytes(t); tb += b; tlist.push(`${t.name || t.constructor.name} ${t.image?.width}x${t.image?.height} ${(b / 1048576).toFixed(1)}MB`); }
      let gb = 0; for (const g of geo) { for (const a of Object.values(g.attributes)) gb += a.array.byteLength; if (g.index) gb += g.index.array.byteLength; }
      const rt = (c) => [c.renderTarget1, c.renderTarget2].reduce((a, t) => a + t.width * t.height * 8 * (1 + (t.samples || 0)), 0);
      const sh = sun.shadow.mapSize.x ** 2 * 4 + key.shadow.mapSize.x ** 2 * 4;
      const ai = renderer.info.autoReset; renderer.info.autoReset = false; renderer.info.reset(); draw(performance.now());
      const r = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      renderer.info.autoReset = ai;
      return { ...r, meshes: [...geo].length, materials: mats.size, programs: renderer.info.programs.length, textures: tex.size, texMB: +(tb / 1048576).toFixed(1), geoMB: +(gb / 1048576).toFixed(1), targetsMB: +((rt(composer) + rt(composerB)) / 1048576).toFixed(1), shadowMB: +(sh / 1048576).toFixed(1), q: qNow, canvas: [canvas.width, canvas.height], tlist };
    },
    get unit() { return unit; },
    // área livre (px) informada pela página; no estúdio a câmera reenquadra suavemente
    setSafe(s) { safe = s; if (mode === 'studio' && unit) { studioBase = studioRad(unit); touched(); } },
    zoomBy(f) { if (mode === 'studio') setZoom(zoom * f); },
    zoomReset() { if (mode === 'studio') { setZoom(1); goal.pol = 0.9; } },
    // clique numa unidade: orbita e aproxima até ela, dissolve o prédio no estúdio claro e
    // revela a planta 3D da unidade no mesmo lugar; onStudio avisa a hora de mostrar o cartão
    focusUnit(id, { onStudio, onCover } = {}) {
      if (mode === 'fly') return false;
      if (mode === 'studio') return this.switchUnit(id, { onStudio });
      hovered = null; paint(); onHover(null);
      homeAz = goal.az; selected = null; panelOpen = false; fade = 0;
      const a = apt(slotOf(id).plan);
      // com a planta 2D por cima (onCover), a maquete 3D do estúdio nunca aparece: nada a preparar,
      // e o clique não trava. Sem ela, prepara o estúdio agora, antes do voo (nunca no meio do dissolve)
      flat2d = !!onCover;
      if (!flat2d) { precompileStudio(); warmUp(true); }
      unit = id; mode = 'fly';
      for (const o of apts.values()) if (o !== a) setOpacity(o, 0);
      place(a, id); setOpacity(a, 1);
      let mixed = false, covered = false; mixBack = 0;
      fly(approachPose(id), 1500, {
        radLate: true,
        progress: (t) => {
          // a planta 2D cobre a tela antes de a maquete 3D aparecer: a transição vai do prédio direto à planta
          // (a troca para o estúdio só começa depois que a planta terminou de cobrir, mesmo se um quadro travar)
          if (!covered && t > 0.04) { covered = true; if (flat2d) onCover(); else { mixed = true; fadeMix(1, 600); } }
        },
        done: () => {
          let told = false;
          fly(studioPose(id), 800, {
            progress: (t) => { if (!told && t > 0.2) { told = true; onStudio?.(); } },
            done: () => { mode = 'studio'; Object.assign(goal, cur); touched(); },
          });
        },
      });
      return true;
    },
    // troca de unidade sem sair do estúdio: a nova planta surge no mesmo lugar, em cross-fade, com um
    // leve giro de câmera (no estúdio não há prédio de referência, então nada precisa atravessar a tela)
    switchUnit(id, { onStudio } = {}) {
      if (!unit || mode === 'fly' || id === unit) return false;
      const from = apt(slotOf(unit).plan), to = apt(slotOf(id).plan);
      const c = new THREE.Vector3(cur.tx, cur.ty - 0.2, cur.tz);
      unit = id; mode = 'fly';
      if (from === to) { animOpacity(to, 0.15, 200); setTimeout(() => animOpacity(to, 1, 320), 210); } // mesmo modelo, outro andar
      else { placeAt(to, c, from.group.rotation.y); setOpacity(to, 0); animOpacity(from, 0, 300); animOpacity(to, 1, 420, 90); }
      fly(studioPose(id, c, cur.az + 0.35), 650, { done: () => { mode = 'studio'; Object.assign(goal, cur); touched(); onStudio?.(); } });
      return true;
    },
    // volta ao prédio: o caminho inverso, igualmente contínuo
    exitUnit({ onLanding, onDone } = {}) {
      if (!unit || mode === 'fly') return false;
      const id = unit; mode = 'fly';
      let faded = false; mixBack = 1;
      fly(approachPose(id), 650, {
        progress: (t) => { if (!faded && t > 0.2) { faded = true; fadeMix(0, 500); } },
        done: () => {
          let landed = false;
          fly({ az: homeAz, pol: HOME.pol, rad: HOME.look ? lookRad(homeAz) : baseRad, tx: 0, ty: HOME.ty, tz: HOME.tz, shift: 0 }, 1100, {
            progress: (t) => { if (!landed && t > 0.5) { landed = true; onLanding?.(); } },
            done: () => {
              mode = 'orbit'; unit = null; flat2d = false; Object.assign(goal, cur); touched();
              for (const o of apts.values()) setOpacity(o, 0);
              composerB.renderTarget1.dispose(); composerB.renderTarget2.dispose(); // libera a memória do estúdio
              onDone?.();
            },
          });
        },
      });
      return true;
    },
    // posiciona a câmera no ponto de partida da abertura e desenha esse quadro por trás da tela
    // preta: quando a abertura some, o prédio já está lá, sem salto de câmera
    prime() {
      cur.rad = goal.rad * 2.3; cur.pol = 0.62; cur.az = goal.az - 1.5; cur.ty = HOME_Y + 3;
      holdIntro = true; dirty = true;
    },
    // abertura sem a descida: a câmera já na pose final (a volta renderizada aparece direto)
    settle() {
      holdIntro = false; calSave = null; // medição da GPU em andamento: termina sem voltar a câmera
      for (const p of KEYS) cur[p] = goal[p];
      lastTouch = performance.now(); dirty = true;
      quietAt = performance.now() + 1200;
    },
    // abertura: a câmera desce do alto, de longe, girando até o enquadramento normal
    intro(ms = 3600) {
      if (!holdIntro) this.prime();
      holdIntro = false;
      slowUntil = performance.now() + ms; lastTouch = performance.now(); dirty = true;
      quietAt = performance.now() + ms + 600; // trabalho de fundo só depois que a câmera pousa
    },
  };
}
