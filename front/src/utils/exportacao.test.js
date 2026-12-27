// Testes: arquivos baixados em Configurações
import { describe, expect, it } from 'vitest';
import { LIMITE_DO_MES } from '../components/dashboard/dashboardUtils';
import { mesesEntre, montarCopia, montarCsv } from './exportacao';

const nomeDe = (id) => ({ ana: 'Ana', bia: 'Bia' }[id]);
const linhasDe = (csv) => csv.replace('\uFEFF', '').split('\r\n').slice(1);

describe('período', () => {
  it('inclui o primeiro e o último mês e atravessa o ano', () => {
    expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(mesesEntre('2026-11', '2026-11')).toEqual(['2026-11']);
  });
});

describe('planilha', () => {
  const lancamento = { data: '2026-11-05T00:00:00.000Z', competencia: '2026-11', descricao: 'Padaria; "da esquina"', valor: 12.5, tipo: 'despesa', categoria: 'gastos_fixos.energia', usuario_id: 'bia' };

  it('traz o dia certo, a vírgula nos centavos, o nome da conta fixa e de quem é', () => {
    expect(linhasDe(montarCsv([lancamento], nomeDe))[0])
      .toBe('2026-11-05;2026-11;"Padaria; ""da esquina""";12,5;"Despesa";"Energia elétrica";"Bia"');
  });

  it('descrição que parece fórmula chega como texto', () => {
    const csv = montarCsv(['=HYPERLINK("x")', '+55 11', '-1', '@soma'].map((descricao) => ({ ...lancamento, descricao })), nomeDe);
    linhasDe(csv).forEach((l) => expect(l.split(';')[2]).toMatch(/^"'/));
  });

  it('quebra de linha na descrição não cria outra linha', () => {
    expect(linhasDe(montarCsv([{ ...lancamento, descricao: 'Mercado\nCentral' }], nomeDe))).toHaveLength(1);
  });
});

describe('cópia completa', () => {
  it('o limite do mês sai à parte, e os das contas fixas não se misturam com os demais', () => {
    const copia = montarCopia({
      de: '2026-11', ate: '2026-11', transacoes: [], limites: { [LIMITE_DO_MES]: 4000, Lazer: 300, 'gastos_fixos.energia': 200 },
      investimentos: [{ nome: 'CDB' }], assinaturas: [{ nome: 'Música' }], categorias: [{ key: 'c1', label: 'Pet', icon: '🐾' }],
    });
    expect(copia).toMatchObject({
      limiteDoMes: 4000, metas: { Lazer: 300 }, gastosFixosMetas: { energia: 200 },
      investimentos: [{ nome: 'CDB' }], assinaturas: [{ nome: 'Música' }], categorias: [{ nome: 'Pet', icone: '🐾' }],
    });
    expect(JSON.stringify(copia)).not.toContain(LIMITE_DO_MES);
  });
});
