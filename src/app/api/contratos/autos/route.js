export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { conPermiso, SIN_CACHE } from '@/lib/contratos/servidor';
import { rentaDeAuto } from '@/lib/fleet/renta';

/**
 * Autos de la base (tabla `autos`) para completar el vehículo con la patente.
 * Son ~200 filas: se bajan una vez y el navegador busca ahí, también en la
 * carga masiva. `renta` es el canon semanal según la marca.
 */
export async function GET() {
  const p = await conPermiso();
  if (p.error) return p.error;
  const { data, error } = await p.sb.from('autos').select('patente, vin, marca, modelo, anio, color');
  if (error) return NextResponse.json({ error: 'base' }, { status: 500 });
  const autos = data.map((a) => ({ ...a, renta: rentaDeAuto(a.marca, a.modelo)?.monto ?? null }));
  return NextResponse.json({ autos }, { headers: SIN_CACHE });
}
