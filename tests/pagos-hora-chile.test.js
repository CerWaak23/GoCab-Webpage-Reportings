import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// El reporte es un HTML suelto: se saca la función de ahí mismo
const html = readFileSync('public/reports/fleet-debt-report.html', 'utf8');
const aHoraChile = new Function(`${html.match(/function aHoraChile\(iso\)\{[\s\S]*?\r?\n\}/)[0]}; return aHoraChile;`)();

describe('fecha de los pagos en hora de Chile', () => {
  it('un pago del viernes en la noche no pasa al sábado', () => {
    expect(aHoraChile('2026-12-19T01:22:56.043Z')).toBe('2026-12-18T22:22:56.000Z');
  });
  it('respeta el horario de invierno y la medianoche', () => {
    expect(aHoraChile('2026-07-04T03:30:00.000Z')).toBe('2026-07-03T23:30:00.000Z');
    expect(aHoraChile('2026-12-19T03:00:00+00:00')).toBe('2026-12-19T00:00:00.000Z');
  });
  it('no toca lo que viene sin zona o vacío', () => {
    expect(aHoraChile('2026-12-09 04:08:33')).toBe('2026-12-09 04:08:33');
    expect(aHoraChile('18/12/2026')).toBe('18/12/2026');
    expect(aHoraChile(null)).toBe(null);
  });
});
