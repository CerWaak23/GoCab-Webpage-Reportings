export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { conPermiso, leerConfig, SIN_CACHE } from '@/lib/contratos/servidor';
import { CONFIG_CLAVES, V } from '@/lib/contratos/datos';
import { hayConversor } from '@/lib/contratos/generar';

/** Datos de GoCab que van en los contratos (representante, contactos, banco). */
export async function GET() {
  const p = await conPermiso();
  if (p.error) return p.error;
  return NextResponse.json({ config: await leerConfig(p.sb), editable: !!p.user.isManager, pdf: hayConversor() }, { headers: SIN_CACHE });
}

/** Solo gerencia cambia los datos de GoCab: van en todos los contratos. */
export async function PUT(req) {
  const p = await conPermiso();
  if (p.error) return p.error;
  if (!p.user.isManager) return NextResponse.json({ error: 'sin_permiso' }, { status: 403 });
  let cuerpo;
  try { cuerpo = await req.json(); } catch { return NextResponse.json({ error: 'json' }, { status: 400 }); }
  const valor = {};
  for (const k of CONFIG_CLAVES) {
    let v = String(cuerpo?.[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (/correo/.test(k)) { const r = V.email(v); if (!r.ok) return NextResponse.json({ error: 'invalido', campo: k }, { status: 422 }); v = r.val; }
    if (k === 'g_rep_rut') { const r = V.rut(v); if (!r.ok) return NextResponse.json({ error: 'invalido', campo: k }, { status: 422 }); v = r.val; }
    valor[k] = v;
  }
  const { error } = await p.sb.from('configuracion').upsert({ clave: 'contratos', valor }, { onConflict: 'clave' });
  if (error) return NextResponse.json({ error: 'base' }, { status: 500 });
  return NextResponse.json({ config: valor });
}
