import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import * as kioscoApi from '../api/kiosco';
import { useLectorGlobal } from '../hooks/useLectorGlobal.js';
import { applyBrandColor } from '../utils/theme';
import logoNexora from '../assets/logo.png';

/**
 * Modo kiosco: pantalla de la entrada, siempre encendida. El alumno escanea su QR (lector USB
 * o camara de la tableta) y ve en letras grandes si puede pasar. Si tiene varias opciones,
 * las elige tocando la pantalla. Recepcion recibe el aviso de cada entrada.
 *
 * Diseño (homologado con el lenguaje visual de DemoPV): fondo azul noche en degradado, brillos
 * con el color de marca del centro, su logo en circulo con halo y como marca de agua, y la
 * leyenda de bienvenida siempre a la vista. Todo se lee a varios metros: tipografia fluida.
 */

// Cuanto se queda el mensaje antes de volver a la espera (los rechazos se leen con mas calma).
const DURACION_MS = { ENTRADA: 5000, ENTRADA_FUERA_HORARIO: 10000, YA_REGISTRADO: 6000, RECHAZADO: 9000, ELEGIR: 25000, ERROR: 7000 };
// El mismo codigo leido otra vez en este lapso se ignora (el alumno no retiro la credencial).
const MISMO_CODIGO_MS = 6000;

// Color de la pantalla segun el NIVEL que manda el backend: verde = correcto, amarillo = aviso,
// rojo = error / cuenta o membresia que no permite entrar. Neutro para la pantalla de elegir.
const COLOR_NIVEL = {
  EXITO: 'from-emerald-500 via-emerald-600 to-emerald-900',
  ADVERTENCIA: 'from-amber-500 via-amber-600 to-amber-800',
  ERROR: 'from-rose-500 via-red-600 to-red-900',
  ELEGIR: 'from-[#03050c] via-[#050b18] to-[#0d1b3d]',
};
// Icono + etiqueta grande. Por TIPO cuando queremos un texto especifico (entro, ya registrado...);
// si no, se toma el generico del nivel.
const SELLO_TIPO = {
  ENTRADA: { icono: '✓', etiqueta: 'Acceso permitido' },
  ENTRADA_FUERA_HORARIO: { icono: '✓', etiqueta: 'Adelante · fuera de tu horario' },
  YA_REGISTRADO: { icono: '✓', etiqueta: 'Entrada ya registrada' },
  ELEGIR: { icono: '?', etiqueta: 'Elige tu clase' },
};
const SELLO_NIVEL = {
  EXITO: { icono: '✓', etiqueta: 'Acceso permitido' },
  ADVERTENCIA: { icono: '!', etiqueta: 'Un momento' },
  ERROR: { icono: '✕', etiqueta: 'Acceso no permitido' },
  ELEGIR: { icono: '?', etiqueta: 'Elige tu clase' },
};

// Frases de pie de pantalla: tono deportivo, cambian solas.
const FRASES = [
  'Cada entrenamiento cuenta 💪',
  'La constancia vence al talento',
  'Hoy es un buen día para superarte',
  'Hidrátate y disfruta tu clase',
  'Tu mejor versión empieza aquí',
];

// Todo se limita tambien por el alto (vh): la pantalla cabe completa, sin scroll.
const TXT_TITULO = { fontSize: 'clamp(2rem, min(6vw, 8.5vh), 6rem)', lineHeight: 1.02, letterSpacing: '-0.02em' };
const TXT_MENSAJE = { fontSize: 'clamp(1.15rem, min(3vw, 4.2vh), 2.8rem)', lineHeight: 1.15 };
const TXT_INDICACION = { fontSize: 'clamp(1rem, min(2.3vw, 3.4vh), 2.1rem)', lineHeight: 1.2 };

// Fondo azul noche de DemoPV con brillos del color de marca (rgb(var(--brand-500))).
function FondoMarca({ logo }) {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-gradient-to-br from-[#03050c] via-[#050b18] to-[#0d1b3d]" />
      <div className="absolute -top-1/4 -left-1/4 w-[70vw] h-[70vw] rounded-full blur-3xl opacity-30"
        style={{ background: 'radial-gradient(circle, rgb(var(--brand-500)) 0%, transparent 65%)' }} />
      <div className="absolute -bottom-1/3 -right-1/4 w-[65vw] h-[65vw] rounded-full blur-3xl opacity-25"
        style={{ background: 'radial-gradient(circle, rgb(var(--brand-400)) 0%, transparent 65%)' }} />
      <div className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: 'linear-gradient(rgb(255 255 255 / 0.5) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.5) 1px, transparent 1px)', backgroundSize: '64px 64px' }} />
      {logo && (
        <img src={logo} alt="" className="kiosco-flotar absolute top-1/2 left-1/2 w-[62vmin] max-w-none rounded-full opacity-[0.045]" />
      )}
    </div>
  );
}

function LogoCentro({ src, nombre, tam = 'w-16 h-16' }) {
  return (
    <img src={src} alt={nombre || 'Logo'}
      className={`${tam} rounded-full object-cover bg-white ring-4 ring-white/15 shadow-[0_0_28px_rgb(var(--brand-500)/0.55)] shrink-0`} />
  );
}

// ---------------------------------------------------------------- sonido
let audioCtx = null;
// Tres sonidos segun el nivel: EXITO (dos notas que suben), ADVERTENCIA (dos notas medias,
// mas suaves) y ERROR (grave tipo "no"). Van en sintonia con el color de la pantalla.
const SONIDO = {
  EXITO: { notas: [[880, 0], [1320, 0.12]], onda: 'sine', dur: 0.15 },
  ADVERTENCIA: { notas: [[620, 0], [620, 0.16]], onda: 'triangle', dur: 0.18 },
  ERROR: { notas: [[220, 0], [180, 0.25]], onda: 'square', dur: 0.35 },
};
function sonar(nivel) {
  const cfg = SONIDO[nivel] || SONIDO.ERROR;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    cfg.notas.forEach(([freq, inicio]) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq;
      osc.type = cfg.onda;
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime + inicio);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + inicio + cfg.dur);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + inicio);
      osc.stop(audioCtx.currentTime + inicio + cfg.dur + 0.01);
    });
  } catch { /* sin audio: no pasa nada */ }
}

// Marco de escaneo: esquinas con el color de marca y una linea que recorre el area.
function MarcoEscaneo({ recorrido }) {
  const esquina = 'absolute w-14 h-14 border-[rgb(var(--brand-300))]';
  return (
    <div className="pointer-events-none absolute inset-0" style={{ '--kiosco-recorrido': recorrido }}>
      <span className={`${esquina} top-0 left-0 border-t-[6px] border-l-[6px] rounded-tl-3xl`} />
      <span className={`${esquina} top-0 right-0 border-t-[6px] border-r-[6px] rounded-tr-3xl`} />
      <span className={`${esquina} bottom-0 left-0 border-b-[6px] border-l-[6px] rounded-bl-3xl`} />
      <span className={`${esquina} bottom-0 right-0 border-b-[6px] border-r-[6px] rounded-br-3xl`} />
      <span className="kiosco-escaneo absolute left-6 right-6 top-6 h-1 rounded-full bg-[rgb(var(--brand-300))] shadow-[0_0_24px_6px_rgb(var(--brand-400)/0.6)]" />
    </div>
  );
}

// ---------------------------------------------------------------- camara (opcional)
let colaCamara = Promise.resolve();
function CamaraKiosco({ onCodigo }) {
  const onCodigoRef = useRef(onCodigo);
  const [error, setError] = useState('');
  useEffect(() => { onCodigoRef.current = onCodigo; });
  useEffect(() => {
    if (!window.isSecureContext) {
      setError('La cámara requiere https');
      return undefined;
    }
    const scanner = new Html5Qrcode('kiosco-camara', { verbose: false, formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE] });
    let cancelado = false;
    colaCamara = colaCamara.then(async () => {
      if (cancelado) return;
      try {
        await scanner.start({ facingMode: 'user' }, { fps: 8, qrbox: (w, h) => { const l = Math.floor(Math.min(w, h) * 0.75); return { width: l, height: l }; } },
          (texto) => onCodigoRef.current(texto), () => {});
      } catch (e) {
        if (!cancelado) setError(/NotAllowed|Permission/i.test(String(e)) ? 'Sin permiso de cámara' : 'No se pudo abrir la cámara');
      }
    });
    return () => {
      cancelado = true;
      colaCamara = colaCamara.then(async () => {
        try { if (scanner.isScanning) await scanner.stop(); scanner.clear(); } catch { /* ya cerrada */ }
      });
    };
  }, []);
  return (
    <div className="mx-auto" style={{ width: 'min(36rem, 90vw, 56vh)' }}>
      <div className="relative rounded-[2rem] overflow-hidden bg-black/60 p-2 shadow-[0_25px_80px_-20px_rgb(var(--brand-500)/0.6)] ring-1 ring-white/15">
        <div className="relative rounded-3xl overflow-hidden">
          <div id="kiosco-camara" className="w-full [&_video]:object-cover" />
          <MarcoEscaneo recorrido="min(30vh, 380px)" />
        </div>
      </div>
      {error && <p className="mt-3 text-xl text-red-300 text-center">{error}</p>}
    </div>
  );
}

// Lector USB: ilustracion de un QR con la linea de escaneo, en lugar de la camara.
function IlustracionQr() {
  return (
    <div className="relative w-[min(32vh,36vw,300px)] aspect-square rounded-[1.75rem] bg-white/[0.06] ring-1 ring-white/15 backdrop-blur-sm p-[min(3.5vh,1.75rem)] shadow-[0_25px_80px_-20px_rgb(var(--brand-500)/0.6)]">
      <svg viewBox="0 0 29 29" className="w-full h-full text-white/85" aria-hidden shapeRendering="crispEdges">
        {[[0, 0], [22, 0], [0, 22]].map(([x, y]) => (
          <g key={`${x}-${y}`} fill="currentColor">
            <path d={`M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z`} fillRule="evenodd" />
            <rect x={x + 2} y={y + 2} width="3" height="3" />
          </g>
        ))}
        {[[9, 1], [11, 3], [13, 1], [9, 5], [15, 4], [17, 2], [10, 9], [12, 11], [14, 9], [16, 12], [18, 9], [20, 11], [9, 13], [11, 15],
          [13, 17], [15, 14], [17, 16], [19, 13], [21, 15], [23, 9], [25, 11], [27, 9], [24, 13], [26, 15], [9, 19], [12, 21], [14, 23],
          [10, 25], [16, 20], [18, 22], [20, 24], [22, 20], [24, 23], [26, 21], [27, 25], [23, 26], [17, 26], [1, 9], [3, 11], [5, 9],
          [2, 13], [4, 15], [6, 17], [1, 18]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="2" height="2" fill="currentColor" />
        ))}
      </svg>
      <MarcoEscaneo recorrido="min(24vh, 230px)" />
    </div>
  );
}

// ---------------------------------------------------------------- pantalla de vinculacion
function Vincular({ onVinculado, enlace, pantalla }) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      const { data } = await kioscoApi.vincular(codigo, enlace);
      kioscoApi.guardarToken(data.data.token);
      onVinculado(data.data.info);
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo vincular. Revisa la conexión.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen text-white flex items-center justify-center p-6 relative">
      <FondoMarca logo={pantalla?.logoUrl || logoNexora} />
      <form onSubmit={enviar} className="relative z-10 w-full max-w-xl bg-white text-slate-900 rounded-[2rem] p-8 sm:p-10 text-center space-y-6 shadow-2xl shadow-[rgb(var(--brand-600)/0.35)] kiosco-subir">
        <img src={pantalla?.logoUrl || logoNexora} alt={pantalla?.centroNombre || 'Nexora'}
          className="w-24 h-24 rounded-full mx-auto object-cover bg-white shadow-[0_0_24px_rgb(var(--brand-500)/0.5)]" />
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold">{pantalla ? pantalla.dispositivoNombre : 'Vincular pantalla de acceso'}</h1>
          {pantalla && (
            <p className="text-lg font-semibold text-brand-700 mt-1">{pantalla.centroNombre} · {pantalla.sucursalNombre}</p>
          )}
          <p className="text-lg text-slate-500 mt-2">
            En el sistema ve a <b>Gestión deportiva → Pantalla de acceso</b>
            {pantalla ? <>, busca <b>{pantalla.dispositivoNombre}</b> y escribe aquí su código.</> : ', elige el dispositivo y escribe aquí su código.'}
          </p>
        </div>
        <input
          className="w-full text-center text-4xl sm:text-5xl tracking-[0.3em] font-mono uppercase rounded-2xl bg-slate-50 border-2 border-slate-200 focus:border-brand-500 focus:outline-none py-5"
          value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} maxLength={12} autoFocus
          placeholder="ABCD2345" aria-label="Código de vinculación"
        />
        {error && <p className="text-xl text-red-600">{error}</p>}
        <button className="w-full text-2xl font-bold rounded-2xl bg-brand-600 hover:bg-brand-700 text-white py-5 disabled:opacity-50 transition-colors"
          disabled={enviando || codigo.trim().length < 6}>
          {enviando ? 'Vinculando…' : 'Vincular'}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- reloj
function Reloj() {
  const [ahora, setAhora] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 15000); return () => clearInterval(t); }, []);
  const fechaTxt = ahora.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="text-right leading-tight">
      <p className="font-extrabold tabular-nums" style={{ fontSize: 'clamp(1.4rem, min(2.6vw, 4.5vh), 2.5rem)' }}>
        {ahora.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}
      </p>
      <p className="text-white/60 capitalize" style={{ fontSize: 'clamp(0.8rem, min(1.2vw, 2vh), 1.15rem)' }}>{fechaTxt}</p>
    </div>
  );
}

function FraseRotativa() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((n) => (n + 1) % FRASES.length), 8000); return () => clearInterval(t); }, []);
  return <p key={i} className="kiosco-subir text-white/55 font-medium truncate" style={{ fontSize: 'clamp(0.85rem, min(1.4vw, 2.2vh), 1.3rem)' }}>{FRASES[i]}</p>;
}

// ---------------------------------------------------------------- kiosco
// Enlace que no corresponde a ninguna pantalla (o a una pagina que no existe).
function NoExiste() {
  return (
    <div className="h-[100dvh] text-white flex items-center justify-center p-6 relative">
      <FondoMarca logo={logoNexora} />
      <div className="relative z-10 text-center space-y-4 kiosco-subir">
        <img src={logoNexora} alt="Nexora" className="w-20 h-20 rounded-full mx-auto shadow-[0_0_24px_rgb(var(--brand-500)/0.5)]" />
        <h1 className="text-4xl font-extrabold">Esta página no existe</h1>
        <p className="text-xl text-white/70">Revisa el enlace de la pantalla de acceso en el sistema.</p>
        <a href="/" className="inline-block mt-2 rounded-full bg-white/10 ring-1 ring-white/20 px-6 py-2 font-semibold hover:bg-white/15">Ir al inicio</a>
      </div>
    </div>
  );
}

export default function Kiosco() {
  const { enlaceAcceso } = useParams();
  const enlace = enlaceAcceso ? enlaceAcceso.toLowerCase() : null;
  kioscoApi.usarPantalla(enlace);
  const [pantalla, setPantalla] = useState(undefined); // undefined = cargando; null = no existe
  const [info, setInfo] = useState(null);
  const [vinculado, setVinculado] = useState(!!kioscoApi.tokenGuardado());
  const [resultado, setResultado] = useState(null); // ResultadoDto | {tipo:'ERROR',...}
  const [procesando, setProcesando] = useState(false);
  const [menu, setMenu] = useState(false);
  const [vez, setVez] = useState(0); // reinicia la barra de tiempo en cada resultado
  const qrPendienteRef = useRef(null);
  const ultimoRef = useRef({ codigo: null, en: 0 });
  const timerRef = useRef(null);
  const procesandoRef = useRef(false);
  const pulsacionRef = useRef(null);

  const desvincular = useCallback(() => {
    kioscoApi.olvidarToken();
    setVinculado(false);
    setInfo(null);
    setResultado(null);
  }, []);

  // Con enlace propio (/plaza): la marca de esa pantalla, para mostrarla antes de vincular.
  useEffect(() => {
    if (!enlace) return;
    kioscoApi.pantalla(enlace)
      .then(({ data }) => { setPantalla(data.data); if (data.data.colorPrimario) applyBrandColor(data.data.colorPrimario); })
      .catch(() => setPantalla(null));
  }, [enlace]);

  // Si el token guardado es de otra pantalla (otro enlace), se vuelve a vincular aqui.
  useEffect(() => {
    if (enlace && info?.enlace && info.enlace !== enlace) desvincular();
  }, [enlace, info?.enlace, desvincular]);

  // Info del dispositivo y revision periodica (si lo dieron de baja, vuelve a pedir codigo).
  useEffect(() => {
    if (!vinculado) return undefined;
    let vivo = true;
    async function cargar() {
      try {
        const { data } = await kioscoApi.info();
        if (vivo) setInfo(data.data);
      } catch (err) {
        if (err.response?.status === 401) desvincular();
      }
    }
    cargar();
    const t = setInterval(cargar, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, [vinculado, desvincular]);

  // La pantalla toma el color de marca del centro.
  useEffect(() => { if (info?.colorPrimario) applyBrandColor(info.colorPrimario); }, [info?.colorPrimario]);

  // Pantalla siempre encendida (si el navegador lo permite).
  useEffect(() => {
    let lock = null;
    async function pedir() {
      try { if (navigator.wakeLock && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* no soportado */ }
    }
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => { document.removeEventListener('visibilitychange', pedir); lock?.release?.().catch(() => {}); };
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  function mostrar(r) {
    clearTimeout(timerRef.current);
    setResultado(r);
    setVez((n) => n + 1);
    if (r.tipo !== 'ELEGIR') sonar(r.nivel);
    timerRef.current = setTimeout(() => { setResultado(null); qrPendienteRef.current = null; }, DURACION_MS[r.tipo] || 6000);
  }

  async function enviar(datos) {
    if (procesandoRef.current) return;
    procesandoRef.current = true;
    setProcesando(true);
    try {
      const { data } = await kioscoApi.escanear(datos);
      const r = data.data;
      qrPendienteRef.current = r.tipo === 'ELEGIR' ? datos.qr : null;
      mostrar(r);
    } catch (err) {
      if (err.response?.status === 401) { desvincular(); return; }
      mostrar({
        tipo: 'ERROR',
        nivel: 'ERROR',
        titulo: err.response ? 'No pudimos leer tu código' : 'Sin conexión',
        mensaje: err.response?.data?.message || 'Intenta de nuevo en un momento.',
        indicacion: 'Si continúa, pasa a recepción.',
      });
    } finally {
      procesandoRef.current = false;
      setProcesando(false);
    }
  }

  function alEscanear(codigo) {
    const ahora = Date.now();
    const { codigo: ultimo, en } = ultimoRef.current;
    if (codigo === ultimo && ahora - en < MISMO_CODIGO_MS) return;
    ultimoRef.current = { codigo, en: ahora };
    enviar({ qr: codigo });
  }

  function elegir(o) {
    if (!qrPendienteRef.current) return;
    enviar({ qr: qrPendienteRef.current, claseId: o.claseId, disciplinaId: o.claseId ? null : o.disciplinaId, membresiaId: o.membresiaId });
  }

  // Como se lee el QR lo configura el centro en el dispositivo (Pantalla de acceso); el
  // lector USB se escucha siempre, por si acaso.
  const camara = info?.modoLectura === 'CAMARA';
  useLectorGlobal(alEscanear, vinculado && !menu);

  // Menu oculto: mantener presionado el encabezado 3 segundos.
  const iniciarPulsacion = () => { pulsacionRef.current = setTimeout(() => setMenu(true), 3000); };
  const cancelarPulsacion = () => clearTimeout(pulsacionRef.current);

  if (enlace && pantalla === null) return <NoExiste />;
  if (enlace && pantalla === undefined) return <div className="h-[100dvh] bg-[#050b18]" />;
  if (!vinculado) return <Vincular enlace={enlace} pantalla={pantalla} onVinculado={(i) => { setInfo(i); setVinculado(true); }} />;

  const logo = info?.logoUrl || logoNexora;
  const centro = info?.centroNombre || '';
  const tipo = resultado?.tipo;
  const nivel = resultado?.nivel || 'ERROR';
  const fondo = COLOR_NIVEL[nivel] || COLOR_NIVEL.ERROR;
  const sello = SELLO_TIPO[tipo] || SELLO_NIVEL[nivel] || SELLO_NIVEL.ERROR;
  // Entro de verdad (verde o amarillo "fuera de horario"): foto con halo y palomita.
  const entro = tipo === 'ENTRADA' || tipo === 'ENTRADA_FUERA_HORARIO';

  // Encabezado: logo, centro, sucursal y reloj. Tambien en los resultados, para que la marca y
  // la bienvenida no desaparezcan nunca.
  const encabezado = (
    <header className="relative z-10 shrink-0 flex items-center justify-between gap-6 px-6 sm:px-10 pt-[2.5vh] pb-[1.5vh]"
      onPointerDown={iniciarPulsacion} onPointerUp={cancelarPulsacion} onPointerLeave={cancelarPulsacion}>
      <div className="flex items-center gap-4 min-w-0">
        <LogoCentro src={logo} nombre={centro} tam="w-[min(7.5vh,4rem)] h-[min(7.5vh,4rem)]" />
        <div className="min-w-0">
          <p className="font-extrabold truncate" style={{ fontSize: 'clamp(1.1rem, min(2vw, 3.6vh), 1.9rem)' }}>{centro || ' '}</p>
          {info?.sucursalNombre && (
            <span className="inline-flex items-center gap-2 mt-0.5 rounded-full bg-white/10 ring-1 ring-white/15 px-3 py-0.5 text-white/80"
              style={{ fontSize: 'clamp(0.75rem, min(1.1vw, 1.9vh), 1rem)' }}>
              📍 {info.sucursalNombre}
            </span>
          )}
        </div>
      </div>
      <Reloj />
    </header>
  );

  return (
    <div className="h-[100dvh] text-white flex flex-col select-none relative overflow-hidden">
      <FondoMarca logo={logo} />
      {encabezado}

      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6 sm:px-10">
        {/* Bienvenida: siempre visible. */}
        <p className="uppercase tracking-[0.3em] text-[rgb(var(--brand-300))] font-bold" style={{ fontSize: 'clamp(0.75rem, min(1.3vw, 2.1vh), 1.2rem)' }}>
          {centro ? `Bienvenido a ${centro}` : 'Bienvenido'}
        </p>
        <h1 className="font-black bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent mt-[0.5vh] mb-[2.5vh]"
          style={{ fontSize: 'clamp(1.9rem, min(5vw, 7vh), 5rem)', lineHeight: 1.05, letterSpacing: '-0.02em' }}>
          ¡Bienvenido!
        </h1>

        {/* Espera: siempre montada, para que la camara no se reinicie entre escaneos. */}
        {camara ? <CamaraKiosco onCodigo={alEscanear} /> : <IlustracionQr />}

        <p className="font-bold mt-[2.5vh]" style={{ fontSize: 'clamp(1.2rem, min(2.8vw, 4.2vh), 2.6rem)', lineHeight: 1.1 }}>
          {camara ? 'Muestra tu código QR a la cámara' : 'Acerca tu código QR al lector'}
        </p>
        <div className="mt-[1.5vh] inline-flex items-center gap-3 rounded-full bg-white/10 ring-1 ring-white/15 px-5 py-[0.8vh]" style={{ fontSize: 'clamp(0.85rem, min(1.4vw, 2.2vh), 1.25rem)' }}>
          <span className={'w-3 h-3 rounded-full ' + (procesando ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400 kiosco-halo')} />
          {procesando ? 'Leyendo tu código…' : 'Listo para registrar tu entrada'}
        </div>
      </main>

      <footer className="relative z-10 shrink-0 flex items-center justify-between gap-4 px-6 sm:px-10 pt-[1vh] pb-[2vh]">
        <FraseRotativa />
        <span className="flex items-center gap-2 text-white/35 text-sm shrink-0">
          <img src={logoNexora} alt="" className="w-5 h-5 rounded-full opacity-70" /> Nexora
        </span>
      </footer>

      {/* Resultado: encima de la espera (la camara sigue encendida debajo). */}
      {resultado && (
        <div className={`fixed inset-0 z-20 bg-gradient-to-br ${fondo} text-white flex flex-col overflow-hidden`}>
          <div className="pointer-events-none absolute inset-0 opacity-[0.08]"
            style={{ backgroundImage: 'radial-gradient(circle at 20% 15%, white 0, transparent 40%), radial-gradient(circle at 85% 90%, white 0, transparent 35%)' }} />
          {encabezado}

          <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6 sm:px-10 py-[2vh]">
            {tipo !== 'ELEGIR' && (
              <>
                <span className="kiosco-subir uppercase tracking-[0.3em] font-bold bg-black/20 rounded-full px-5 py-1 mb-[2.5vh]"
                  style={{ fontSize: 'clamp(0.75rem, min(1.3vw, 2.1vh), 1.2rem)' }}>
                  {sello.etiqueta}
                </span>
                <div className="relative kiosco-aparecer mb-[2.5vh]">
                  {resultado.fotoUrl
                    ? <img src={resultado.fotoUrl} alt="" className={'w-[min(26vh,13rem)] h-[min(26vh,13rem)] rounded-full object-cover ring-[6px] ring-white/40 shadow-2xl ' + (entro ? 'kiosco-halo' : '')} />
                    : (
                      <div className={'w-[min(22vh,11rem)] h-[min(22vh,11rem)] rounded-full bg-white/20 ring-[6px] ring-white/30 flex items-center justify-center font-black shadow-2xl ' + (entro ? 'kiosco-halo' : '')}
                        style={{ fontSize: 'clamp(3rem, 11vh, 6.5rem)' }} aria-hidden>
                        {sello.icono}
                      </div>
                    )}
                  {resultado.fotoUrl && (
                    <span className="absolute -bottom-1 -right-1 w-[min(8vh,4rem)] h-[min(8vh,4rem)] rounded-full bg-white text-slate-900 flex items-center justify-center font-black shadow-xl"
                      style={{ fontSize: 'clamp(1.2rem, 4vh, 2.2rem)' }} aria-hidden>
                      {sello.icono}
                    </span>
                  )}
                </div>
                <p className="kiosco-subir font-black drop-shadow-sm" style={TXT_TITULO}>{resultado.titulo}</p>
                {resultado.mensaje && <p className="kiosco-subir mt-[2vh] font-semibold max-w-6xl text-white/95" style={TXT_MENSAJE}>{resultado.mensaje}</p>}
                {resultado.indicacion && (
                  <p className="kiosco-subir mt-[3vh] max-w-5xl rounded-3xl px-8 py-[1.8vh] font-bold shadow-lg bg-black/25 ring-1 ring-white/20"
                    style={TXT_INDICACION}>
                    {resultado.indicacion}
                  </p>
                )}
              </>
            )}

            {tipo === 'ELEGIR' && (
              <div className="w-full max-w-5xl kiosco-subir">
                <p className="font-black" style={TXT_TITULO}>{resultado.titulo}</p>
                <p className="mt-[1.5vh] mb-[3vh] font-semibold text-white/85" style={TXT_MENSAJE}>{resultado.mensaje}</p>
                <div className="grid gap-[2vh] sm:grid-cols-2">
                  {resultado.opciones.map((o, i) => (
                    <button key={`${o.claseId ?? 'l' + o.disciplinaId}-${o.membresiaId}-${i}`} type="button" disabled={procesando}
                      onClick={() => elegir(o)}
                      className="group relative overflow-hidden rounded-3xl bg-white text-slate-900 pl-8 pr-6 py-[2.2vh] text-left shadow-[0_20px_60px_-15px_rgb(var(--brand-500)/0.6)] active:scale-[0.98] transition-transform disabled:opacity-50">
                      <span className="absolute left-0 top-0 bottom-0 w-2 bg-brand-500" />
                      <span className="absolute top-5 right-6 w-11 h-11 rounded-full bg-brand-50 text-brand-700 font-black flex items-center justify-center text-xl">{i + 1}</span>
                      <span className="block font-extrabold pr-14" style={{ fontSize: 'clamp(1.3rem, min(2.8vw, 4.4vh), 2.6rem)' }}>{o.titulo}</span>
                      <span className="block mt-1 text-slate-600" style={{ fontSize: 'clamp(1rem, min(1.8vw, 2.8vh), 1.6rem)' }}>{o.detalle}</span>
                      {o.membresia && <span className="inline-block mt-2 rounded-full bg-brand-50 text-brand-700 font-semibold px-3 py-0.5" style={{ fontSize: 'clamp(0.8rem, min(1.4vw, 2.2vh), 1.2rem)' }}>{o.membresia}</span>}
                    </button>
                  ))}
                </div>
                <button type="button" className="mt-[3vh] rounded-full bg-white/10 ring-1 ring-white/20 px-8 py-[1.2vh] text-xl font-semibold hover:bg-white/15"
                  onClick={() => { clearTimeout(timerRef.current); setResultado(null); }}>
                  Cancelar
                </button>
              </div>
            )}
          </div>

          {/* Cuanto falta para volver a la pantalla de espera. */}
          <div className="relative h-2 shrink-0 bg-black/20">
            <div key={vez} className="kiosco-progreso absolute inset-0 bg-white/70" style={{ animationDuration: `${DURACION_MS[tipo] || 6000}ms` }} />
          </div>
        </div>
      )}

      {menu && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-30" onClick={() => setMenu(false)}>
          <div className="bg-white text-slate-900 rounded-3xl p-8 w-full max-w-md space-y-4 text-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <LogoCentro src={logo} nombre={centro} tam="w-12 h-12" />
              <p className="font-bold text-2xl">{info?.dispositivoNombre}</p>
            </div>
            <button type="button" className="w-full rounded-2xl bg-slate-100 py-4"
              onClick={() => { document.documentElement.requestFullscreen?.().catch(() => {}); setMenu(false); }}>
              Pantalla completa
            </button>
            <button type="button" className="w-full rounded-2xl bg-red-50 text-red-700 py-4"
              onClick={() => { if (window.confirm('¿Desvincular esta pantalla? Habrá que pedir un código nuevo.')) desvincular(); }}>
              Desvincular este dispositivo
            </button>
            <button type="button" className="w-full rounded-2xl py-3 text-slate-500" onClick={() => setMenu(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}
