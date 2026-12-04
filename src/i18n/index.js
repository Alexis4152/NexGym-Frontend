/**
 * Idioma de la interfaz (ES | EN), traido de nexora-hotel (src/i18n/index.js). Estilo gettext: el
 * texto en español ES la clave y {@link tx} busca su traduccion en en.json. Si una frase no esta en
 * el diccionario se muestra en español: nunca se rompe la pantalla. Asi se puede traducir el portal
 * por modulos, poco a poco (hoy: login, menu, encabezado, notificaciones y componentes comunes).
 *
 * Cambiar de idioma recarga la pagina: todo (menus, constantes, fechas) se evalua de nuevo en el
 * idioma elegido. La sesion se conserva (token en localStorage + cookie del refresh token).
 */
const STORAGE_KEY = 'nexorasport_lang';
export const LANGUAGES = ['es', 'en'];

function initial() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.includes(saved)) return saved;
  } catch {
    /* almacenamiento no disponible: español */
  }
  return 'es';
}

export const LANG = initial();
/** Configuracion regional para Intl (fechas, numeros, moneda). */
export const LOCALE = LANG === 'en' ? 'en-US' : 'es-MX';

if (typeof document !== 'undefined') document.documentElement.lang = LANG;

/** Diccionario del idioma activo. El ingles se descarga solo si se eligio (no pesa para quien usa español). */
let dictionary = {};

/** Se llama antes de montar la app (main.jsx): las constantes de cada pantalla se traducen al importarse. */
export async function loadLanguage() {
  if (LANG === 'en') dictionary = (await import('./en.json')).default;
}

export function setLang(lang) {
  if (!LANGUAGES.includes(lang) || lang === LANG) return;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* sin almacenamiento: solo esta carga */
  }
  window.location.reload();
}

/** Traduce un texto. Los valores variables van como {0}, {1}…: tx('Hola, {0}', nombre). */
export function tx(text, ...args) {
  let s = Object.prototype.hasOwnProperty.call(dictionary, text) ? dictionary[text] : text;
  args.forEach((a, i) => {
    s = s.split(`{${i}}`).join(a ?? '');
  });
  return s;
}
