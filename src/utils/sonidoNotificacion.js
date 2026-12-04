// Sonido de las notificaciones (traido de nexora-hotel, context/NotificationsContext.jsx): un
// "ding" corto de dos notas generado al momento con Web Audio, sin archivos. La preferencia
// (activado/silenciado) es de cada persona en su navegador; por defecto suena.

const PREF_KEY = 'nexorasport_notif_sonido';
const ULTIMO_KEY = 'nexorasport_notif_ultimo_ding';

let audio = null;

export function sonidoActivado() {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function guardarSonidoActivado(activo) {
  try {
    localStorage.setItem(PREF_KEY, activo ? 'on' : 'off');
  } catch {
    /* sin almacenamiento: solo esta visita */
  }
}

/**
 * Hace sonar el aviso. Con varias pestañas abiertas suena una sola vez por notificacion (`id`).
 * `forzar` lo hace sonar aunque ya haya sonado (vista previa al activar el sonido). Si el
 * navegador aun no permite audio (nadie ha hecho clic en la pagina), simplemente no suena.
 */
export function ding(id, forzar = false) {
  try {
    if (!forzar) {
      if (localStorage.getItem(ULTIMO_KEY) === String(id)) return;
      localStorage.setItem(ULTIMO_KEY, String(id));
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    if (audio.state === 'suspended') audio.resume();
    const now = audio.currentTime;
    [[880, 0], [1318.5, 0.13]].forEach(([freq, at]) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(0.09, now + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.7);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + at);
      osc.stop(now + at + 0.75);
    });
  } catch {
    /* sin audio */
  }
}
