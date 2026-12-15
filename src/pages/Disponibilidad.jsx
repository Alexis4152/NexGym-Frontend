import { useEffect, useMemo, useState } from 'react';
import * as clasesApi from '../api/clases';
import Pagination from '../components/Pagination.jsx';

const DIA_LABEL = {
  LUNES: 'Lunes', MARTES: 'Martes', MIERCOLES: 'Miercoles', JUEVES: 'Jueves',
  VIERNES: 'Viernes', SABADO: 'Sabado', DOMINGO: 'Domingo',
};
const DIAS = Object.keys(DIA_LABEL);

export default function Disponibilidad() {
  const [clases, setClases] = useState([]);
  const [sucursal, setSucursal] = useState('');
  const [disciplina, setDisciplina] = useState('');
  const [dia, setDia] = useState('');
  const [soloConCupo, setSoloConCupo] = useState(false);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);

  useEffect(() => {
    clasesApi.getDisponibilidadClases().then(({ data }) => setClases(data.data));
  }, []);

  const sucursalesDisponibles = useMemo(
    () => [...new Set(clases.map((c) => c.sucursalNombre))].sort(),
    [clases]
  );
  const disciplinasDisponibles = useMemo(
    () => [...new Set(clases.map((c) => c.disciplinaNombre))].sort(),
    [clases]
  );
  const filtradas = clases.filter((c) => {
    if (sucursal && c.sucursalNombre !== sucursal) return false;
    if (disciplina && c.disciplinaNombre !== disciplina) return false;
    if (dia && c.diaSemana !== dia) return false;
    if (soloConCupo && !(c.cupoDisponible > 0)) return false;
    return true;
  });
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / size));
  const pagina = Math.min(page, totalPaginas - 1);
  const clasesPagina = filtradas.slice(pagina * size, pagina * size + size);
  const hayFiltros = sucursal || disciplina || dia || soloConCupo;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-800">Disponibilidad de clases</h1>
        <p className="text-sm text-gray-500 mt-1">
          Cupo de todas las sucursales del centro, para cuando la tuya este llena y quieras
          decirle al cliente donde mas hay lugar. No incluye instructor ni lista de alumnos.
        </p>
      </div>

      {sucursalesDisponibles.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            className={'px-3 py-1.5 rounded-full text-xs font-medium border ' + (!sucursal ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
            onClick={() => { setPage(0); setSucursal(''); }}
          >
            Todas
          </button>
          {sucursalesDisponibles.map((s) => (
            <button
              type="button"
              key={s}
              className={'px-3 py-1.5 rounded-full text-xs font-medium border ' + (sucursal === s ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50')}
              onClick={() => { setPage(0); setSucursal(s); }}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Disciplina</label>
          <select className="input w-48" value={disciplina} onChange={(e) => { setPage(0); setDisciplina(e.target.value); }}>
            <option value="">Todas</option>
            {disciplinasDisponibles.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Día</label>
          <select className="input w-40" value={dia} onChange={(e) => { setPage(0); setDia(e.target.value); }}>
            <option value="">Todos</option>
            {DIAS.map((d) => <option key={d} value={d}>{DIA_LABEL[d]}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600 pb-2">
          <input type="checkbox" checked={soloConCupo} onChange={(e) => { setPage(0); setSoloConCupo(e.target.checked); }} />
          Solo con cupo
        </label>
        {hayFiltros && (
          <button type="button" className="btn-secondary text-sm"
            onClick={() => { setPage(0); setSucursal(''); setDisciplina(''); setDia(''); setSoloConCupo(false); }}>
            Limpiar filtros
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="py-2">Sucursal</th>
              <th>Disciplina</th>
              <th>Dia</th>
              <th>Horario</th>
              <th>Cupo</th>
              <th>Disponible</th>
            </tr>
          </thead>
          <tbody>
            {clasesPagina.map((c) => (
              <tr key={c.id} className="border-b border-gray-50">
                <td className="py-2 font-medium text-gray-800">{c.sucursalNombre}</td>
                <td className="text-gray-600">{c.disciplinaNombre}</td>
                <td className="text-gray-600">{DIA_LABEL[c.diaSemana] || c.diaSemana}</td>
                <td className="text-gray-500">{c.horaInicio.slice(0, 5)}–{c.horaFin.slice(0, 5)}</td>
                <td className="text-gray-500">{c.reservados} / {c.capacidadMaxima}</td>
                <td>
                  <span className={'px-2 py-0.5 rounded-full text-xs font-medium ' + (c.cupoDisponible > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                    {c.cupoDisponible > 0 ? `${c.cupoDisponible} lugares` : 'Lleno'}
                  </span>
                </td>
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">{hayFiltros ? 'Ninguna clase coincide con el filtro' : 'Sin clases activas'}</td></tr>
            )}
          </tbody>
        </table>
        <Pagination
          page={pagina} totalPages={totalPaginas} onChange={setPage}
          size={size} onSizeChange={(n) => { setPage(0); setSize(n); }} totalElements={filtradas.length}
        />
      </div>
    </div>
  );
}
