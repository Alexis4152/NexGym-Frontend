import { useState } from 'react';
import * as asistenciasApi from '../api/asistencias';
import { useNotify } from '../context/NotifyContext.jsx';
import { hhmm } from '../utils/dias.js';
import Modal from './Modal.jsx';

/**
 * Anular una asistencia de hoy (motivo obligatorio). `asistencia` necesita id, alumnoNombre y,
 * si se tienen, disciplinaNombre, hora y avisoInicioMembresia (si esa asistencia arranco la
 * membresia, se avisa ANTES que su inicio no se revierte).
 */
export default function AnularAsistenciaModal({ asistencia, onClose, onAnulada }) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { notify } = useNotify();

  async function confirmar(e) {
    e.preventDefault();
    setEnviando(true);
    try {
      const { data } = await asistenciasApi.anularAsistencia(asistencia.id, motivo);
      // Si esa asistencia arranco la membresia, el mensaje del backend avisa que su inicio no se revierte.
      const conAviso = data.message && data.message !== 'Asistencia anulada';
      notify(conAviso ? data.message : `Asistencia de ${asistencia.alumnoNombre} anulada`, conAviso ? 'warning' : 'success');
      onAnulada?.();
      onClose();
    } catch (err) {
      notify(err.response?.data?.message || 'No se pudo anular la asistencia', 'error');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal title="Anular asistencia" onClose={onClose}>
      <form onSubmit={confirmar} className="space-y-3">
        <p className="text-sm text-gray-600">
          Se anulará la asistencia de <strong>{asistencia.alumnoNombre}</strong>
          {asistencia.disciplinaNombre ? ` a ${asistencia.disciplinaNombre}` : ''}
          {asistencia.hora ? ` de las ${hhmm(asistencia.hora)}` : ''}.
          Si su membresía es por clases se le devuelve la clase, y si el lugar se apartó al registrarla
          (solo por hoy o nuevo horario fijo) se libera.
        </p>
        {asistencia.avisoInicioMembresia && (
          <p className="text-sm rounded-lg bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2">
            ⚠️ {asistencia.avisoInicioMembresia}
          </p>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Motivo</label>
          <textarea className="input" rows={2} maxLength={300} required autoFocus value={motivo}
            placeholder="Ej. se registró al alumno equivocado" onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-danger" disabled={!motivo.trim() || enviando}>Sí, anular</button>
        </div>
      </form>
    </Modal>
  );
}
