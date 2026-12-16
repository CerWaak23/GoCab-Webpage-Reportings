import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import PizZip from 'pizzip';
import * as XLSX from 'xlsx';
import {
  V, revisar, camposIniciales, datosPlantilla, garantia, montos, sumarMeses, actaVacia, camposDeAuto, nombreArchivo, ESTADO,
} from '@/lib/contratos/datos';
import { leerPlanilla, fechaCelda } from '@/lib/contratos/planilla';
import { generarWord } from '@/lib/contratos/generar';

const conductor = {
  c_trat: 'Doña', c_nombre: 'María José Rojas Díaz', c_rut: '222222222', c_nac: 'venezolana', c_civil: 'casada',
  c_prof: 'conductora', c_tel: '987654321', c_correo: 'Maria.Rojas@Correo.cl', c_dir: 'Pasaje Las Lilas 456', c_comuna: 'Maipú',
};
const auto = { patente: 'TSKL46', vin: 'LGXCD4CB1S0000002', marca: 'Dongfeng', modelo: 'Nammi', anio: 2025, color: 'Gris' };
const textoDocx = (buf) => {
  const z = new PizZip(buf);
  return Object.keys(z.files).filter((f) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(f))
    .map((f) => z.file(f).asText().replace(/<[^>]+>/g, '')).join(' ');
};

describe('validadores', () => {
  it('RUT: ordena y revisa el dígito verificador', () => {
    expect(V.rut('17089359k')).toMatchObject({ ok: true, val: '17.089.359-K' });
    expect(V.rut('17.089.359-1').ok).toBe(false);
  });
  it('patente nueva y antigua', () => {
    expect(V.patente('tskl45').val).toBe('TSKL-45');
    expect(V.patente('ab1234').val).toBe('AB-1234');
    expect(V.patente('TAKL45').ok).toBe(false); // vocal
  });
  it('VIN de 17 sin I, O ni Q; celular chileno', () => {
    expect(V.vin('LGXCD4CB1S000000').ok).toBe(false);
    expect(V.vin('LGXCD4CB1S000000O').ok).toBe(false);
    expect(V.tel('+56987654321').val).toBe('+56 9 8765 4321');
  });
});

describe('revisar', () => {
  it('formatea y separa errores de faltantes', () => {
    const r = revisar({ plan: 'flexi', campos: { ...camposIniciales('2026-12-16'), ...conductor, c_rut: '22222222-3' } });
    expect(r.errores.map((e) => e.k)).toEqual(['c_rut']);
    expect(r.campos.c_correo).toBe('maria.rojas@correo.cl');
    expect(r.faltan.map((f) => f.k)).toContain('v_patente');
  });
  it('DTO: sucesor distinto del conductor y término después del inicio', () => {
    const c = { ...camposIniciales('2026-12-16'), ...conductor, s_rut: '22.222.222-2', f_termino: '2026-01-01' };
    const r = revisar({ plan: 'dto', campos: c });
    expect(r.errores.map((e) => e.k).sort()).toEqual(['f_termino', 's_rut']);
  });
  it('término del DTO a 36 meses', () => {
    expect(sumarMeses('2026-12-16', 36)).toBe('2029-12-16');
    expect(sumarMeses('2024-02-29', 36)).toBe('2027-02-28');
  });
});

describe('montos y datos de la plantilla', () => {
  it('garantía Flexi a crédito y al contado', () => {
    const cred = montos('flexi', { m_canon: '$242.000', ...garantia('credito') });
    expect([cred.inicial, cred.garTot]).toEqual([292000, 300000]);
    const cont = montos('flexi', { m_canon: '$242.000', ...garantia('contado') });
    expect([cont.inicial, cont.garTot]).toEqual([492000, 250000]);
  });
  it('género según Doña y [●] en lo vacío', () => {
    const D = datosPlantilla({ plan: 'flexi', campos: { ...camposIniciales('2026-12-13'), ...conductor, c_nac: '' }, acta: actaVacia() });
    expect(D.c_dom).toBe('domiciliada');
    expect(D.c_nac).toBe('[●]');
    expect(D.fecha_larga).toBe('13 de diciembre de 2026');
    expect(D.m_gar_total).toBe('$300.000');
  });
  it('auto de la base: el chasis es el VIN', () => {
    expect(camposDeAuto(auto)).toMatchObject({ v_patente: 'TSKL-46', v_chasis: 'LGXCD4CB1S0000002', v_anio: '2025' });
  });
  it('nombre del archivo', () => {
    expect(nombreArchivo({ plan: 'dto', campos: { c_nombre: 'Ana  Pérez', v_patente: 'TSKL-46' } }, 'pdf')).toBe('Contrato Drive-to-Own - Ana Pérez - TSKL46.pdf');
  });
});

describe('planilla de carga masiva', () => {
  it('fechas de Excel', () => {
    expect(fechaCelda(46370)).toBe('2026-12-14');
    expect(fechaCelda('13-12-2026')).toBe('2026-12-13');
  });
  it('lee la plantilla de GoBills, salta los ejemplos y completa el auto por patente', async () => {
    const wb = XLSX.read(await readFile('src/lib/contratos/plantillas/planilla.xlsx'));
    const filas = XLSX.utils.sheet_to_json(wb.Sheets.Contratos, { header: 1, raw: true, defval: '' });
    expect(leerPlanilla(filas)).toEqual([]); // solo trae las dos filas de ejemplo

    const t = filas.findIndex((f) => f.includes('RUT *'));
    const col = (titulo) => filas[t].findIndex((c) => String(c).startsWith(titulo));
    const fila = new Array(filas[t].length).fill('');
    Object.entries({
      'Plan': 'Drive-to-Own', 'Fecha del contrato': 46370, 'Tratamiento': 'Don', 'Nombre completo': 'Pedro Soto Lara',
      'RUT': '12.345.678-5', 'Patente': 'tskl46', 'Kilometraje': 980, 'Canon mensual total': 1145000,
      'Acta: estado general': 'Todo Bueno',
    }).forEach(([k, v]) => { fila[col(k)] = v; });
    const [x] = leerPlanilla([...filas, fila], new Map([['TSKL46', auto]]));
    expect(x.fila).toBe(filas.length + 1);
    expect(x.entrada.plan).toBe('dto');
    expect(x.entrada.campos).toMatchObject({ v_marca: 'Dongfeng', v_vin: 'LGXCD4CB1S0000002', m_canon: '$242.000', m_mensual: '$1.145.000', f_inicio: '2026-12-14' });
    expect(x.entrada.campos.m_inicial).toBe('$419.000');
    expect(x.entrada.acta.e).toEqual(ESTADO.map(() => 'Bueno'));
    expect(revisar(x.entrada).errores).toEqual([]);
  });
});

describe('plantillas Word', () => {
  for (const plan of ['flexi', 'dto']) {
    it(`${plan}: llena todas las etiquetas`, async () => {
      const campos = { ...camposIniciales('2026-12-13'), ...conductor, ...camposDeAuto(auto), v_motor: 'TZ200XSB', v_km: '980 km', m_mensual: '$1.145.000', s_nombre: 'Pedro Rojas', s_rut: '12.345.678-5' };
      const r = revisar({ plan, campos });
      const txt = textoDocx(await generarWord({ plan, campos: r.campos, acta: actaVacia() }, { g_rep_civil: 'casado', g_rep_prof: 'ingeniero' }));
      expect(txt).not.toMatch(/\{[a-z_0-9]+\}/);
      expect(txt).toContain('MARÍA JOSÉ ROJAS DÍAZ');
      expect(txt).toContain('22.222.222-2');
      expect(txt).toContain('LGXCD4CB1S0000002');
      expect(txt).toContain('13 de diciembre de 2026');
    });
  }
});
