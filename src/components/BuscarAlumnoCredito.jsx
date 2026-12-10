import { useEffect, useState } from 'react';
import * as creditosApi from '../api/creditos';
import { useNotify } from '../context/NotifyContext.jsx';
import PhoneInput from './PhoneInput.jsx';
import { tx } from '../i18n';

const fechaCorta = (f) => (f ? f.split('-').reverse().join('/') : null);

/**
 * Alumno que no trae su QR: se busca con su nombre Y su telefono completo, y quien cobra compara su
 * identificacion oficial con los datos y marca la casilla. Hasta entonces no se muestra su deuda.
 * Con alumnoFijo (cobrar una membresia) el nombre ya esta puesto: solo se captura el telefono.
 */
export default function BuscarAlumnoCredito({ onIdentificado, onCancelar, alumnoFijo }) {
  const { notify } = useNotify();
  const [nombre, setNombre] = useState(alumnoFijo?.nombre || '');
  const [telefono, setTelefono] = useState('');
  const [resultados, setResultados] = useState(null); // null = aun no busca
  const [alumno, setAlumno] = useState(null);
  const [validada, setValidada] = useState(false);
  const [cargando, setCargando] = useState(false);
  const numero = telefono.replace(/^\+\d{1,3}\s*/, '');
  const listo = nombre.trim().length >= 3 && numero.length >= (/^\+(52|1)\s/.test(telefono) ? 10 : 7);

  useEffect(() => {
    setResultados(null);
    if (!listo) return undefined;
    let vigente = true;
    const t = setTimeout(() => {
      creditosApi.buscarAlumnosCredito(nombre.trim(), telefono)
        .then(({ data }) => { if (vigente) setResultados(alumnoFijo ? data.data.filter((a) => a.alumnoId === alumnoFijo.id) : data.data); })
        .catch((err) => { if (vigente) { setResultados([]); notify(err.response?.data?.message || tx('No se pudo buscar'), 'error'); } });
    }, 300);
    return () => { vigente = false; clearTimeout(t); };
  }, [nombre, telefono]); // eslint-disable-line react-hooks/exhaustive-deps

  async function continuar() {
    setCargando(true);
    try {
      const { data } = await creditosApi.getCuentaPorAlumno(alumno.alumnoId);
      onIdentificado(data.data);
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo cargar la cuenta'), 'error');
      setCargando(false);
    }
  }

  const foto = (a, tam) => (a.fotoUrl
    ? <img src={a.fotoUrl} alt={tx('Foto de {0}', a.nombre)} className={tam + ' rounded-lg object-cover shrink-0'} />
    : <div className={tam + ' rounded-lg bg-brand-100 text-brand-700 flex items-center justify-center font-bold shrink-0'}>{a.nombre.slice(0, 1)}</div>);

  if (alumno) {
    return (
      <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 space-y-3">
        <p className="text-sm font-bold text-amber-900">🪪 {alumno.menorDeEdad ? tx('Es menor de edad: pide la identificación de su padre o tutor') : tx('Pide su identificación oficial')}</p>
        <p className="text-xs text-amber-900">{alumno.menorDeEdad ? tx('Compara el nombre del padre o tutor en su identificación (INE, pasaporte o licencia) con el de abajo.') : tx('Compara el nombre, la foto y los datos de la identificación (INE, pasaporte o licencia) con los de abajo.')}</p>
        <div className="flex gap-3 bg-white rounded-lg p-3">
          {foto(alumno, 'w-20 h-20 text-2xl')}
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-gray-900">{alumno.nombre}</p>
            {alumno.menorDeEdad && <p className="text-gray-900">{tx('Padre o tutor')}: <strong>{alumno.tutorNombre}</strong></p>}
            {alumno.menorDeEdad && alumno.tutorFechaNacimiento && <p className="text-gray-600">{tx('Padre o tutor nació el {0}', fechaCorta(alumno.tutorFechaNacimiento))}</p>}
            {alumno.fechaNacimiento && <p className="text-gray-600">{alumno.menorDeEdad ? tx('Alumno nació el {0}', fechaCorta(alumno.fechaNacimiento)) : tx('Nació el {0}', fechaCorta(alumno.fechaNacimiento))}</p>}
            {alumno.telefono && <p className="text-gray-600">{tx('Tel.')} {alumno.telefono}</p>}
            {!alumno.fotoUrl && <p className="text-xs text-amber-800 mt-1">{tx('No tiene foto registrada.')}</p>}
          </div>
        </div>
        <label className="flex items-start gap-2 text-sm text-gray-800 cursor-pointer">
          <input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0" checked={validada} onChange={(e) => setValidada(e.target.checked)} />
          <span>{alumno.menorDeEdad ? tx('Revisé la identificación oficial y') : tx('Revisé su identificación oficial y')} <strong>{alumno.menorDeEdad ? tx('sí es {0}, padre o tutor de {1}', alumno.tutorNombre, alumno.nombre) : tx('sí es {0}', alumno.nombre)}</strong></span>
        </label>
        <button type="button" className="btn-primary w-full" disabled={!validada || cargando} onClick={continuar}>
          {cargando ? tx('Cargando...') : tx('Continuar')}
        </button>
        <button type="button" className="btn-secondary w-full text-sm" onClick={() => { setAlumno(null); setValidada(false); }}>{alumnoFijo ? tx('Regresar') : tx('No es, buscar a otro')}</button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border-2 border-dashed border-brand-300 bg-brand-50/50 p-3 space-y-2">
      <p className="text-sm font-semibold text-gray-800">{tx('Buscar al alumno sin QR')}</p>
      <p className="text-xs text-gray-500">{tx('Después deberás validar su identificación oficial.')}</p>
      <label className="block text-xs font-medium text-gray-600">{tx('Nombre')} *</label>
      <input className="input" autoFocus={!alumnoFijo} disabled={!!alumnoFijo} maxLength={150} aria-label={tx('Nombre del alumno')} value={nombre}
        onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
      <label className="block text-xs font-medium text-gray-600">{tx('Teléfono')} *</label>
      <div onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}>
        <PhoneInput value={telefono} onChange={setTelefono} />
      </div>
      {!listo && <p className="text-xs text-gray-500">{tx('Captura su nombre y los 10 números de su teléfono. Los dos deben coincidir con su registro.')}</p>}
      {resultados?.map((a) => (
        <button key={a.alumnoId} type="button" onClick={() => setAlumno(a)}
          className="w-full flex items-center gap-3 text-left bg-white border border-gray-200 rounded-lg px-3 py-2 hover:bg-brand-50">
          {foto(a, 'w-9 h-9')}
          <span className="min-w-0">
            <span className="block text-sm font-medium text-gray-900 truncate">{a.nombre}</span>
            <span className="block text-xs text-gray-500">{a.telefono || tx('Sin teléfono')}</span>
          </span>
        </button>
      ))}
      {resultados?.length === 0 && <p className="text-sm text-gray-500 text-center py-2">{tx('El nombre y el teléfono no coinciden con ningún alumno. Revisa los datos o que su teléfono esté registrado.')}</p>}
      <button type="button" className="btn-secondary w-full text-sm" onClick={onCancelar}>{tx('Regresar a escanear el QR')}</button>
    </div>
  );
}
