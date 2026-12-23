import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync('public/reports/fleet-debt-report.html', 'utf8');
const separar = new Function(`${html.match(/function separarImpago\([\s\S]*?\r?\n\}/)[0]}; return separarImpago;`)();

describe('a quién cobrarle el impago de una semana', () => {
  it('boletas pagadas y pago contado en otra semana: no se cobra', () => {
    expect(separar({ cargado: 42870, cubierto: 29880 }, 0, [1])).toEqual({ grupo: 'pagaron', monto: 12990, despues: [1] });
  });
  it('boletas sin pagar: se cobra el monto de las boletas, aunque la tarjeta la dé por cubierta', () => {
    expect(separar({ cargado: 32000, cubierto: 32000 }, 31936, [])).toEqual({ grupo: 'cobrar', monto: 31936 });
  });
  it('lo que pasó a un plan no se cobra, la cuota sí', () => {
    expect(separar({ cargado: 0, cubierto: 0, planAparte: 5000 }, 5000, [])).toBe(null);
    expect(separar({ cargado: 9000, cubierto: 2000, planCuota: 9000 }, 0, [])).toEqual({ grupo: 'cobrar', monto: 7000 });
  });
  it('todo al día: no sale', () => {
    expect(separar({ cargado: 100, cubierto: 100 }, 0, [])).toBe(null);
  });
});
