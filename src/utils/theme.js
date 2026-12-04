/**
 * Color de marca por centro (homologado con DemoPV, utils/theme.js): a partir de UN color
 * elegido en Informacion del centro > Apariencia se genera una rampa de 10 tonos y se
 * inyecta como variables CSS. Tailwind lee "brand-*" desde estas variables (ver
 * tailwind.config.js e index.css), asi cada centro tiene su identidad sin recompilar.
 *
 * Igual que en DemoPV:
 *  - el tono 600 (botones, menu activo) es EXACTAMENTE el color elegido; los demas se
 *    aclaran/oscurecen a partir de el;
 *  - el sidebar toma un tono muy oscuro del mismo matiz;
 *  - el login, el selector de centro y el SUPER_ADMIN sin centro usan la marca por defecto.
 *
 * Diferencia con DemoPV: la marca por defecto NO se recalcula, se quitan las variables en
 * linea y vuelven los valores de index.css; asi un centro con el color de siempre se ve
 * identico a como se veia.
 */

/** Color por defecto de un centro (Centro.colorPrimario en el backend, index.css --brand-600). */
export const COLOR_NEXORA = '#1c6690';

const RAMP_KEYS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];

// Cuanto se aleja cada tono de la luminosidad del color base (que es el 600).
// Positivo = mas claro, negativo = mas oscuro. Mismos valores que DemoPV.
const LIGHTNESS_OFFSET = { 50: 45, 100: 38, 200: 28, 300: 18, 400: 9, 500: 4, 600: 0, 700: -10, 800: -18, 900: -26 };

const VARIABLES = [...RAMP_KEYS.map((k) => `--brand-${k}`), '--brand-sidebar', '--brand-sidebar-border'];

/** `true` si es un hex de 6 digitos (#rrggbb). Lo demas se trata como "sin color". */
export function isValidHex(hex) {
  return typeof hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(hex);
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (n) => Math.round(f(n) * 255).toString(16).padStart(2, '0');
  return `#${toHex(0)}${toHex(8)}${toHex(4)}`;
}

// "28 102 144" (espacios, sin comas): formato que Tailwind necesita para aplicar opacidad
// con rgb(var(--brand-600) / <alpha>).
function hexToRgbTriplet(hex) {
  return `${parseInt(hex.slice(1, 3), 16)} ${parseInt(hex.slice(3, 5), 16)} ${parseInt(hex.slice(5, 7), 16)}`;
}

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** Rampa { 50: 'R G B', ..., 900: 'R G B' } a partir del color base (que queda como 600). */
export function generateRamp(baseHex) {
  const { h, s, l } = hexToHsl(baseHex);
  const ramp = {};
  for (const key of RAMP_KEYS) {
    ramp[key] = hexToRgbTriplet(key === 600 ? baseHex : hslToHex(h, s, clamp(l + LIGHTNESS_OFFSET[key], 4, 97)));
  }
  return ramp;
}

/** Fondo y borde del sidebar derivados del matiz del color (mismos valores que DemoPV). */
export function sidebarColors(baseHex) {
  const { h } = hexToHsl(baseHex);
  return { fondo: hslToHex(h, 45, 6), borde: hslToHex(h, 45, 14) };
}

const esDefault = (hex) => hex.toLowerCase() === COLOR_NEXORA;

// Copia de los valores de index.css (la marca por defecto), solo para la vista previa.
const RAMPA_DEFAULT = {
  50: '235 242 246', 100: '214 230 238', 200: '179 210 227', 300: '130 181 209', 400: '82 152 191',
  500: '40 121 165', 600: '28 102 144', 700: '22 82 115', 800: '16 61 86', 900: '10 41 58',
};

/**
 * Colores que quedarian aplicados con este color (para la vista previa de Apariencia):
 * { ramp, fondo, borde }. Mismo criterio que applyCentroBrand.
 */
export function brandPreview(hex) {
  if (!isValidHex(hex) || esDefault(hex)) return { ramp: RAMPA_DEFAULT, fondo: '#0b1220', borde: '#1c2740' };
  return { ramp: generateRamp(hex), ...sidebarColors(hex) };
}

/** Marca por defecto: quita las variables en linea y vuelven las de index.css. */
export function applyDefaultBrand() {
  const root = document.documentElement;
  VARIABLES.forEach((v) => root.style.removeProperty(v));
}

/**
 * Aplica el color de marca de un centro. Sin color valido, o con el de siempre, deja la
 * marca por defecto.
 */
export function applyCentroBrand(hex) {
  if (!isValidHex(hex) || esDefault(hex)) {
    applyDefaultBrand();
    return;
  }
  const root = document.documentElement;
  const ramp = generateRamp(hex);
  RAMP_KEYS.forEach((k) => root.style.setProperty(`--brand-${k}`, ramp[k]));
  const { fondo, borde } = sidebarColors(hex);
  root.style.setProperty('--brand-sidebar', fondo);
  root.style.setProperty('--brand-sidebar-border', borde);
}

/** Nombre anterior (lo usan Kiosco, Mis clases y la tienda publica). */
export const applyBrandColor = applyCentroBrand;
