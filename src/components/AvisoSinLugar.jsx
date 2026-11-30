import { hhmm, nombreDia } from '../utils/dias.js';

/**
 * Pregunta de recepcion/entrenador cuando el alumno entra a una clase en la que no tiene lugar
 * apartado (sin horario fijo ni reserva) y hay cupo: ¿se queda con ese horario o solo hoy?
 */
export default function AvisoSinLugar({ alumnoNombre, opcion, registrando, onSiempre, onSoloHoy, onCancelar }) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium mb-1">{alumnoNombre} no tiene un lugar apartado en esta clase.</p>
      <p className="mb-3">
        Las clases están sujetas a disponibilidad: hoy quedan <strong>{opcion.lugaresDisponibles}</strong> de {opcion.capacidad} lugares.
        Coméntale que es mejor inscribirse a un horario fijo para asegurar su lugar y no quedarse sin cupo
        en la clase que elija. ¿Se queda con este horario o solo entra hoy?
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary text-sm px-3 py-1.5" disabled={registrando} onClick={onSiempre}>
          Inscribir siempre · cada {nombreDia(opcion.diaSemana)} {hhmm(opcion.horaInicio)}
        </button>
        <button type="button" className="btn-secondary text-sm px-3 py-1.5" disabled={registrando} onClick={onSoloHoy}>
          Solo por hoy
        </button>
        <button type="button" className="text-sm text-gray-500 hover:text-gray-700 px-2" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
