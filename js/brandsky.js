// Fundo dos modelos 3D (tour e pavimento): céu equirretangular com a marca "INCORPORADORA SOBANSKI"
// escrita em 2D na linha do horizonte, repetida em volta. Aparece onde não há nada ao redor
// (fora dos muros, pelas aberturas). A letra Cinzel do site é usada assim que carrega.
import * as THREE from 'three';

const SKIES = {
  light: { stops: [[0, '#6ea5d8'], [0.42, '#b7d3ea'], [0.5, '#e9ecea'], [1, '#c9cfc4']], ink: 'rgba(92,78,52,.62)', gold: 'rgba(150,118,58,.8)' },
  plain: { stops: [[0, '#cfd8dd'], [0.5, '#e4e8ea'], [1, '#d3d7d6']], ink: 'rgba(92,78,52,.5)', gold: 'rgba(150,118,58,.7)' },
  dark: { stops: [[0, '#0e1013'], [0.5, '#1a1c21'], [1, '#111216']], ink: 'rgba(225,214,190,.5)', gold: 'rgba(201,164,92,.85)' },
};

export function brandSky(kind = 'light') {
  const W = 4096, H = 2048, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), k = SKIES[kind] || SKIES.light;
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    const s = g.createLinearGradient(0, 0, 0, H);
    for (const [o, col] of k.stops) s.addColorStop(o, col);
    g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const serif = document.fonts?.check('64px Cinzel') ? 'Cinzel' : 'Georgia, serif';
    const y = H / 2 - H * (7 / 180); // um pouco acima do horizonte, na altura dos olhos
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * (W / 6);
      g.letterSpacing = '10px'; g.font = `500 30px ${serif}`; g.fillStyle = k.gold;
      g.fillText('INCORPORADORA', x, y - 78);
      g.letterSpacing = '22px'; g.font = `400 84px ${serif}`; g.fillStyle = k.ink;
      g.fillText('SOBANSKI', x, y);
      g.fillStyle = k.gold; g.fillRect(x - 46, y + 26, 92, 2);
    }
    t.needsUpdate = true;
  };
  draw();
  document.fonts?.load('84px Cinzel').then((f) => { if (f.length) { draw(); brandSky.onUpdate?.(); } }).catch(() => {});
  return t;
}
