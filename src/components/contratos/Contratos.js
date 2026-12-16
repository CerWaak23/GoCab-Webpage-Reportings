'use client';
import { useEffect, useMemo, useState } from 'react';
import {
  PLANES, CAMPOS, CAMPO, aplica, revisar, camposIniciales, camposDeAuto, garantia, montos, pesos,
  sumarMeses, actaVacia, ESTADO, EQUIPO, DOCS, CONFIG_DEFECTO, nombreArchivo,
} from '@/lib/contratos/datos';
import { leerPlanilla } from '@/lib/contratos/planilla';
import { normalizarPatente } from '@/lib/patente';

/**
 * Contratos de conductores nuevos: uno a mano, o varios desde la planilla
 * Excel (un PDF por fila, en un ZIP, para subir a Auco). Cada contrato
 * generado queda guardado en Supabase y se puede volver a bajar.
 */
const BORRADOR = 'gocab_contrato_borrador';
const caja = 'rounded-2xl bg-gray-900 border border-gray-800 p-5';
const input = 'w-full rounded-lg bg-gray-950 border border-gray-700 px-3 py-2 text-sm focus:outline-none focus:border-emerald-500';
const boton = 'rounded-lg px-3 py-2 text-sm font-medium border border-gray-700 hover:border-emerald-500/60 disabled:opacity-40 disabled:cursor-not-allowed';
const botonPrincipal = 'rounded-lg px-4 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed';

const SECCIONES = [
  ['contrato', 'Contrato y fechas'], ['conductor', 'Conductor'], ['vehiculo', 'Vehículo'],
  ['montos', 'Montos y pago'], ['sucesor', 'Sucesor designado (Drive-to-Own)'],
];
const AYUDA = {
  c_rut: 'Con o sin puntos; puede terminar en K',
  v_patente: 'Escribe la patente: el auto se completa solo desde la base',
  v_motor: 'No está en la base: escríbelo',
  m_mensual: 'Se escribe a mano (ver referencias abajo)',
  clausula41: 'Completa: «…la cantidad equivalente a …». Vacío = la frase se quita',
};

function bajar(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

async function mensajeError(r) {
  const j = await r.json().catch(() => ({}));
  if (j.error === 'invalido') return j.errores?.map((e) => `${e.l}: ${e.msg}`).join(' · ') || 'Datos no válidos';
  if (j.error === 'sin_conversor') return 'El conversor a PDF todavía no está configurado. Baja el Word mientras tanto.';
  if (j.error === 'sin_migracion') return 'Falta crear las tablas de contratos en Supabase (migración 0026).';
  if (j.error === 'sin_permiso') return 'No tienes permiso para armar contratos.';
  return j.mensaje || `Error ${r.status}`;
}

async function generar(entrada, formato, lote) {
  const r = await fetch('/api/contratos', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...entrada, formato, lote }),
  });
  if (!r.ok) throw new Error(await mensajeError(r));
  return r.blob();
}

export default function Contratos() {
  const [pestana, setPestana] = useState('nuevo');
  const [autos, setAutos] = useState(new Map());
  const [info, setInfo] = useState({ config: CONFIG_DEFECTO, editable: false, pdf: false });
  const [entradaCargada, setEntradaCargada] = useState(null);

  useEffect(() => {
    fetch('/api/contratos/autos').then((r) => r.ok ? r.json() : { autos: [] })
      .then((j) => setAutos(new Map(j.autos.map((a) => [normalizarPatente(a.patente), a])))).catch(() => {});
    fetch('/api/contratos/config').then((r) => r.ok ? r.json() : null).then((j) => j && setInfo(j)).catch(() => {});
  }, []);

  const tabs = [['nuevo', 'Nuevo contrato'], ['masivo', 'Carga masiva'], ['historial', 'Historial'], ['config', 'Configuración']];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setPestana(k)}
            className={`rounded-full px-4 py-1.5 text-sm border ${pestana === k ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`}>{l}</button>
        ))}
      </div>
      {!info.pdf && (
        <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          El conversor a PDF todavía no está configurado: por ahora solo se puede bajar el Word.
        </p>
      )}
      {pestana === 'nuevo' && <Nuevo autos={autos} pdf={info.pdf} cargar={entradaCargada} limpiarCarga={() => setEntradaCargada(null)} />}
      {pestana === 'masivo' && <Masivo autos={autos} pdf={info.pdf} />}
      {pestana === 'historial' && <Historial pdf={info.pdf} usar={(e) => { setEntradaCargada(e); setPestana('nuevo'); }} />}
      {pestana === 'config' && <Config info={info} setInfo={setInfo} />}
    </div>
  );
}

// ── Contrato manual ─────────────────────────────────────────────────────────
function Nuevo({ autos, pdf, cargar, limpiarCarga }) {
  const [plan, setPlan] = useState('flexi');
  const [campos, setCampos] = useState(() => camposIniciales());
  const [acta, setActa] = useState(actaVacia);
  const [manual, setManual] = useState({}); // campos calculados que se escribieron a mano
  const [estado, setEstado] = useState(null); // { tipo: 'ok'|'error'|'trabajando', texto }
  const [listo, setListo] = useState(false);

  // Borrador en el navegador, por si se cierra la pestaña a medio llenar
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(BORRADOR) || 'null');
      if (b?.campos) { setPlan(b.plan || 'flexi'); setCampos(b.campos); setActa({ ...actaVacia(), ...b.acta }); setManual(b.manual || {}); }
    } catch { /* borrador dañado: se parte de cero */ }
    setListo(true);
  }, []);
  useEffect(() => { if (listo) localStorage.setItem(BORRADOR, JSON.stringify({ plan, campos, acta, manual })); }, [listo, plan, campos, acta, manual]);
  useEffect(() => {
    if (!cargar) return;
    setPlan(cargar.plan); setCampos({ ...cargar.campos }); setActa({ ...actaVacia(), ...cargar.acta }); setManual({ m_inicial: true, f_inicio: true, a_fecha: true, f_termino: true });
    setEstado({ tipo: 'ok', texto: 'Se cargaron los datos de un contrato anterior. Revisa y genera de nuevo.' });
    limpiarCarga();
  }, [cargar, limpiarCarga]);

  // Campos calculados: se actualizan solos hasta que se escriben a mano
  const calc = useMemo(() => {
    const M = montos(plan, campos);
    return { f_inicio: campos.fecha, a_fecha: campos.fecha, f_termino: sumarMeses(campos.f_inicio, 36), m_inicial: pesos(M.inicial) };
  }, [plan, campos]);
  useEffect(() => {
    const cambios = Object.entries(calc).filter(([k, v]) => !manual[k] && campos[k] !== v);
    if (cambios.length) setCampos((c) => ({ ...c, ...Object.fromEntries(cambios) }));
  }, [calc, manual, campos]);

  const rev = useMemo(() => revisar({ plan, campos, acta }), [plan, campos, acta]);
  const errorDe = (k) => rev.errores.find((e) => e.k === k)?.msg;

  function poner(k, v) {
    if (k in calc) setManual((m) => ({ ...m, [k]: true }));
    setCampos((c) => {
      const n = { ...c, [k]: v };
      if (k === 'c_trat') { // estado civil en el género del tratamiento
        const F = { soltero: 'soltera', casado: 'casada', divorciado: 'divorciada', viudo: 'viuda' };
        const Mm = Object.fromEntries(Object.entries(F).map(([a, b]) => [b, a]));
        n.c_civil = (v === 'Doña' ? F : Mm)[c.c_civil] || c.c_civil;
      }
      return n;
    });
  }
  /** Al salir del campo se ordena (RUT con puntos, patente con guion…) y la patente completa el auto. */
  function ordenar(k) {
    const r = revisar({ plan, campos, acta }).campos;
    setCampos((c) => {
      const n = { ...c, [k]: r[k] };
      if (k === 'v_patente') {
        const a = autos.get(normalizarPatente(r[k]));
        if (a) {
          Object.assign(n, camposDeAuto(a));
          if (a.renta) n.m_canon = pesos(a.renta);
        }
      }
      return n;
    });
  }
  const autoEncontrado = campos.v_patente && autos.get(normalizarPatente(campos.v_patente));

  async function descargar(formato) {
    if (rev.errores.length) { setEstado({ tipo: 'error', texto: 'Corrige los campos en rojo: ' + rev.errores.map((e) => e.l).join(', ') }); return; }
    if (rev.faltan.length || rev.vaciasActa) {
      const lista = rev.faltan.map((f) => f.l).join(', ');
      const ok = window.confirm(`Faltan datos${lista ? `: ${lista}` : ''}${rev.vaciasActa ? `${lista ? ' y ' : ': '}${rev.vaciasActa} casilla(s) del acta` : ''}.\n\nEn el texto quedarán como [●] y en las tablas en blanco. ¿Generar igual?`);
      if (!ok) return;
    }
    setEstado({ tipo: 'trabajando', texto: formato === 'pdf' ? 'Generando el PDF…' : 'Generando el Word…' });
    try {
      const entrada = { plan, campos: rev.campos, acta };
      bajar(await generar(entrada, formato), nombreArchivo(entrada, formato));
      setEstado({ tipo: 'ok', texto: `Contrato generado y guardado: ${nombreArchivo(entrada, formato)}` });
    } catch (e) { setEstado({ tipo: 'error', texto: e.message }); }
  }

  function nuevo() {
    if (!window.confirm('¿Empezar un contrato nuevo? Se borran los datos del formulario.')) return;
    setCampos(camposIniciales()); setActa(actaVacia()); setManual({}); setEstado(null);
  }

  const M = montos(plan, campos);
  const modoGarantia = campos.g_ini === garantia('contado').g_ini && campos.g_cuota === garantia('contado').g_cuota ? 'contado'
    : campos.g_ini === garantia('credito').g_ini && campos.g_cuota === garantia('credito').g_cuota && campos.g_sem === garantia('credito').g_sem ? 'credito' : 'otro';

  return (
    <div className="space-y-5">
      <div className={`${caja} flex flex-wrap items-center gap-3`}>
        <span className="text-sm text-gray-400">Plan:</span>
        {Object.entries(PLANES).map(([k, l]) => (
          <button key={k} onClick={() => { setPlan(k); setManual((m) => { const { m_inicial, ...r } = m; return r; }); }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold border ${plan === k ? 'bg-sky-600 border-sky-600' : 'border-gray-700 text-gray-300'}`}>{l}</button>
        ))}
        <span className="flex-1" />
        <button className={boton} onClick={nuevo}>Contrato nuevo</button>
      </div>

      {SECCIONES.filter(([s]) => s !== 'sucesor' || plan === 'dto').map(([s, titulo]) => (
        <section key={s} className={caja}>
          <h2 className="font-semibold mb-1">{titulo}</h2>
          {s === 'vehiculo' && campos.v_patente && (
            <p className={`text-xs mb-3 ${autoEncontrado ? 'text-emerald-400' : 'text-amber-300'}`}>
              {autoEncontrado ? `Auto encontrado en la base: ${autoEncontrado.marca || ''} ${autoEncontrado.modelo || ''}${autoEncontrado.renta ? ` · canon ${pesos(autoEncontrado.renta)}` : ''}` : 'Esta patente no está en la base: completa el auto a mano.'}
            </p>
          )}
          {s === 'montos' && plan === 'flexi' && (
            <div className="flex flex-wrap gap-2 mb-3 items-center text-sm">
              <span className="text-gray-400">Garantía:</span>
              {[['contado', 'Al contado ($250.000)'], ['credito', 'A crédito ($50.000 + 10 × $25.000)']].map(([k, l]) => (
                <button key={k} onClick={() => setCampos((c) => ({ ...c, ...garantia(k) }))}
                  className={`rounded-lg px-3 py-1.5 border ${modoGarantia === k ? 'bg-sky-600 border-sky-600' : 'border-gray-700 text-gray-300'}`}>{l}</button>
              ))}
              {modoGarantia === 'otro' && <span className="text-xs text-gray-400">(montos personalizados)</span>}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CAMPOS.filter((f) => f.sec === s && aplica(f, plan)).map((f) => (
              <Campo key={f.k} f={f} valor={campos[f.k] ?? ''} error={errorDe(f.k)} calculado={f.k in calc && !manual[f.k]}
                recalcular={f.k in calc && manual[f.k] ? () => setManual((m) => { const { [f.k]: _, ...r } = m; return r; }) : null}
                onChange={(v) => poner(f.k, v)} onBlur={() => ordenar(f.k)} />
            ))}
          </div>
          {s === 'montos' && (
            <div className="mt-4 text-sm bg-gray-950 rounded-lg p-3 space-y-1">
              {plan === 'dto' ? (<>
                <Fila l="Referencia: canon × 4 + Driver Club" v={pesos(M.canon * 4 + M.club)} usar={() => poner('m_mensual', pesos(M.canon * 4 + M.club))} />
                <Fila l="Referencia: canon × 52 ÷ 12 + Driver Club" v={pesos(M.canon * 52 / 12 + M.club)} usar={() => poner('m_mensual', pesos(M.canon * 52 / 12 + M.club))} />
              </>) : (<>
                <Fila l={`Cuotas de garantía: ${M.gs} × ${pesos(M.gc)}`} v={pesos(M.gc * M.gs)} />
                <Fila l="Garantía total (cláusula 4.4)" v={pesos(M.garTot)} fuerte />
              </>)}
            </div>
          )}
        </section>
      ))}

      <Acta acta={acta} setActa={setActa} />

      <div className={`${caja} sticky bottom-3 flex flex-wrap items-center gap-3 shadow-xl shadow-black/40`}>
        <p className="text-sm flex-1 min-w-[200px]">
          {rev.errores.length ? <span className="text-rose-400">{rev.errores.length} campo(s) con error</span>
            : rev.faltan.length || rev.vaciasActa ? <span className="text-gray-300">Faltan {rev.faltan.length} dato(s) y {rev.vaciasActa} casilla(s) del acta</span>
              : <span className="text-emerald-400">Todo listo para generar</span>}
          {estado && <span className={`block text-xs mt-1 ${estado.tipo === 'error' ? 'text-rose-400' : estado.tipo === 'ok' ? 'text-emerald-400' : 'text-gray-400'}`}>{estado.texto}</span>}
        </p>
        <button className={boton} disabled={estado?.tipo === 'trabajando'} onClick={() => descargar('docx')}>Descargar Word</button>
        <button className={botonPrincipal} disabled={!pdf || estado?.tipo === 'trabajando'} onClick={() => descargar('pdf')}>Descargar PDF</button>
      </div>
    </div>
  );
}

function Campo({ f, valor, error, calculado, recalcular, onChange, onBlur }) {
  const id = `c_${f.k}`;
  const tipo = f.v === 'fecha' ? 'date' : 'text';
  return (
    <div className={f.k === 'clausula41' || f.k === 'v_equip' ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="block text-xs text-gray-400 mb-1">
        {f.l}{f.r ? <span className="text-rose-400"> *</span> : null}
        {calculado && <span className="text-gray-500"> (calculado)</span>}
        {recalcular && <button type="button" onClick={recalcular} className="ml-2 text-sky-400 hover:underline">recalcular</button>}
      </label>
      {f.o ? (
        <select id={id} className={input} value={valor} onChange={(e) => onChange(e.target.value)}>
          <option value="">— elegir —</option>
          {f.o.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : f.k === 'clausula41' ? (
        <textarea id={id} rows={2} className={input} value={valor} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
      ) : (
        <input id={id} type={tipo} autoComplete="off" className={`${input} ${error ? 'border-rose-500' : ''}`} value={valor}
          inputMode={/money|km|anio|int/.test(f.v) ? 'numeric' : undefined}
          onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
      )}
      {(error || AYUDA[f.k]) && <p className={`text-xs mt-1 ${error ? 'text-rose-400' : 'text-gray-500'}`}>{error || AYUDA[f.k]}</p>}
    </div>
  );
}

function Fila({ l, v, usar, fuerte }) {
  return (
    <div className={`flex items-center gap-3 ${fuerte ? 'font-semibold' : ''}`}>
      <span className="flex-1 text-gray-300">{l}</span><span>{v}</span>
      {usar && <button className="text-xs text-sky-400 hover:underline" onClick={usar}>usar</button>}
    </div>
  );
}

function Acta({ acta, setActa }) {
  const llenar = (n, v) => setActa((a) => ({ ...a, [n]: a[n].map(() => v) }));
  const poner = (n, i, v) => setActa((a) => ({ ...a, [n]: a[n].map((x, j) => (j === i ? v : x)) }));
  const tabla = (titulo, filas, n, no, opciones, tipoObs = 'text', tituloObs = 'Observaciones') => (
    <div className="overflow-x-auto">
      <h3 className="text-sm font-semibold mt-4 mb-2">{titulo}</h3>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Elemento</th><th className="w-32">Estado</th><th>{tituloObs}</th></tr></thead>
        <tbody>
          {filas.map((x, i) => (
            <tr key={x} className="border-t border-gray-800">
              <td className="py-1.5 pr-2">{x}</td>
              <td className="pr-2"><select className={input} value={acta[n][i]} onChange={(e) => poner(n, i, e.target.value)}>
                <option value="">—</option>{opciones.map((o) => <option key={o}>{o}</option>)}</select></td>
              <td><input type={tipoObs} className={input} value={acta[no][i]} onChange={(e) => poner(no, i, e.target.value)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className={caja}>
      <h2 className="font-semibold mb-1">Acta de entrega (Anexo 2)</h2>
      <div className="flex flex-wrap gap-2">
        <button className={boton} onClick={() => llenar('e', 'Bueno')}>Todo «Bueno»</button>
        <button className={boton} onClick={() => llenar('q', 'Sí')}>Todo el equipamiento «Sí»</button>
        <button className={boton} onClick={() => llenar('d', 'Sí')}>Todos los documentos vigentes</button>
      </div>
      {tabla('Estado general del vehículo', ESTADO, 'e', 'eo', ['Bueno', 'Regular', 'Malo'])}
      {tabla('Equipamiento incluido', EQUIPO, 'q', 'qo', ['Sí', 'No', 'No aplica'])}
      {tabla('Documentación del vehículo', DOCS, 'd', 'dv', ['Sí', 'No'], 'date', 'Vencimiento')}
      <label className="block text-xs text-gray-400 mt-4 mb-1" htmlFor="a_obs">Observaciones generales</label>
      <textarea id="a_obs" rows={2} className={input} value={acta.obs} onChange={(e) => setActa((a) => ({ ...a, obs: e.target.value }))} />
    </section>
  );
}

// ── Carga masiva ────────────────────────────────────────────────────────────
function Masivo({ autos, pdf }) {
  const [filas, setFilas] = useState(null); // [{ fila, entrada, avisos, rev, resultado }]
  const [archivo, setArchivo] = useState('');
  const [error, setError] = useState('');
  const [avance, setAvance] = useState(null);
  const [formato, setFormato] = useState(pdf ? 'pdf' : 'docx');
  useEffect(() => { setFormato(pdf ? 'pdf' : 'docx'); }, [pdf]);

  async function leer(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setError(''); setFilas(null); setAvance(null); setArchivo(f.name);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await f.arrayBuffer(), { cellDates: false });
      const hoja = wb.Sheets['Contratos'] || wb.Sheets[wb.SheetNames[0]];
      const lista = leerPlanilla(XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: '' }), autos);
      if (!lista.length) throw new Error('La planilla no tiene contratos (las filas de ejemplo se ignoran).');
      setFilas(lista.map((x) => ({ ...x, rev: revisar(x.entrada) })));
    } catch (err) { setError(err.message || String(err)); }
  }

  const validas = (filas || []).filter((x) => !x.rev.errores.length);

  async function generarTodos() {
    const PizZip = (await import('pizzip')).default;
    const zip = new PizZip();
    const lote = `${new Date().toISOString().slice(0, 16)} · ${archivo}`;
    const nombres = new Set();
    let hechos = 0, fallidos = 0;
    setAvance({ hechos, total: validas.length, fallidos });
    for (const x of validas) {
      const entrada = { ...x.entrada, campos: x.rev.campos };
      try {
        const blob = await generar(entrada, formato, lote);
        let nombre = nombreArchivo(entrada, formato), n = 2;
        while (nombres.has(nombre)) nombre = nombreArchivo(entrada, formato).replace(/\.(\w+)$/, ` (${n++}).$1`);
        nombres.add(nombre);
        zip.file(nombre, new Uint8Array(await blob.arrayBuffer()));
        x.resultado = { ok: true, texto: nombre };
        hechos++;
      } catch (err) { x.resultado = { ok: false, texto: err.message }; fallidos++; }
      setAvance({ hechos, total: validas.length, fallidos });
      setFilas((fs) => [...fs]);
    }
    if (hechos) bajar(zip.generate({ type: 'blob' }), `Contratos GoCab ${new Date().toISOString().slice(0, 10)}.zip`);
  }

  return (
    <div className="space-y-5">
      <section className={`${caja} space-y-3`}>
        <h2 className="font-semibold">Carga masiva desde Excel</h2>
        <ol className="text-sm text-gray-300 list-decimal ml-5 space-y-1">
          <li>Baja la planilla y llena una fila por conductor (la hoja «Instrucciones» explica cada columna).</li>
          <li>Con la patente basta para el auto: marca, modelo, año, color y VIN salen de la base. El N° de motor hay que escribirlo.</li>
          <li>Súbela: se revisa cada fila y luego se genera un {formato === 'pdf' ? 'PDF' : 'Word'} por contrato, todos en un ZIP listo para Auco.</li>
        </ol>
        <div className="flex flex-wrap gap-2 items-center">
          <a className={boton} href="/api/contratos/plantilla">Bajar planilla</a>
          <label className={`${botonPrincipal} cursor-pointer`}>
            Subir planilla llena
            <input type="file" accept=".xlsx,.xls" className="hidden" onChange={leer} />
          </label>
          {archivo && <span className="text-xs text-gray-400">{archivo}</span>}
        </div>
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </section>

      {filas && (
        <section className={caja}>
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <p className="text-sm flex-1">
              {filas.length} contrato(s) · <span className="text-emerald-400">{validas.length} listos</span>
              {filas.length - validas.length > 0 && <span className="text-rose-400"> · {filas.length - validas.length} con error (no se generan)</span>}
            </p>
            <select className={`${input} w-auto`} value={formato} onChange={(e) => setFormato(e.target.value)}>
              <option value="pdf" disabled={!pdf}>PDF</option><option value="docx">Word</option>
            </select>
            <button className={botonPrincipal} disabled={!validas.length || (avance && avance.hechos + avance.fallidos < avance.total)} onClick={generarTodos}>
              Generar {validas.length} contrato(s)
            </button>
          </div>
          {avance && (
            <p className="text-sm text-gray-300 mb-3">
              {avance.hechos + avance.fallidos < avance.total ? `Generando… ${avance.hechos + avance.fallidos} de ${avance.total}` : `Listo: ${avance.hechos} generado(s)${avance.fallidos ? `, ${avance.fallidos} con error` : ''}. El ZIP se descargó.`}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Fila</th><th>Plan</th><th>Conductor</th><th>Patente</th><th>Revisión</th></tr></thead>
              <tbody>
                {filas.map((x) => (
                  <tr key={x.fila} className="border-t border-gray-800 align-top">
                    <td className="py-1.5 pr-2 text-gray-400">{x.fila}</td>
                    <td className="pr-2">{PLANES[x.entrada.plan] || '—'}</td>
                    <td className="pr-2">{x.rev.campos.c_nombre || '—'}<span className="block text-xs text-gray-500">{x.rev.campos.c_rut}</span></td>
                    <td className="pr-2">{x.rev.campos.v_patente || '—'}</td>
                    <td className="text-xs space-y-0.5">
                      {x.rev.errores.map((e) => <p key={e.k} className="text-rose-400">{e.l}: {e.msg}</p>)}
                      {!!x.rev.faltan.length && <p className="text-amber-300">Faltan: {x.rev.faltan.map((f) => f.l).join(', ')} (quedan como [●])</p>}
                      {x.avisos.map((a) => <p key={a} className="text-gray-400">{a}</p>)}
                      {!x.rev.errores.length && !x.rev.faltan.length && !x.resultado && <p className="text-emerald-400">Listo</p>}
                      {x.resultado && <p className={x.resultado.ok ? 'text-emerald-400' : 'text-rose-400'}>{x.resultado.ok ? `✓ ${x.resultado.texto}` : x.resultado.texto}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

// ── Historial ───────────────────────────────────────────────────────────────
function Historial({ pdf, usar }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');
  const [buscar, setBuscar] = useState('');
  useEffect(() => {
    fetch('/api/contratos').then(async (r) => (r.ok ? setLista((await r.json()).contratos) : setError(await mensajeError(r)))).catch(() => setError('No se pudo cargar el historial'));
  }, []);
  async function cargar(id) {
    const r = await fetch(`/api/contratos/${id}?datos=1`);
    if (r.ok) usar((await r.json()).entrada); else setError(await mensajeError(r));
  }
  const q = buscar.trim().toLowerCase();
  const vistos = (lista || []).filter((c) => !q || `${c.nombre} ${c.rut} ${c.patente}`.toLowerCase().includes(q));
  if (error) return <p className="text-sm text-rose-400">{error}</p>;
  if (!lista) return <p className="text-sm text-gray-400">Cargando…</p>;
  return (
    <section className={caja}>
      <input className={`${input} mb-3`} placeholder="Buscar por nombre, RUT o patente" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      {!vistos.length ? <p className="text-sm text-gray-400">No hay contratos{q ? ' con esa búsqueda' : ' generados todavía'}.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Generado</th><th>Conductor</th><th>Plan</th><th>Patente</th><th>Por</th><th /></tr></thead>
            <tbody>
              {vistos.map((c) => (
                <tr key={c.id} className="border-t border-gray-800">
                  <td className="py-1.5 pr-2 text-gray-400 whitespace-nowrap">{new Date(c.creado).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td className="pr-2">{c.nombre}<span className="block text-xs text-gray-500">{c.rut}</span></td>
                  <td className="pr-2">{PLANES[c.plan]}</td>
                  <td className="pr-2">{c.patente || '—'}</td>
                  <td className="pr-2 text-xs text-gray-400">{String(c.creado_por).split('@')[0]}</td>
                  <td className="whitespace-nowrap text-right space-x-2">
                    {pdf && <a className="text-sky-400 hover:underline" href={`/api/contratos/${c.id}?formato=pdf`}>PDF</a>}
                    <a className="text-sky-400 hover:underline" href={`/api/contratos/${c.id}?formato=docx`}>Word</a>
                    <button className="text-sky-400 hover:underline" onClick={() => cargar(c.id)}>Usar de base</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ── Configuración GoCab ─────────────────────────────────────────────────────
const ETIQUETAS_CONFIG = {
  g_aten_nombre: 'Comunicaciones: atención', g_aten_correo: 'Correo de atención',
  g_cc_nombre: 'Con copia a', g_cc_correo: 'Correo con copia',
  g_rep: 'Representante legal', g_rep_rut: 'RUT representante', g_rep_nac: 'Nacionalidad representante',
  g_rep_civil: 'Estado civil representante', g_rep_prof: 'Profesión representante',
  g_rep_dom: 'Domicilio GoCab (mandato)', g_rep_comuna: 'Comuna GoCab (mandato)',
  g_dir: 'Acta: dirección GoCab', g_correo: 'Acta: correo GoCab', g_domicilio: 'Acta: domicilio GoCab',
  b_banco: 'Banco', b_tipo: 'Tipo de cuenta', b_num: 'N° de cuenta', b_correo: 'Correo de confirmación de pago',
};
function Config({ info, setInfo }) {
  const [c, setC] = useState(info.config);
  const [estado, setEstado] = useState('');
  useEffect(() => setC(info.config), [info.config]);
  async function guardar() {
    setEstado('Guardando…');
    const r = await fetch('/api/contratos/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    if (r.ok) { const j = await r.json(); setInfo((i) => ({ ...i, config: j.config })); setEstado('Guardado. Los contratos nuevos usan estos datos.'); }
    else { const j = await r.json().catch(() => ({})); setEstado(j.campo ? `Revisa «${ETIQUETAS_CONFIG[j.campo]}»` : await mensajeError(r)); }
  }
  const faltan = ['g_rep_civil', 'g_rep_prof'].filter((k) => !String(c[k] || '').trim());
  return (
    <section className={`${caja} space-y-3`}>
      <h2 className="font-semibold">Datos de GoCab en los contratos</h2>
      <p className="text-sm text-gray-400">{info.editable ? 'Van en todos los contratos nuevos. Los ya generados conservan los datos con que se hicieron.' : 'Solo gerencia puede cambiarlos.'}</p>
      {!!faltan.length && <p className="text-sm text-amber-300">Falta {faltan.map((k) => ETIQUETAS_CONFIG[k].toLowerCase()).join(' y ')}: el Anexo 5 (mandato) los pide.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {Object.entries(ETIQUETAS_CONFIG).map(([k, l]) => (
          <div key={k}>
            <label htmlFor={`g_${k}`} className="block text-xs text-gray-400 mb-1">{l}</label>
            <input id={`g_${k}`} className={input} value={c[k] ?? ''} readOnly={!info.editable || k === 'g_rep' || k === 'g_rep_rut'}
              onChange={(e) => setC((x) => ({ ...x, [k]: e.target.value }))} />
          </div>
        ))}
      </div>
      {info.editable && <div className="flex items-center gap-3"><button className={botonPrincipal} onClick={guardar}>Guardar</button><span className="text-sm text-gray-400">{estado}</span></div>}
    </section>
  );
}
