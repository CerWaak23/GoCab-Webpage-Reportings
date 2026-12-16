export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { conPermiso, leerConfig, faltaMigracion, SIN_CACHE } from '@/lib/contratos/servidor';
import { generarWord, wordAPdf } from '@/lib/contratos/generar';
import { revisar, nombreArchivo, actaVacia } from '@/lib/contratos/datos';

/** Últimos contratos generados, para el historial. */
export async function GET() {
  const p = await conPermiso();
  if (p.error) return p.error;
  const { data, error } = await p.sb.from('contratos')
    .select('id, rut, plan, patente, fecha_contrato, lote, creado, creado_por, onboarding_conductores(nombre)')
    .order('creado', { ascending: false }).limit(300);
  if (faltaMigracion(error)) return NextResponse.json({ error: 'sin_migracion' }, { status: 503, headers: SIN_CACHE });
  if (error) return NextResponse.json({ error: 'base' }, { status: 500 });
  const contratos = data.map(({ onboarding_conductores: oc, ...c }) => ({ ...c, nombre: oc?.nombre || '' }));
  return NextResponse.json({ contratos }, { headers: SIN_CACHE });
}

/**
 * Genera un contrato: { plan, campos, acta, formato: 'pdf'|'docx', lote? }.
 * Guarda al conductor y el contrato, y devuelve el archivo. Con errores de
 * validación no genera nada (422 con la lista).
 */
export async function POST(req) {
  const p = await conPermiso();
  if (p.error) return p.error;
  let cuerpo;
  try { cuerpo = await req.json(); } catch { return NextResponse.json({ error: 'json' }, { status: 400 }); }
  const formato = cuerpo.formato === 'docx' ? 'docx' : 'pdf';
  const acta = { ...actaVacia(), ...(cuerpo.acta || {}) };
  const r = revisar({ plan: cuerpo.plan, campos: cuerpo.campos || {}, acta });
  if (r.errores.length) return NextResponse.json({ error: 'invalido', errores: r.errores }, { status: 422 });
  const c = r.campos;
  if (!c.c_rut || !c.c_nombre) return NextResponse.json({ error: 'invalido', errores: [{ k: 'c_rut', l: 'RUT y nombre', msg: 'Son necesarios para guardar al conductor' }] }, { status: 422 });

  const entrada = { plan: cuerpo.plan, campos: c, acta };
  const config = await leerConfig(p.sb);

  let archivo;
  try {
    const word = await generarWord(entrada, config);
    archivo = formato === 'pdf' ? await wordAPdf(word, nombreArchivo(entrada, 'docx')) : word;
  } catch (e) {
    console.error('contratos: generar', e);
    return NextResponse.json({ error: e.codigo || 'generar', mensaje: e.message }, { status: e.codigo === 'sin_conversor' ? 503 : 500 });
  }

  const ahora = new Date().toISOString();
  const cond = await p.sb.from('onboarding_conductores').upsert({
    rut: c.c_rut, tratamiento: c.c_trat, nombre: c.c_nombre, nacionalidad: c.c_nac, estado_civil: c.c_civil,
    profesion: c.c_prof, telefono: c.c_tel, correo: c.c_correo, direccion: c.c_dir, comuna: c.c_comuna,
    actualizado: ahora, actualizado_por: p.user.email,
  }, { onConflict: 'rut' });
  if (faltaMigracion(cond.error)) return NextResponse.json({ error: 'sin_migracion' }, { status: 503 });
  if (cond.error) { console.error('contratos: conductor', cond.error); return NextResponse.json({ error: 'base' }, { status: 500 }); }
  // creado_por solo la primera vez: el upsert no lo pisa si ya existía
  await p.sb.from('onboarding_conductores').update({ creado_por: p.user.email }).eq('rut', c.c_rut).is('creado_por', null);

  const ins = await p.sb.from('contratos').insert({
    rut: c.c_rut, plan: entrada.plan, patente: c.v_patente || null, fecha_contrato: c.fecha || null,
    entrada, config, lote: cuerpo.lote ? String(cuerpo.lote).slice(0, 80) : null, creado_por: p.user.email,
  }).select('id').single();
  if (ins.error) { console.error('contratos: insertar', ins.error); return NextResponse.json({ error: 'base' }, { status: 500 }); }

  const nombre = nombreArchivo(entrada, formato);
  return new NextResponse(archivo, {
    headers: {
      'Content-Type': formato === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      'X-Contrato-Id': String(ins.data.id),
      'X-Faltan': String(r.faltan.length + (r.vaciasActa ? 1 : 0)),
      ...SIN_CACHE,
    },
  });
}
