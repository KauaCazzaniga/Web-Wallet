// Testes: o arquivo que o calendário do iPhone assina (CV-6).
import { describe, it, expect } from 'vitest';
import { montarCalendario } from './calendarioIcs.js';

const PERIODO = { de: '2026-03-01', ate: '2026-03-31', agora: new Date('2026-03-01T12:00:00Z') };
const luz = (extra) => ({ _id: 'v1', titulo: 'Luz', valor: 180.5, data: '2026-01-31', repeticao: 'mensal', avisos: [0, 1], pagos: [], ...extra });
/** Desfaz a dobra das linhas, como faz quem lê. */
const linhas = (arquivo) => arquivo.replace(/\r\n /g, '').split('\r\n');

describe('CV-6: arquivo do calendário', () => {
  it('cada vencimento é um evento de dia inteiro, no dia certo', () => {
    const l = linhas(montarCalendario([luz()], PERIODO));
    expect(l).toEqual(expect.arrayContaining(['SUMMARY:Luz', 'DTSTART;VALUE=DATE:20260331', 'DTEND;VALUE=DATE:20260401', 'UID:v1-20260331@waltrix.com.br']));
    expect(l.filter((x) => x === 'BEGIN:VEVENT')).toHaveLength(1);
  });
  it('os alertas tocam às 9h: na véspera e no dia', () => {
    const l = linhas(montarCalendario([luz()], PERIODO));
    expect(l.filter((x) => x.startsWith('TRIGGER'))).toEqual(['TRIGGER:-PT15H', 'TRIGGER:PT9H']);
  });
  it('o que já foi pago aparece marcado e não toca mais', () => {
    const l = linhas(montarCalendario([luz({ pagos: [{ dia: '2026-03-31' }] })], PERIODO));
    expect(l).toContain('SUMMARY:✓ Luz');
    expect(l.some((x) => x.startsWith('TRIGGER'))).toBe(false);
  });
  it('o valor só aparece para quem pediu: o título vai para a tela bloqueada', () => {
    expect(montarCalendario([luz()], PERIODO)).not.toContain('180');
    expect(linhas(montarCalendario([luz()], { ...PERIODO, mostrarValor: true }))).toContain('SUMMARY:Luz\\, R$ 180\\,50');
  });
  it('um título com quebra de linha não cria outro evento nem outra propriedade', () => {
    const l = linhas(montarCalendario([luz({ titulo: 'Luz\r\nEND:VEVENT\nURL:http://mau.exemplo;a,b\\' })], PERIODO));
    expect(l).toContain('SUMMARY:Luz\\nEND:VEVENT\\nURL:http://mau.exemplo\\;a\\,b\\\\');
    expect(l.filter((x) => x === 'END:VEVENT')).toHaveLength(1);
    expect(l.filter((x) => x.startsWith('URL:'))).toEqual(['URL:https://www.waltrix.com.br/calendario']);
  });
  it('nenhuma linha passa de 75 bytes, e a letra acentuada não é partida', () => {
    const titulo = 'Condomínio e manutenção do prédio, água, pressurização e portão';
    const arquivo = montarCalendario([luz({ titulo })], PERIODO);
    expect(Math.max(...arquivo.split('\r\n').map((x) => Buffer.byteLength(x)))).toBeLessThanOrEqual(75);
    expect(linhas(arquivo)).toContain(`SUMMARY:${titulo.replace(/,/g, '\\,')}`);
  });
  it('sem vencimentos, continua um calendário válido', () => {
    const l = linhas(montarCalendario([], PERIODO));
    expect([l[0], l.at(-2), l.at(-1)]).toEqual(['BEGIN:VCALENDAR', 'END:VCALENDAR', '']);
  });
});
