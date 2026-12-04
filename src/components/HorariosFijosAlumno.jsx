import { useEffect, useState } from 'react';
import * as horariosApi from '../api/inscripcionesClase';
import { useNotify } from '../context/NotifyContext.jsx';
import { confirmarAccion } from '../utils/confirmaciones.js';
import { hhmm, nombreDia, proximasFechas } from '../utils/dias.js';
import Modal from './Modal.jsx';
import { tx } from '../i18n';

/**
 * Horarios fijos del alumno: clases en las que tiene su lugar apartado todas las semanas. Sin
 * horario fijo (o reserva), al pasar lista solo entra si queda cupo en la clase. Si avisa que
 * no vendra un dia, su lugar de ese dia queda libre; si no avisa y no pasa lista, es falta.
 */
export default function HorariosFijosAlumno({ alumnoId, alumnoNombre, telefono, puedeEditar }) {
  const [horarios, setHorarios] = useState([]);
  const [enlace, setEnlace] = useState(null);
  const [ausencias, setAusencias] = useState([]);
  const [clases, setClases] = useState(null); // modal "Inscribir a horario" abierto
  const [aviso, setAviso] = useState(null); // { horario, fecha, motivo }
  const [guardando, setGuardando] = useState(false);
  const { notify, confirmDialog } = useNotify();

  useEffect(() => { cargar(); }, [alumnoId]); // eslint-disable-line react-hooks/exhaustive-deps

  function cargar() {
    horariosApi.listHorariosFijos(alumnoId).then(({ data }) => setHorarios(data.data));
    horariosApi.listAusenciasHorarioFijo(alumnoId).then(({ data }) => setAusencias(data.data));
    horariosApi.getEnlaceMisClases(alumnoId).then(({ data }) => setEnlace(data.data)).catch(() => setEnlace(null));
  }

  const mensajeEnlace = () => tx('Hola {0}, en este enlace ves tus clases y puedes avisar si no vas a ir para liberar tu lugar: {1}', alumnoNombre?.split(' ')[0] || '', enlace);

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(enlace);
      notify(tx('Enlace copiado'), 'success');
    } catch {
      notify(tx('No se pudo copiar; selecciona el enlace y cópialo a mano'), 'error');
    }
  }

  function enviarWhatsApp() {
    // wa.me necesita lada de pais: un numero de 10 digitos se toma como de Mexico (+52).
    const digitos = (telefono || '').replace(/\D/g, '');
    const numero = digitos.length === 10 ? `52${digitos}` : digitos;
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensajeEnlace())}`, '_blank', 'noopener');
  }

  async function regenerarEnlace() {
    if (!(await confirmarAccion(confirmDialog, tx('Se creará un enlace nuevo y el anterior dejará de funcionar. Úsalo si el enlace se compartió por error.'),
      { title: tx('Regenerar enlace'), confirmLabel: tx('Sí, regenerar'), danger: true }))) return;
    try {
      const { data } = await horariosApi.regenerarEnlaceMisClases(alumnoId);
      setEnlace(data.data);
      notify(data.message, 'success');
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo regenerar el enlace'), 'error');
    }
  }

  function abrirInscribir() {
    horariosApi.listClasesParaHorarioFijo(alumnoId)
      .then(({ data }) => setClases(data.data))
      .catch((err) => notify(err.response?.data?.message || tx('No se pudieron cargar las clases'), 'error'));
  }

  async function inscribir(c) {
    const texto = tx('{0} cada {1} {2}–{3}', c.disciplinaNombre, nombreDia(c.diaSemana), hhmm(c.horaInicio), hhmm(c.horaFin));
    if (!(await confirmarAccion(confirmDialog, tx('¿Inscribir al alumno en {0}? Tendrá su lugar apartado todas las semanas.', texto),
      { title: tx('Confirmar horario fijo'), confirmLabel: tx('Sí, inscribir') }))) return;
    setGuardando(true);
    try {
      await horariosApi.crearHorarioFijo(alumnoId, c.claseId);
      notify(tx('Horario fijo registrado: {0}', texto), 'success');
      setClases(null);
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo registrar el horario'), 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function darDeBaja(h) {
    const texto = tx('{0} de los {1} {2}', h.disciplinaNombre, nombreDia(h.diaSemana), hhmm(h.horaInicio));
    if (!(await confirmarAccion(confirmDialog, tx('¿Dar de baja el horario {0}? Su lugar quedará libre para otros alumnos.', texto),
      { title: tx('Dar de baja horario'), confirmLabel: tx('Sí, dar de baja'), danger: true }))) return;
    try {
      await horariosApi.cancelarHorarioFijo(h.id);
      notify(tx('Horario dado de baja'), 'success');
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo dar de baja el horario'), 'error');
    }
  }

  async function guardarAviso(e) {
    e.preventDefault();
    setGuardando(true);
    try {
      const { data } = await horariosApi.avisarAusencia(aviso.horario.id, aviso.fecha, aviso.motivo);
      notify(data.message, 'success');
      setAviso(null);
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo registrar el aviso'), 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function quitarAviso(a) {
    if (!(await confirmarAccion(confirmDialog, tx('¿Quitar el aviso del {0}? Volverá a ocupar su lugar en {1} ese día (si sigue libre).', a.fecha, a.disciplinaNombre),
      { title: tx('Quitar aviso'), confirmLabel: tx('Sí, quitar') }))) return;
    try {
      const { data } = await horariosApi.quitarAvisoAusencia(a.id);
      notify(data.message, 'success');
      cargar();
    } catch (err) {
      notify(err.response?.data?.message || tx('No se pudo quitar el aviso'), 'error');
    }
  }

  const avisosYaHechos = (h) => new Set(ausencias.filter((a) => a.inscripcionId === h.id).map((a) => a.fecha));

  return (
    <div className="card mb-6">
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-semibold text-gray-800">{tx('Horarios fijos')}</h2>
        {puedeEditar && (
          <button type="button" className="text-xs text-brand-600 hover:underline" onClick={abrirInscribir}>
            {tx('Inscribir a un horario')}
          </button>
        )}
      </div>
      <p className="text-xs text-gray-400 mb-3">
        {tx('Clases en las que tiene su lugar apartado cada semana. Sin horario fijo, solo entra a una clase si queda cupo. Si avisa que no vendrá un día, su lugar de ese día queda libre; si no avisa y no viene, cuenta como falta.')}
      </p>
      {enlace && (
        <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs font-medium text-gray-700 mb-1">{tx('Enlace del alumno: "Mis clases"')}</p>
          <p className="text-xs text-gray-500 mb-2">
            {tx('Con este enlace el alumno ve sus horarios y reservas y avisa él mismo que no irá (sin cuenta ni contraseña). También le llega en el correo de bienvenida y en los recordatorios de clase.')}
          </p>
          <input className="input text-xs py-1 mb-2" readOnly value={enlace} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="text-xs text-brand-600 hover:underline" onClick={copiarEnlace}>{tx('Copiar')}</button>
            {telefono && <button type="button" className="text-xs text-emerald-700 hover:underline" onClick={enviarWhatsApp}>{tx('Enviar por WhatsApp')}</button>}
            {puedeEditar && <button type="button" className="text-xs text-red-600 hover:underline" onClick={regenerarEnlace}>{tx('Regenerar')}</button>}
          </div>
        </div>
      )}
      {horarios.length === 0 ? (
        <p className="text-sm text-gray-400">{tx('No tiene horarios fijos.')}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {horarios.map((h) => (
            <li key={h.id} className="py-2 flex items-center justify-between gap-3 text-sm">
              <div>
                <p className="text-gray-800">
                  {h.disciplinaNombre} · <span className="capitalize">{nombreDia(h.diaSemana)}</span> {hhmm(h.horaInicio)}–{hhmm(h.horaFin)}
                  {h.faltasUltimos30Dias > 0 && (
                    <span className="badge ml-2 bg-red-50 text-red-700">
                      {h.faltasUltimos30Dias === 1 ? tx('1 falta en 30 días') : tx('{0} faltas en 30 días', h.faltasUltimos30Dias)}
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-500">{[h.sucursalNombre, h.instructorNombre].filter(Boolean).join(' · ')}</p>
                {!h.lugarApartado && (
                  <p className="text-xs text-amber-700">{tx('Sin membresía vigente que cubra esta disciplina: su lugar no está apartado.')}</p>
                )}
              </div>
              {puedeEditar && (
                <div className="flex gap-3 shrink-0">
                  <button type="button" className="text-xs text-brand-600 hover:underline"
                    onClick={() => {
                      const ya = avisosYaHechos(h);
                      setAviso({ horario: h, fecha: proximasFechas(h.diaSemana).find((f) => !ya.has(f)) || '', motivo: '' });
                    }}>
                    {tx('Avisar que no vendrá')}
                  </button>
                  <button type="button" className="btn-danger text-xs !px-3 !py-1.5" onClick={() => darDeBaja(h)}>
                    {tx('Dar de baja')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {ausencias.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-medium text-gray-700 mb-2">{tx('Avisos y faltas (últimos 60 días y próximos)')}</h3>
          <table className="w-full text-sm">
            <tbody>
              {ausencias.map((a) => (
                <tr key={a.id} className="border-b border-gray-50">
                  <td className="py-1.5 text-gray-600">{a.fecha}</td>
                  <td className="text-gray-600">{a.disciplinaNombre} {hhmm(a.horaInicio)}</td>
                  <td>
                    <span className={'badge ' + (a.tipo === 'FALTA' ? 'bg-red-50 text-red-700' : 'bg-sky-50 text-sky-700')}>
                      {a.tipo === 'FALTA' ? tx('Falta') : tx('Avisó')}
                    </span>
                  </td>
                  <td className="text-xs text-gray-500">{a.motivo || ''}</td>
                  <td className="text-right">
                    {puedeEditar && a.quitable && (
                      <button type="button" className="text-xs text-brand-600 hover:underline" onClick={() => quitarAviso(a)}>
                        {tx('Siempre sí viene')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aviso && (
        <Modal title={tx('Avisar que no vendrá')} onClose={() => setAviso(null)}>
          <form onSubmit={guardarAviso} className="space-y-3">
            <p className="text-sm text-gray-600">
              {tx('{0} de los {1} a las {2}. Su lugar de ese día quedará libre para otros alumnos y no se le contará falta.', aviso.horario.disciplinaNombre, nombreDia(aviso.horario.diaSemana), hhmm(aviso.horario.horaInicio))}
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Fecha')}</label>
              <select className="input" required value={aviso.fecha} onChange={(e) => setAviso((p) => ({ ...p, fecha: e.target.value }))}>
                {proximasFechas(aviso.horario.diaSemana).map((f) => (
                  <option key={f} value={f} disabled={avisosYaHechos(aviso.horario).has(f)}>
                    {f}{avisosYaHechos(aviso.horario).has(f) ? ' (' + tx('ya avisó') + ')' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{tx('Motivo (opcional)')}</label>
              <input className="input" maxLength={300} value={aviso.motivo}
                onChange={(e) => setAviso((p) => ({ ...p, motivo: e.target.value }))} placeholder={tx('Ej. viaje, cita médica')} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAviso(null)}>{tx('Cancelar')}</button>
              <button type="submit" className="btn-primary" disabled={guardando || !aviso.fecha}>{tx('Registrar aviso')}</button>
            </div>
          </form>
        </Modal>
      )}

      {clases && (
        <Modal title={tx('Inscribir a un horario fijo')} onClose={() => setClases(null)} wide>
          {clases.length === 0 ? (
            <p className="text-sm text-gray-500">{tx('Ninguna clase activa está cubierta por sus membresías vigentes.')}</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {clases.map((c) => (
                <div key={c.claseId} className="py-2 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="text-gray-800">
                      {c.disciplinaNombre} · <span className="capitalize">{nombreDia(c.diaSemana)}</span> {hhmm(c.horaInicio)}–{hhmm(c.horaFin)}
                    </p>
                    <p className="text-xs text-gray-500">
                      {[c.sucursalNombre, c.instructorNombre].filter(Boolean).join(' · ')}
                      {' · '}{tx('{0} de {1} lugares libres', c.disponibles, c.capacidad)}
                    </p>
                    {c.bloqueo && <p className="text-xs text-amber-700">{c.bloqueo}</p>}
                  </div>
                  <button type="button" className="btn-primary text-sm px-3 py-1.5 shrink-0" disabled={!!c.bloqueo || guardando}
                    onClick={() => inscribir(c)}>
                    {tx('Inscribir')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
