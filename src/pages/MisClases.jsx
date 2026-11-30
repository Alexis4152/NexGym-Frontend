import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as publicApi from '../api/public';
import { useNotify } from '../context/NotifyContext.jsx';
import { applyBrandColor } from '../utils/theme';
import { confirmarAccion } from '../utils/confirmaciones.js';
import { hhmm, nombreDia } from '../utils/dias.js';

const FECHA_LARGA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
// 'YYYY-MM-DD' a mediodia local, para que la zona horaria no lo mueva de dia.
const fechaLarga = (iso) => FECHA_LARGA.format(new Date(`${iso}T12:00:00`));

/**
 * Enlace personal del alumno (/mis-clases/:token), sin cuenta: sus horarios fijos con sus
 * proximas fechas y sus reservas. Desde aqui avisa que no ira (su lugar queda libre para otro
 * alumno) o cancela una reserva. El token del enlace es la unica credencial.
 */
export default function MisClases() {
  const { token } = useParams();
  const { notify, confirmDialog } = useNotify();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [avisando, setAvisando] = useState(null); // { inscripcionId, fecha, motivo }
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    publicApi.getMisClases(token)
      .then(({ data: r }) => {
        setData(r.data);
        if (r.data.colorPrimario) applyBrandColor(r.data.colorPrimario);
      })
      .catch((err) => setError(err.response?.data?.message || 'No se pudo cargar tu información.'));
  }, [token]);

  async function ejecutar(accion) {
    setEnviando(true);
    try {
      const { data: r } = await accion();
      setData(r.data);
      notify(r.message, 'success');
      setAvisando(null);
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo completar, intenta de nuevo', 'error');
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarAviso(e) {
    e.preventDefault();
    await ejecutar(() => publicApi.avisarNoAsistire(token, avisando));
  }

  async function siempreSiVoy(h, f) {
    if (!(await confirmarAccion(confirmDialog, `¿Siempre sí vas a ${h.disciplinaNombre} el ${fechaLarga(f.fecha)}? Recuperas tu lugar si todavía está libre.`,
      { title: 'Siempre sí voy', confirmLabel: 'Sí, voy' }))) return;
    await ejecutar(() => publicApi.quitarAvisoNoAsistire(token, f.avisoId));
  }

  async function cancelarReserva(r) {
    if (!(await confirmarAccion(confirmDialog, `¿Cancelar tu reserva de ${r.disciplinaNombre} del ${fechaLarga(r.fecha)}? Tu lugar quedará libre para alguien más.`,
      { title: 'Cancelar reserva', confirmLabel: 'Sí, cancelar', danger: true }))) return;
    await ejecutar(() => publicApi.cancelarMiReserva(token, r.reservaId));
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="card w-full max-w-md text-center">
          <p className="text-red-700 text-sm">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) return <div className="min-h-screen flex items-center justify-center text-sm text-gray-400">Cargando...</div>;

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-6">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="flex items-center gap-3">
          {data.centroLogoUrl && <img src={data.centroLogoUrl} alt="" className="w-12 h-12 rounded-full object-cover border border-gray-200 bg-white" />}
          <div>
            <p className="text-xs text-gray-500">{data.centroNombre}</p>
            <h1 className="text-lg font-bold text-gray-800">Hola {data.alumnoNombre}, estas son tus clases</h1>
          </div>
        </div>
        <p className="text-sm text-gray-600">
          Si no vas a poder ir, avísanos aquí: tu lugar queda libre para otro alumno y no se te cuenta falta.
        </p>

        <div className="card">
          <h2 className="font-semibold text-gray-800 mb-3">Mis horarios fijos</h2>
          {data.horarios.length === 0 ? (
            <p className="text-sm text-gray-400">No tienes horarios fijos. Pregunta en recepción para apartar tu lugar en una clase.</p>
          ) : (
            <div className="space-y-4">
              {data.horarios.map((h) => (
                <div key={h.inscripcionId}>
                  <p className="font-medium text-gray-800">
                    {h.disciplinaNombre} · <span className="capitalize">{nombreDia(h.diaSemana)}</span> {hhmm(h.horaInicio)}–{hhmm(h.horaFin)}
                  </p>
                  <p className="text-xs text-gray-500 mb-2">{h.sucursalNombre}</p>
                  {!h.lugarApartado && (
                    <p className="text-xs text-amber-700 mb-2">Tu membresía ya no cubre esta clase: renuévala en recepción para conservar tu lugar.</p>
                  )}
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
                    {h.fechas.map((f) => (
                      <li key={f.fecha} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
                        <span className={'capitalize ' + (f.avisoId ? 'text-gray-400 line-through' : 'text-gray-700')}>{fechaLarga(f.fecha)}</span>
                        {f.avisoId ? (
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="badge bg-sky-50 text-sky-700">Avisaste que no vas</span>
                            <button type="button" className="text-xs text-brand-600 hover:underline" disabled={enviando} onClick={() => siempreSiVoy(h, f)}>
                              Siempre sí voy
                            </button>
                          </span>
                        ) : f.puedeAvisar ? (
                          <button type="button" className="text-xs text-red-600 hover:underline shrink-0" disabled={enviando}
                            onClick={() => setAvisando({ inscripcionId: h.inscripcionId, fecha: f.fecha, motivo: '', clase: h.disciplinaNombre })}>
                            No podré ir
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400 shrink-0">{f.nota}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {data.reservas.length > 0 && (
          <div className="card">
            <h2 className="font-semibold text-gray-800 mb-3">Mis reservas</h2>
            <ul className="divide-y divide-gray-100">
              {data.reservas.map((r) => (
                <li key={r.reservaId} className="py-2 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="text-gray-800">{r.disciplinaNombre} · {hhmm(r.horaInicio)}</p>
                    <p className="text-xs text-gray-500 capitalize">{fechaLarga(r.fecha)} · {r.sucursalNombre}</p>
                  </div>
                  {r.cancelable ? (
                    <button type="button" className="text-xs text-red-600 hover:underline shrink-0" disabled={enviando} onClick={() => cancelarReserva(r)}>
                      Cancelar reserva
                    </button>
                  ) : (
                    <span className="text-xs text-gray-400 shrink-0">La clase ya empezó</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-gray-400 text-center">Este enlace es personal: no lo compartas.</p>
      </div>

      {avisando && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/40 p-4" onMouseDown={() => setAvisando(null)}>
          <form className="card w-full max-w-md space-y-3" onMouseDown={(e) => e.stopPropagation()} onSubmit={confirmarAviso}>
            <h2 className="font-semibold text-gray-800">No podré ir</h2>
            <p className="text-sm text-gray-600">
              <span className="capitalize">{avisando.clase}</span> · <span className="capitalize">{fechaLarga(avisando.fecha)}</span>.
              Tu lugar de ese día quedará libre para otro alumno. Si cambias de opinión, puedes volver a tomarlo mientras siga libre.
            </p>
            <input className="input" maxLength={300} placeholder="Motivo (opcional)" value={avisando.motivo}
              onChange={(e) => setAvisando((p) => ({ ...p, motivo: e.target.value }))} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAvisando(null)}>Regresar</button>
              <button type="submit" className="btn-primary" disabled={enviando}>Avisar que no iré</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
