import 'server-only';
import { NextResponse } from 'next/server';
import { getAppSession } from '@/lib/session';
import { puedeHacerContratos } from '@/lib/usuarios';
import { supabaseServidor } from '@/lib/supabase/server';
import { CONFIG_DEFECTO, CONFIG_CLAVES } from './datos';

export const SIN_CACHE = { 'Cache-Control': 'no-store' };

/** La tabla no existe hasta que se aplica la migración 0026 en Supabase. */
export const faltaMigracion = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));

/** Sesión con permiso de contratos, o la respuesta de error que corresponde. */
export async function conPermiso() {
  const session = await getAppSession();
  if (!session) return { error: NextResponse.json({ error: 'sin_sesion' }, { status: 401 }) };
  if (!(await puedeHacerContratos(session.user))) return { error: NextResponse.json({ error: 'sin_permiso' }, { status: 403 }) };
  return { user: session.user, sb: supabaseServidor() };
}

/** Datos de GoCab para los contratos: los guardados en `configuracion` sobre los por defecto. */
export async function leerConfig(sb) {
  const { data } = await sb.from('configuracion').select('valor').eq('clave', 'contratos').maybeSingle();
  const guardada = data?.valor && typeof data.valor === 'object' ? data.valor : {};
  return Object.fromEntries(CONFIG_CLAVES.map((k) => [k, String(guardada[k] ?? CONFIG_DEFECTO[k] ?? '')]));
}
