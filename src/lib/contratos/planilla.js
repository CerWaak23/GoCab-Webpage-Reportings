/**
 * Carga masiva: filas de «Planilla contratos GoCab.xlsx» (hoja Contratos) →
 * entradas de contrato. La planilla tiene una fila de grupos, la de títulos
 * ("Plan *", "RUT *"…), una de ayuda y desde ahí una fila por contrato.
 *
 * Recibe las filas como arreglos (XLSX.utils.sheet_to_json con header: 1,
 * raw: true) para no depender de dónde se lee el archivo.
 */
import {
  actaVacia, camposIniciales, camposDeAuto, garantia, montos, pesos,
  sumarMeses, ESTADO, EQUIPO, DOCS, CANON_DEFECTO,
} from './datos';
import { rentaDeAuto } from '@/lib/fleet/renta';
import { normalizarPatente } from '@/lib/patente';

/** Título de columna (sin "*", tildes ni mayúsculas) → campo. */
const COLUMNAS = {
  'plan': 'plan',
  'fecha del contrato': 'fecha',
  'fecha de inicio': 'f_inicio',
  'fecha de entrega': 'a_fecha',
  'lugar de entrega': 'a_lugar',
  'tratamiento': 'c_trat',
  'nombre completo': 'c_nombre',
  'rut': 'c_rut',
  'nacionalidad': 'c_nac',
  'estado civil': 'c_civil',
  'profesion u oficio': 'c_prof',
  'telefono': 'c_tel',
  'correo': 'c_correo',
  'direccion': 'c_dir',
  'comuna': 'c_comuna',
  'patente': 'v_patente',
  'marca': 'v_marca',
  'modelo': 'v_modelo',
  'ano': 'v_anio',
  'color': 'v_color',
  'n° de motor': 'v_motor',
  'n° de chasis': 'v_chasis',
  'vin': 'v_vin',
  'kilometraje': 'v_km',
  'energia': 'v_energia',
  'equipamiento': 'v_equip',
  'canon semanal': 'm_canon',
  'garantia': 'garantia',
  'cuota driver club': 'm_club',
  'canon mensual total': 'm_mensual',
  'texto clausula 4.1': 'clausula41',
  'sucesor: tratamiento': 's_trat',
  'sucesor: nombre': 's_nombre',
  'sucesor: rut': 's_rut',
  'acta: estado general': 'acta_e',
  'acta: equipamiento': 'acta_q',
  'acta: documentos': 'acta_d',
  'acta: observaciones': 'acta_obs',
};

const normal = (s) => String(s ?? '').replace(/\*/g, '').trim().toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');

/** Las dos filas de ejemplo que trae la planilla: se ignoran si no las borraron. */
const EJEMPLOS = new Set(['juan andres perez soto', 'maria jose rojas diaz']);

/** Celda de fecha: número de serie de Excel, Date, "dd-mm-aaaa" o "aaaa-mm-dd" → "aaaa-mm-dd". */
export function fechaCelda(v) {
  if (v === null || v === undefined || v === '') return '';
  const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  if (v instanceof Date) return Number.isNaN(+v) ? '' : iso(new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())));
  if (typeof v === 'number') return iso(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5));
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return s; // queda tal cual y el validador avisa que no es una fecha
}

function leerPlan(v) {
  const s = normal(v);
  if (/flexi/.test(s)) return 'flexi';
  if (/drive|dto|own/.test(s)) return 'dto';
  return s || '';
}

/** Busca la fila de títulos: la que tiene "Plan" y "RUT". */
export function filaTitulos(filas) {
  return filas.findIndex((f) => Array.isArray(f) && f.some((c) => normal(c) === 'plan') && f.some((c) => normal(c) === 'rut'));
}

/**
 * Filas de la planilla → [{ fila, entrada, avisos }]. `autos` es el Map
 * patente normalizada → fila de la tabla autos, para completar el vehículo.
 * La fila es la de Excel (1, 2, 3…), para que Paula la encuentre.
 */
export function leerPlanilla(filas, autos = new Map()) {
  const t = filaTitulos(filas);
  if (t < 0) throw new Error('No encontré la fila de títulos (Plan, RUT…). Usa la plantilla de GoBills.');
  const titulos = filas[t].map((c) => COLUMNAS[normal(c)] || null);
  const salida = [];
  for (let i = t + 1; i < filas.length; i++) {
    const f = filas[i] || [];
    const r = {};
    titulos.forEach((k, j) => { if (k && f[j] !== undefined && f[j] !== null && String(f[j]).trim() !== '') r[k] = f[j]; });
    if (!Object.keys(r).length) continue;
    // La fila de ayuda ("Obligatorio. Flexi-Rental o Drive-to-Own") no es un contrato
    if (/^obligatorio/i.test(String(r.plan || ''))) continue;
    if (EJEMPLOS.has(normal(r.c_nombre))) continue;
    salida.push({ fila: i + 1, ...entradaDesdeFila(r, autos) });
  }
  return salida;
}

/** Una fila ya leída por título → entrada de contrato y avisos (lo que se completó solo). */
export function entradaDesdeFila(r, autos = new Map()) {
  const avisos = [];
  const plan = leerPlan(r.plan);
  const fecha = fechaCelda(r.fecha);
  const campos = camposIniciales(fecha);
  for (const k of ['f_inicio', 'a_fecha']) if (r[k] !== undefined) campos[k] = fechaCelda(r[k]);
  if (!r.f_inicio) campos.f_inicio = fecha;
  if (!r.a_fecha) campos.a_fecha = fecha;
  campos.f_termino = sumarMeses(campos.f_inicio, 36);

  const auto = autos.get(normalizarPatente(r.v_patente));
  if (r.v_patente && !auto) avisos.push('La patente no está en la base de autos: el vehículo sale solo con lo que trae la planilla');
  Object.assign(campos, camposDeAuto(auto));

  for (const [k, v] of Object.entries(r)) {
    if (['plan', 'fecha', 'f_inicio', 'a_fecha', 'garantia'].includes(k) || k.startsWith('acta_')) continue;
    campos[k] = typeof v === 'number' && k.startsWith('m_') ? pesos(v) : String(v).trim();
  }
  if (!campos.v_chasis && campos.v_vin) campos.v_chasis = campos.v_vin;

  // Canon: el de la planilla, o el de la marca del auto, o el general
  if (!r.m_canon) {
    const renta = rentaDeAuto(campos.v_marca, campos.v_modelo);
    campos.m_canon = pesos(renta ? renta.monto : CANON_DEFECTO);
  }
  if (plan === 'flexi') {
    const g = normal(r.garantia);
    if (/contado/.test(g)) Object.assign(campos, garantia('contado'));
    else if (/credito/.test(g) || !g) Object.assign(campos, garantia('credito'));
    if (!g) avisos.push('Sin modo de garantía: se usó «a crédito»');
  }
  campos.m_inicial = pesos(montos(plan, campos).inicial);

  const acta = actaVacia();
  if (/bueno/.test(normal(r.acta_e))) acta.e = ESTADO.map(() => 'Bueno');
  if (/todo si|^si$/.test(normal(r.acta_q))) acta.q = EQUIPO.map(() => 'Sí');
  if (/vigente/.test(normal(r.acta_d))) acta.d = DOCS.map(() => 'Sí');
  if (r.acta_obs) acta.obs = String(r.acta_obs).trim();

  return { entrada: { plan, campos, acta }, avisos };
}

