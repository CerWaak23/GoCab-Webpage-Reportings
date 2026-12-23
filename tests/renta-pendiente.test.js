import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync('public/reports/fleet-debt-report.html', 'utf8');
const pendiente = new Function(`${html.match(/function rentaPendiente\([\s\S]*?\r?\n\}/)[0]}; return rentaPendiente;`)();
const fila = (nameNorm, balance) => ({ nameNorm, renta: { balance, balanceAl: '2026-12-23T15:48:00Z' } });

describe('renta y/o membresía por cobrar', () => {
  it('suma solo los balances negativos; el saldo a favor de uno no baja la deuda de otro', () => {
    expect(pendiente([fila('A', -242000), fila('B', 50000), fila('C', 0), fila('D', -10000)]))
      .toMatchObject({ deudores: 2, monto: 252000, conDato: 4, sinDato: 0 });
  });
  it('quien tiene dos autos cuenta una vez', () => {
    expect(pendiente([fila('A', -100), fila('A', -100)])).toMatchObject({ deudores: 1, monto: 100, conDato: 1 });
  });
  it('sin balance no se da por pagado', () => {
    expect(pendiente([fila('A', null), { nameNorm: 'B', renta: null }])).toMatchObject({ deudores: 0, conDato: 0, sinDato: 2 });
  });
  it('la lista suma lo mismo que la tarjeta, del que más debe al que menos', () => {
    const r = pendiente([fila('A', -100), { ...fila('B', -300), coordinador: 'X', patente: 'AA11' }, { ...fila('B', -300), patente: 'BB22' }, fila('C', null), fila('D', 5)]);
    expect(r.lista).toEqual([{ drv: 'B', coord: 'X', autos: ['AA11', 'BB22'], monto: 300 }, { drv: 'A', coord: '', autos: [], monto: 100 }]);
    expect(r.lista.reduce((a, x) => a + x.monto, 0)).toBe(r.monto);
    expect(r.sinBalance).toEqual(['C']);
  });
});
