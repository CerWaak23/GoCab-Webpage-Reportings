export const dynamic = 'force-dynamic';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { conPermiso } from '@/lib/contratos/servidor';

/** Planilla Excel para la carga masiva de contratos. */
export async function GET() {
  const p = await conPermiso();
  if (p.error) return p.error;
  const archivo = await readFile(path.join(process.cwd(), 'src/lib/contratos/plantillas/planilla.xlsx'));
  return new NextResponse(archivo, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent('Planilla contratos GoCab.xlsx')}`,
    },
  });
}
