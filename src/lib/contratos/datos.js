/**
 * Contratos de arriendo para conductores nuevos (Flexi-Rental y Drive-to-Own).
 *
 * Lógica pura, sin servidor ni navegador: la usan el formulario, la carga
 * masiva desde Excel y la ruta que llena la plantilla Word. Viene del
 * «Generador contratos GoCab.html» (v2, dic-2026): mismas reglas, mismos
 * valores por defecto y mismas etiquetas {campo} de las plantillas.
 *
 * Una entrada es { plan: 'flexi'|'dto', campos: {...}, acta: {...} }.
 */
import { formatearRut, limpiarRut } from '@/lib/rut';

export const PLANES = { flexi: 'Flexi-Rental', dto: 'Drive-to-Own' };
export const BLANCO = '[●]';
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const COMUNAS = ['Alhué', 'Buin', 'Calera de Tango', 'Cerrillos', 'Cerro Navia', 'Colina', 'Conchalí', 'Curacaví', 'El Bosque', 'El Monte', 'Estación Central', 'Huechuraba', 'Independencia', 'Isla de Maipo', 'La Cisterna', 'La Florida', 'La Granja', 'La Pintana', 'La Reina', 'Lampa', 'Las Condes', 'Lo Barnechea', 'Lo Espejo', 'Lo Prado', 'Macul', 'Maipú', 'María Pinto', 'Melipilla', 'Ñuñoa', 'Padre Hurtado', 'Paine', 'Pedro Aguirre Cerda', 'Peñaflor', 'Peñalolén', 'Pirque', 'Providencia', 'Pudahuel', 'Puente Alto', 'Quilicura', 'Quinta Normal', 'Recoleta', 'Renca', 'San Bernardo', 'San Joaquín', 'San José de Maipo', 'San Miguel', 'San Pedro', 'San Ramón', 'Santiago', 'Talagante', 'Tiltil', 'Vitacura'];
export const ESTADO = ['Carrocería exterior (abolladuras, rayados)', 'Parabrisas y vidrios', 'Espejos retrovisores', 'Luces delanteras y traseras', 'Neumáticos (estado y presión)', 'Llantas', 'Interior — tapizado y asientos', 'Interior — tablero e instrumentos', 'Interior — aire acondicionado', 'Interior — sistema de audio', 'Maletero', 'Motor (inspección visual)', 'Nivel de energía', 'Odómetro', 'Frenos (prueba básica)', 'Cinturones de seguridad', 'Airbags (testigo encendido)'];
export const EQUIPO = ['Llave / tarjeta de acceso', 'Manual del propietario', 'Rueda de repuesto', 'Gata y herramientas básicas', 'Triángulos de emergencia', 'Chaleco reflectante', 'Extintor', 'TAG (si aplica)', 'Dispositivo GPS / monitoreo GoCab', 'Documentos del vehículo (padrón, seguro, revisión técnica)'];
export const DOCS = ['Permiso de circulación', 'Revisión técnica', 'SOAP', 'Seguro de daños propios (casco)', 'Padrón / certificado de inscripción'];
export const CIVIL = ['soltero', 'soltera', 'casado', 'casada', 'divorciado', 'divorciada', 'viudo', 'viuda', 'conviviente civil'];

export const actaVacia = () => ({
  e: ESTADO.map(() => ''), eo: ESTADO.map(() => ''),
  q: EQUIPO.map(() => ''), qo: EQUIPO.map(() => ''),
  d: DOCS.map(() => ''), dv: DOCS.map(() => ''), obs: '',
});

/** Datos fijos de GoCab. Gerencia los cambia en la pestaña Configuración (tabla configuracion, clave 'contratos'). */
export const CONFIG_DEFECTO = {
  g_aten_nombre: 'Pablo Eduardo González Trujillo',
  g_aten_correo: 'pablo.gonzalez@gocab.io',
  g_cc_nombre: 'Joy Varela',
  g_cc_correo: 'joy.varela@gocab.io',
  g_rep: 'GREGORIO ALEJANDRO IZQUIERDO GONZALEZ',
  g_rep_rut: '17.089.359-K',
  g_rep_nac: 'chileno',
  g_rep_civil: '',
  g_rep_prof: '',
  g_rep_dom: 'calle Suecia N° 172',
  g_rep_comuna: 'Providencia',
  g_dir: 'Suecia 172, Providencia',
  g_correo: 'pablo.gonzalez@gocab.io',
  g_domicilio: 'Suecia 172, Providencia, Región Metropolitana',
  b_banco: 'SANTANDER',
  b_tipo: 'CORRIENTE',
  b_num: '0-000-3716160-8',
  b_correo: '',
};
export const CONFIG_CLAVES = Object.keys(CONFIG_DEFECTO);

/** Montos por defecto. El canon cambia según la marca del auto (src/lib/fleet/renta.js). */
export const CANON_DEFECTO = 242000;
export const CLUB_DEFECTO = 177000;
export const GARANTIA = {
  contado: { g_ini: 250000, g_cuota: 0, g_sem: 0 },
  credito: { g_ini: 50000, g_cuota: 25000, g_sem: 10 },
};

// ── formatos ────────────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0');
export const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const leerISO = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
export const fechaCorta = (s) => { const p = leerISO(s); return p ? `${pad(p.d)}-${pad(p.m)}-${p.y}` : ''; };
export const fechaLarga = (s) => { const p = leerISO(s); return p ? `${p.d} de ${MESES[p.m - 1]} de ${p.y}` : ''; };
export function sumarMeses(s, n) {
  const p = leerISO(s); if (!p) return '';
  const d = new Date(p.y, p.m - 1 + n, p.d);
  if (d.getDate() !== p.d) d.setDate(0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** "$ 242.000", "242000", 242000 → 242000; vacío → 0. */
export const numero = (v) => { const n = parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10); return Number.isNaN(n) ? 0 : n; };
export const pesos = (n) => '$' + Math.round(n).toLocaleString('es-CL');
const texto = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/**
 * Validadores: cada uno devuelve { ok, val, msg }. val es el valor ordenado
 * (RUT con puntos, patente con guion, etc.); vacío siempre es ok (lo
 * obligatorio se revisa aparte).
 */
export const V = {
  rut(v) {
    const c = limpiarRut(v); if (!c) return { ok: true, val: '' };
    if (c.length < 2 || !/^\d+[0-9K]$/.test(c)) return { ok: false, val: v, msg: 'Formato: 12.345.678-K' };
    const f = formatearRut(c);
    return f ? { ok: true, val: f, msg: 'RUT válido' } : { ok: false, val: v, msg: 'RUT con dígito verificador incorrecto' };
  },
  patente(v) {
    const c = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!c) return { ok: true, val: '' };
    if (/^[BCDFGHJKLPRSTVWXYZ]{4}\d{2}$/.test(c)) return { ok: true, val: `${c.slice(0, 4)}-${c.slice(4)}` };
    if (/^[A-Z]{2}\d{4}$/.test(c)) return { ok: true, val: `${c.slice(0, 2)}-${c.slice(2)}` };
    return { ok: false, val: c, msg: 'Use BBBB-12 (sin vocales) o AB-1234' };
  },
  vin(v) {
    const c = String(v ?? '').toUpperCase().replace(/[\s-]/g, ''); if (!c) return { ok: true, val: '' };
    if (/[IOQ]/.test(c)) return { ok: false, val: c, msg: 'El VIN no usa las letras I, O ni Q' };
    if (!/^[A-Z0-9]{17}$/.test(c)) return { ok: false, val: c, msg: `El VIN tiene 17 caracteres (este tiene ${c.length})` };
    return { ok: true, val: c };
  },
  email(v) {
    const c = String(v ?? '').trim().toLowerCase(); if (!c) return { ok: true, val: '' };
    return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(c) ? { ok: true, val: c } : { ok: false, val: c, msg: 'Correo no válido' };
  },
  tel(v) {
    let c = String(v ?? '').replace(/\D/g, ''); if (!c) return { ok: true, val: '' };
    if (c.startsWith('56')) c = c.slice(2);
    return /^9\d{8}$/.test(c) ? { ok: true, val: `+56 9 ${c.slice(1, 5)} ${c.slice(5)}` } : { ok: false, val: v, msg: 'Celular chileno: +56 9 1234 5678' };
  },
  money(v) { const s = String(v ?? '').trim(); return { ok: true, val: s === '' ? '' : pesos(numero(s)) }; },
  km(v) { const s = String(v ?? '').trim(); if (!s) return { ok: true, val: '' }; return { ok: true, val: numero(s).toLocaleString('es-CL') + ' km' }; },
  anio(v) {
    const s = String(v ?? '').trim(); if (!s) return { ok: true, val: '' };
    const n = numero(s), y = new Date().getFullYear();
    return n >= 1990 && n <= y + 1 ? { ok: true, val: String(n) } : { ok: false, val: s, msg: `Año entre 1990 y ${y + 1}` };
  },
  int(v) {
    const s = String(v ?? '').trim(); if (!s) return { ok: true, val: '' };
    return /^\d+$/.test(s) && +s <= 520 ? { ok: true, val: String(+s) } : { ok: false, val: s, msg: 'Número entero de semanas' };
  },
  fecha(v) { const s = String(v ?? '').trim(); if (!s) return { ok: true, val: '' }; return leerISO(s) ? { ok: true, val: s } : { ok: false, val: s, msg: 'Fecha no válida' }; },
  upper(v) { return { ok: true, val: texto(v).toUpperCase() }; },
  text(v) { return { ok: true, val: texto(v) }; },
};

/**
 * Campos del formulario. r: obligatorio · p: solo en ese plan · v: validador.
 * La configuración de GoCab no está acá: viene aparte (CONFIG_DEFECTO).
 */
export const CAMPOS = [
  { k: 'fecha', l: 'Fecha del contrato', sec: 'contrato', v: 'fecha', r: 1 },
  { k: 'f_inicio', l: 'Fecha de inicio del arriendo', sec: 'contrato', v: 'fecha', r: 1 },
  { k: 'f_termino', l: 'Fecha de término estimada', sec: 'contrato', v: 'fecha', p: 'dto' },
  { k: 'a_fecha', l: 'Fecha de entrega del vehículo', sec: 'contrato', v: 'fecha', r: 1 },
  { k: 'a_lugar', l: 'Lugar de entrega', sec: 'contrato', v: 'text', r: 1 },

  { k: 'c_trat', l: 'Tratamiento', sec: 'conductor', o: ['Don', 'Doña'], r: 1 },
  { k: 'c_nombre', l: 'Nombre completo', sec: 'conductor', v: 'text', r: 1 },
  { k: 'c_rut', l: 'RUT', sec: 'conductor', v: 'rut', r: 1 },
  { k: 'c_nac', l: 'Nacionalidad', sec: 'conductor', v: 'text', r: 1 },
  { k: 'c_civil', l: 'Estado civil', sec: 'conductor', o: CIVIL, r: 1 },
  { k: 'c_prof', l: 'Profesión u oficio', sec: 'conductor', v: 'text', r: 1 },
  { k: 'c_tel', l: 'Teléfono', sec: 'conductor', v: 'tel', r: 1 },
  { k: 'c_correo', l: 'Correo electrónico', sec: 'conductor', v: 'email', r: 1 },
  { k: 'c_dir', l: 'Dirección (calle y número)', sec: 'conductor', v: 'text', r: 1 },
  { k: 'c_comuna', l: 'Comuna (Región Metropolitana)', sec: 'conductor', o: COMUNAS, r: 1 },

  { k: 'v_patente', l: 'Patente', sec: 'vehiculo', v: 'patente', r: 1 },
  { k: 'v_marca', l: 'Marca', sec: 'vehiculo', v: 'text', r: 1 },
  { k: 'v_modelo', l: 'Modelo', sec: 'vehiculo', v: 'text', r: 1 },
  { k: 'v_anio', l: 'Año', sec: 'vehiculo', v: 'anio', r: 1 },
  { k: 'v_color', l: 'Color', sec: 'vehiculo', v: 'text', r: 1 },
  { k: 'v_vin', l: 'N° VIN', sec: 'vehiculo', v: 'vin', r: 1 },
  { k: 'v_chasis', l: 'N° de chasis', sec: 'vehiculo', v: 'upper', r: 1 },
  { k: 'v_motor', l: 'N° de motor', sec: 'vehiculo', v: 'upper', r: 1 },
  { k: 'v_km', l: 'Kilometraje', sec: 'vehiculo', v: 'km', r: 1 },
  { k: 'v_energia', l: 'Energía', sec: 'vehiculo', v: 'text' },
  { k: 'v_equip', l: 'Equipamiento', sec: 'vehiculo', v: 'text' },

  { k: 'm_canon', l: 'Canon semanal', sec: 'montos', v: 'money', r: 1 },
  { k: 'm_club', l: 'Cuota Driver Club (mensual)', sec: 'montos', v: 'money', p: 'dto', r: 1 },
  { k: 'm_mensual', l: 'Canon mensual total', sec: 'montos', v: 'money', p: 'dto', r: 1 },
  { k: 'm_inicial', l: 'Pago inicial', sec: 'montos', v: 'money', r: 1 },
  { k: 'g_ini', l: 'Garantía pagada al inicio', sec: 'montos', v: 'money', p: 'flexi' },
  { k: 'g_cuota', l: 'Cuota semanal de garantía', sec: 'montos', v: 'money', p: 'flexi' },
  { k: 'g_sem', l: 'N° de semanas de cuota', sec: 'montos', v: 'int', p: 'flexi' },
  { k: 'clausula41', l: 'Texto adicional de la cláusula 4.1', sec: 'montos', v: 'text', p: 'flexi' },

  { k: 's_trat', l: 'Sucesor: tratamiento', sec: 'sucesor', o: ['don', 'doña'], p: 'dto' },
  { k: 's_nombre', l: 'Sucesor: nombre completo', sec: 'sucesor', v: 'text', p: 'dto' },
  { k: 's_rut', l: 'Sucesor: RUT', sec: 'sucesor', v: 'rut', p: 'dto' },
];
export const CAMPO = Object.fromEntries(CAMPOS.map((c) => [c.k, c]));
export const aplica = (c, plan) => !c.p || c.p === plan;

/** Valores con que parte un contrato nuevo. */
export function camposIniciales(fecha = hoyISO()) {
  return {
    fecha, f_inicio: fecha, f_termino: sumarMeses(fecha, 36), a_fecha: fecha,
    a_lugar: 'Suecia 172, Providencia', c_trat: 'Don', s_trat: 'don',
    m_canon: pesos(CANON_DEFECTO), m_club: pesos(CLUB_DEFECTO), m_mensual: '',
    ...garantia('credito'), m_inicial: '',
  };
}

/** Montos de garantía del Flexi para un modo, ya formateados. */
export function garantia(modo) {
  const g = GARANTIA[modo] || GARANTIA.credito;
  return { g_ini: pesos(g.g_ini), g_cuota: pesos(g.g_cuota), g_sem: String(g.g_sem) };
}

export function montos(plan, c) {
  const canon = numero(c.m_canon), club = numero(c.m_club);
  const gi = numero(c.g_ini), gc = numero(c.g_cuota), gs = numero(c.g_sem);
  return { canon, club, gi, gc, gs, garTot: gi + gc * gs, inicial: plan === 'dto' ? canon + club : canon + gi };
}

/** Datos del auto desde la tabla `autos` → campos del contrato. El chasis es el VIN. */
export function camposDeAuto(a) {
  if (!a) return {};
  const vin = V.vin(a.vin || '');
  return {
    v_patente: V.patente(a.patente).val,
    v_marca: texto(a.marca), v_modelo: texto(a.modelo),
    v_anio: a.anio ? String(a.anio) : '', v_color: texto(a.color),
    v_vin: vin.val, v_chasis: vin.val,
    ...(a.motor ? { v_motor: texto(a.motor).toUpperCase() } : {}),
  };
}

/**
 * Ordena y revisa una entrada. Devuelve los campos ya formateados, los
 * errores (campo con valor inválido: no se puede generar) y los faltantes
 * (obligatorios vacíos: se puede generar igual, quedan como [●]).
 */
export function revisar({ plan, campos = {}, acta = actaVacia() }) {
  const c = { ...campos }, errores = [], faltan = [];
  if (!PLANES[plan]) errores.push({ k: 'plan', l: 'Plan', msg: 'Debe ser Flexi-Rental o Drive-to-Own' });
  for (const f of CAMPOS) {
    if (!aplica(f, plan)) continue;
    let v = c[f.k] ?? '';
    if (f.o) {
      const s = texto(v);
      const hallado = f.o.find((o) => o.toLowerCase() === s.toLowerCase());
      if (s && !hallado) errores.push({ k: f.k, l: f.l, msg: `Debe ser uno de: ${f.o.slice(0, 6).join(', ')}${f.o.length > 6 ? '…' : ''}` });
      v = hallado || s;
    } else if (f.v) {
      const r = V[f.v](v);
      if (!r.ok) errores.push({ k: f.k, l: f.l, msg: r.msg });
      v = r.val ?? v;
    }
    c[f.k] = v;
    if (f.r && !String(v).trim()) faltan.push({ k: f.k, l: f.l });
  }
  if (plan === 'dto' && c.f_termino && c.f_inicio && c.f_termino <= c.f_inicio) errores.push({ k: 'f_termino', l: CAMPO.f_termino.l, msg: 'Debe ser posterior a la fecha de inicio' });
  if (plan === 'dto' && c.s_rut && c.s_rut === c.c_rut) errores.push({ k: 's_rut', l: CAMPO.s_rut.l, msg: 'El sucesor no puede ser el mismo conductor' });
  const vaciasActa = acta.e.filter((x) => !x).length + acta.q.filter((x) => !x).length + acta.d.filter((x) => !x).length;
  return { campos: c, errores, faltan, vaciasActa };
}

/** Etiquetas de la plantilla Word a partir de la entrada ya revisada y la configuración de GoCab. */
export function datosPlantilla({ plan, campos, acta = actaVacia() }, config = CONFIG_DEFECTO) {
  const S = { ...CONFIG_DEFECTO, ...config, ...campos };
  const g = (k) => String(S[k] ?? '').trim(), gi = (k) => g(k) || BLANCO;
  const M = montos(plan, S), p = leerISO(S.fecha);
  const trat = g('c_trat') || 'Don';
  const dirC = g('c_dir') && g('c_comuna') ? `${g('c_dir')}, comuna de ${g('c_comuna')}` : (g('c_dir') || BLANCO);
  const D = {
    fecha_dia: p ? String(p.d) : BLANCO, fecha_mes: p ? MESES[p.m - 1] : BLANCO, fecha_anio: p ? String(p.y) : BLANCO,
    fecha_larga: fechaLarga(S.fecha) || BLANCO, fecha_corta: fechaCorta(S.fecha),
    c_trat: trat, c_trat_min: trat.toLowerCase(), c_dom: trat === 'Doña' ? 'domiciliada' : 'domiciliado',
    c_nombre: gi('c_nombre'), c_nombre_mayus: g('c_nombre').toUpperCase() || BLANCO, c_rut: gi('c_rut'),
    c_nac: gi('c_nac'), c_civil: gi('c_civil'), c_prof: gi('c_prof'), c_dir: gi('c_dir'), c_comuna: gi('c_comuna'),
    c_dir_completa: dirC, c_correo: gi('c_correo'), c_tel: g('c_tel'),
    plan_nombre: plan === 'dto' ? 'Drive-to-Own (GoCab Driver Club)' : 'Flexi-Rental',
    a_fecha: fechaCorta(S.a_fecha), a_lugar: g('a_lugar'), a_obs: String(acta.obs || '').trim(),
    f_inicio: fechaCorta(S.f_inicio), f_termino: fechaCorta(S.f_termino),
    m_canon: g('m_canon'), m_club: g('m_club'), m_mensual: g('m_mensual'), m_inicial: g('m_inicial') || pesos(M.inicial),
    b_banco: g('b_banco'), b_tipo: g('b_tipo'), b_num: g('b_num'), b_correo: g('b_correo'),
    sucesor: g('s_nombre') ? `${g('s_trat') || 'don'} ${g('s_nombre')}${g('s_rut') ? ', cédula nacional de identidad N° ' + g('s_rut') : ''}` : BLANCO,
    clausula41: g('clausula41') ? 'Adicionalmente, el Conductor estará obligado a pagarle a GoCab la cantidad equivalente a ' + g('clausula41').replace(/^(a|la cantidad equivalente a)\s+/i, '') : '',
  };
  for (const k of ['v_marca', 'v_modelo', 'v_anio', 'v_color', 'v_motor', 'v_chasis', 'v_vin', 'v_patente', 'v_km', 'v_equip', 'v_energia',
    'g_aten_nombre', 'g_aten_correo', 'g_cc_nombre', 'g_cc_correo', 'g_dir', 'g_correo', 'g_domicilio']) D[k] = g(k);
  for (const k of ['g_rep', 'g_rep_rut', 'g_rep_nac', 'g_rep_civil', 'g_rep_prof', 'g_rep_dom', 'g_rep_comuna']) D[k] = gi(k);
  if (plan === 'flexi') {
    const contado = M.gc * M.gs === 0;
    D.m_inicial_detalle = `${pesos(M.gi)} garantía + 1 semana renta`;
    D.m_dep = contado ? 'No aplica' : pesos(M.gc);
    D.m_dep_per = contado ? '—' : 'Semanal';
    D.m_dep_obs = contado ? 'Garantía pagada al inicio' : `${M.gs} semanas`;
    D.m_gar_total = pesos(M.garTot);
    D.m_gar_per = contado ? 'Pago único al inicio' : `${pesos(M.gi)} inicial + ${M.gs} cuotas`;
  }
  ESTADO.forEach((_, i) => { D[`e${i + 1}`] = acta.e[i] || ''; D[`eo${i + 1}`] = acta.eo[i] || ''; });
  EQUIPO.forEach((_, i) => { D[`q${i + 1}`] = acta.q[i] || ''; D[`qo${i + 1}`] = acta.qo[i] || ''; });
  DOCS.forEach((_, i) => { D[`d${i + 1}`] = acta.d[i] || ''; D[`dv${i + 1}`] = fechaCorta(acta.dv[i]); });
  return D;
}

/** "Contrato Flexi-Rental - Juan Pérez - TSKL45.pdf" */
export function nombreArchivo({ plan, campos }, ext) {
  const n = String(campos.c_nombre || 'Conductor').trim().replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ');
  const pt = String(campos.v_patente || '').replace(/[^A-Z0-9]/gi, '');
  return `Contrato ${PLANES[plan] || ''} - ${n}${pt ? ' - ' + pt : ''}.${ext}`;
}
