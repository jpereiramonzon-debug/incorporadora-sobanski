// Enquadramento do prédio por forma de tela: câmera mais do alto, mirando o centro do lote, e com
// distância própria para cada ângulo (72 valores, um a cada 5°, interpolados), medida para o prédio
// inteiro, da cobertura ao subsolo, caber entre o título e os botões em qualquer ângulo do giro.
// Larga: computador, tablet e celular deitados (cabe até em 3:2). Em pé: celular e tablet (cabe até em 0,45).
const AZ0 = -0.72;
const RADS_WIDE = [78.1, 78.5, 78.7, 78.9, 78.9, 78.9, 78.8, 78.8, 78.8, 78.8, 78.8, 78.9, 78.9, 78.9, 78.8, 78.6, 78.3, 77.9, 77.4, 76.8, 76.1, 75.2, 74.3, 73.3, 72.1, 71.3, 71.0, 71.1, 71.7, 72.7, 73.8, 74.8, 75.7, 76.4, 77.1, 77.7, 78.1, 78.5, 78.7, 78.9, 78.9, 78.9, 78.8, 78.8, 78.8, 78.8, 78.8, 78.9, 78.9, 78.9, 78.8, 78.6, 78.3, 77.9, 77.4, 76.8, 76.1, 75.2, 74.3, 73.3, 72.1, 71.3, 71.0, 71.1, 71.7, 72.7, 73.8, 74.8, 75.7, 76.4, 77.1, 77.7];
const RADS_TALL = [151.0, 150.1, 149.6, 149.5, 149.6, 149.6, 149.5, 149.4, 149.4, 149.4, 149.5, 149.5, 149.6, 149.6, 149.4, 149.8, 150.5, 151.4, 152.3, 153.4, 153.9, 154.1, 154.0, 154.0, 154.0, 154.0, 154.0, 154.0, 154.1, 154.1, 154.1, 154.1, 154.0, 153.7, 152.8, 151.9, 151.0, 150.1, 149.6, 149.5, 149.6, 149.6, 149.5, 149.4, 149.4, 149.4, 149.5, 149.5, 149.6, 149.6, 149.4, 149.8, 150.5, 151.4, 152.3, 153.4, 153.9, 154.1, 154.0, 154.0, 154.0, 154.0, 154.0, 154.0, 154.1, 154.1, 154.1, 154.1, 154.0, 153.7, 152.8, 151.9];
const LOOKS = {
  wide: { pol: 1.27, ty: 6.6, tz: -0.5, rads: RADS_WIDE, az0: AZ0, aspect: 2.4 },
  tall: { pol: 1.27, ty: 14.0, tz: -0.5, rads: RADS_TALL, az0: AZ0, aspect: 0.6 },
};

export function applyFraming(viewer) {
  const wide = matchMedia('(min-aspect-ratio: 1/1)');
  let cur = null;
  const apply = () => { const l = LOOKS[wide.matches ? 'wide' : 'tall']; if (l !== cur) { cur = l; viewer.setLook(l); } };
  apply();
  wide.addEventListener('change', apply);
}
