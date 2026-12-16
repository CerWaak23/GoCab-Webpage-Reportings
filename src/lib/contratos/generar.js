import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { datosPlantilla } from './datos';

/**
 * Llena la plantilla Word del plan y, si se pide, la convierte a PDF.
 *
 * Las plantillas (plantillas/flexi.docx y dto.docx) son los Word originales de
 * GoCab con etiquetas {campo}; next.config.mjs las incluye en el despliegue.
 *
 * El PDF lo hace un servicio Gotenberg (LibreOffice con la letra Rubik, ver
 * infra/gotenberg): así sale con texto real, igual al Word y listo para Auco.
 * Vercel no puede correr LibreOffice. Variables:
 *   GOTENBERG_URL        https://... del servicio
 *   GOTENBERG_USUARIO    usuario de la autenticación básica (opcional)
 *   GOTENBERG_CLAVE      clave de la autenticación básica (opcional)
 */
const cache = {};
async function plantilla(plan) {
  if (!cache[plan]) cache[plan] = await readFile(path.join(process.cwd(), 'src/lib/contratos/plantillas', `${plan}.docx`));
  return cache[plan];
}

export async function generarWord(entrada, config) {
  const zip = new PizZip(await plantilla(entrada.plan));
  const doc = new Docxtemplater(zip, { paragraphLoop: true, linebreaks: true, nullGetter: () => '' });
  doc.render(datosPlantilla(entrada, config));
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

export const hayConversor = () => !!process.env.GOTENBERG_URL;

export async function wordAPdf(word, nombre = 'contrato.docx') {
  const url = process.env.GOTENBERG_URL;
  if (!url) throw Object.assign(new Error('Falta configurar el conversor a PDF (GOTENBERG_URL)'), { codigo: 'sin_conversor' });
  const form = new FormData();
  form.append('files', new Blob([word], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), nombre);
  const headers = {};
  if (process.env.GOTENBERG_USUARIO) {
    headers.Authorization = 'Basic ' + Buffer.from(`${process.env.GOTENBERG_USUARIO}:${process.env.GOTENBERG_CLAVE || ''}`).toString('base64');
  }
  const r = await fetch(`${url.replace(/\/$/, '')}/forms/libreoffice/convert`, { method: 'POST', body: form, headers, cache: 'no-store' });
  if (!r.ok) throw Object.assign(new Error(`El conversor a PDF respondió ${r.status}`), { codigo: 'conversor' });
  return Buffer.from(await r.arrayBuffer());
}
