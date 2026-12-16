export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextResponse } from 'next/server';
import { conPermiso, SIN_CACHE } from '@/lib/contratos/servidor';
import { generarWord, wordAPdf } from '@/lib/contratos/generar';
import { nombreArchivo } from '@/lib/contratos/datos';

/**
 * Vuelve a bajar un contrato del historial (?formato=pdf|docx), con los mismos
 * datos y la misma configuración de GoCab con que se generó.
 * ?datos=1 devuelve la entrada para cargarla de nuevo en el formulario.
 */
export async function GET(req, { params }) {
  const p = await conPermiso();
  if (p.error) return p.error;
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'id' }, { status: 400 });
  const { data, error } = await p.sb.from('contratos').select('entrada, config').eq('id', id).maybeSingle();
  if (error) return NextResponse.json({ error: 'base' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'no_existe' }, { status: 404 });

  const url = new URL(req.url);
  if (url.searchParams.get('datos')) return NextResponse.json({ entrada: data.entrada }, { headers: SIN_CACHE });

  const formato = url.searchParams.get('formato') === 'docx' ? 'docx' : 'pdf';
  try {
    const word = await generarWord(data.entrada, data.config);
    const archivo = formato === 'pdf' ? await wordAPdf(word, nombreArchivo(data.entrada, 'docx')) : word;
    return new NextResponse(archivo, {
      headers: {
        'Content-Type': formato === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nombreArchivo(data.entrada, formato))}`,
        ...SIN_CACHE,
      },
    });
  } catch (e) {
    console.error('contratos: regenerar', e);
    return NextResponse.json({ error: e.codigo || 'generar', mensaje: e.message }, { status: e.codigo === 'sin_conversor' ? 503 : 500 });
  }
}
