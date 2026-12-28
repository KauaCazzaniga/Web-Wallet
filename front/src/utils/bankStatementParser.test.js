import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { parseBankStatement } from './bankStatementParser';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: { post: vi.fn() },
}));

// ── Respostas mock ──────────────────────────────────────────────────────────

const TRANSACAO_VALIDA = {
  data: '2026-01-06',
  descricao: 'COMPRA SUPERMERCADO',
  valor: 250.00,
  tipo: 'despesa',
  valor_original: '06/01 COMPRA SUPERMERCADO 250,00',
};

const respGroq = () => ({
  choices: [{ message: { content: JSON.stringify({
    banco: 'Banco Teste',
    periodo: { inicio: '2026-01-01', fim: '2026-01-31' },
    transacoes: [TRANSACAO_VALIDA],
    total_transacoes: 1,
    observacoes: null,
  }) } }],
});

const respGemini = () => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify({
    banco: 'Banco Teste',
    periodo: { inicio: '2026-01-01', fim: '2026-01-31' },
    transacoes: [TRANSACAO_VALIDA],
    total_transacoes: 1,
    observacoes: null,
  }) }] } }],
});

// ── Entradas de teste ────────────────────────────────────────────────────────

// Texto com apenas 1 transação detectável em 6 blocos candidatos.
// taxaLeitura = 1/6 ≈ 0.17 < 0.35 → aceitarResultadoLocal retorna false → força chamadas de IA.
// compactarTextoParaIA retorna texto não vazio (todas as linhas têm data + valor).
const TEXTO_AMBIGUO = [
  '01/01 150,00',               // sem descrição → descricao vazia → null
  '02/01 0,00',                 // valor zero → null
  '03/01 0,00',
  '04/01 0,00',
  '05/01 0,00',
  '06/01 COMPRA SUPERMERCADO 250,00',  // válida
].join('\n');

// Texto com muitas transações claras → parser local é suficiente.
const TEXTO_SANTANDER = [
  '01/12 DEBITO VISA ELECTRON 49,90- SALDO 450,10',
  '02/12 PIX RECEBIDO SALARIO 3000,00 SALDO 3450,10',
  '03/12 COMPRA SUPERMERCADO 150,00- SALDO 3300,10',
  '04/12 PAGAMENTO BOLETO 200,00- SALDO 3100,10',
  '05/12 COMPRA FARMACIA 80,00- SALDO 3020,10',
  '06/12 COMPRA RESTAURANTE 60,00- SALDO 2960,10',
  '07/12 PIX ENVIADO ALUGUEL 1200,00- SALDO 1760,10',
  '08/12 COMPRA COMBUSTIVEL 120,00- SALDO 1640,10',
].join('\n');

// Extrato Consolidado do Santander: após a movimentação vêm tabelas secundárias
// (saldo diário, cópia das compras no cartão, comprovantes de PIX e índices
// econômicos). O parser local deve parar na movimentação e ignorar o resto, senão
// importa dezenas de duplicatas e ruídos como se fossem transações.
const TEXTO_SANTANDER_CONSOLIDADO = [
  'Movimentação',
  '01/09 DEBITO VISA ELECTRON BRASIL 402474 19,96- 1.726,41',
  '01/09 UBER .TRIP HELP.UBE',
  '15/09 CREDITO DE SALARIO 010915 1.158,02',
  '30/09 CREDITO DE SALARIO 010930 1.073,72 1.384,46',
  'Se você não tem Limite da Conta e a sua conta ficou com saldo devedor, cobrança de juros',
  'Saldos por Período',
  '01 1.726,41 0,00 0,00 0,00 0,00 0,00 1.726,41',
  '30 1.384,46 0,00 0,00 0,00 0,00 0,00 1.384,46',
  'Compras com Cartão de Débito',
  '01/09 4893.5180 UBER *TRIP HELP.UBER.COM 19,96',
  'Comprovantes de Pagamento',
  '04/09 INTERNET BANKING PIX MOVIDA 289,16',
  'Índices Econômicos / Financeiros',
  'CDI SETEMBRO 1,03 10,44 14,34',
].join('\n');

beforeEach(() => {
  vi.clearAllMocks();
});

// ── Corte das seções secundárias do Santander ────────────────────────────────

describe('parseBankStatement — corte de seções secundárias (Santander)', () => {
  it('extrai apenas a movimentação, ignorando saldo diário, duplicatas e índices', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER_CONSOLIDADO);

    expect(api.post).not.toHaveBeenCalled();
    // 3 lançamentos reais: 1 débito + 2 créditos de salário (a 2ª linha 01/09 é
    // continuação da descrição, não uma transação nova).
    expect(resultado.transacoes).toHaveLength(3);
  });

  it('nao importa a cópia da compra vinda de "Compras com Cartão de Débito"', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER_CONSOLIDADO);

    const comprasCartao = resultado.transacoes.filter((t) => /UBER \*TRIP/i.test(t.descricao));
    expect(comprasCartao).toHaveLength(0);
  });

  it('nao importa linhas de índices econômicos (CDI/IPCA) como transações', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER_CONSOLIDADO);

    const indices = resultado.transacoes.filter((t) => /\bCDI\b|SETEMBRO/i.test(t.descricao));
    expect(indices).toHaveLength(0);
  });

  it('mantém o crédito de salário de fim de mês como receita (rodapé legal não contamina)', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER_CONSOLIDADO);

    const salarios = resultado.transacoes.filter((t) => /CREDITO DE SALARIO/i.test(t.descricao));
    expect(salarios).toHaveLength(2);
    expect(salarios.every((t) => t.tipo === 'receita')).toBe(true);
    // O valor do último salário é o crédito (1.073,72), nunca o saldo (1.384,46).
    expect(salarios.some((t) => t.valor === 1073.72)).toBe(true);
    expect(resultado.transacoes.some((t) => t.valor === 1384.46)).toBe(false);
  });
});

// ── Fechamento do "Extrato de Conta Corrente" (Santander) ────────────────────

describe('parseBankStatement — fechamento do Extrato de Conta Corrente (Santander)', () => {
  const CABECALHO = 'Data Descrição Docto Situação Crédito (R$) Débito (R$) Saldo (R$)';
  const TEXTO = [
    'EXTRATO DE CONTA CORRENTE',
    CABECALHO,
    '10/12/2026 PIX RECEBIDO FULANO DE TAL 123456 500,00 1.500,00',
    '1/2',
    CABECALHO,
    '05/12/2026 PIX ENVIADO BELTRANO 123457 -100,00 1.000,00',
    'Saldo anterior',
    'Data Saldo (R$)',
    '1.100,00',
    '04/12/2026',
    '2/2',
    'EXTRATO DE CONTA CORRENTE',
    'FULANO DE TAL Agência e Conta: 0001 / 01000000-1',
    'R$ 1.500,00',
    'Saldo de conta corrente',
    'R$ 0,00',
    'Saldo bloqueado',
  ].join('\n');

  it('não transforma os saldos do fechamento em receitas', async () => {
    const { transacoes } = await parseBankStatement(TEXTO);
    expect(transacoes.map((t) => [t.tipo, t.valor])).toEqual([['receita', 500], ['despesa', 100]]);
  });

  it('continua lendo após o cabeçalho repetido na troca de página', async () => {
    const { transacoes } = await parseBankStatement(TEXTO);
    expect(transacoes.at(-1).data).toBe('2026-12-05');
  });
});

// ── Texto vazio ──────────────────────────────────────────────────────────────

describe('parseBankStatement — texto vazio ou invalido', () => {
  it('lanca erro para string vazia', async () => {
    await expect(parseBankStatement('')).rejects.toThrow('Nenhuma transacao identificada neste extrato');
  });

  it('lanca erro para undefined', async () => {
    await expect(parseBankStatement(undefined)).rejects.toThrow('Nenhuma transacao identificada neste extrato');
  });

  it('nao chama nenhuma API quando texto e vazio', async () => {
    await expect(parseBankStatement('')).rejects.toThrow();
    expect(api.post).not.toHaveBeenCalled();
  });
});

// ── Parser local suficiente ──────────────────────────────────────────────────

describe('parseBankStatement — parser local suficiente', () => {
  it('retorna resultado sem chamar API quando parser local tem confianca alta', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER);

    expect(api.post).not.toHaveBeenCalled();
    expect(resultado.transacoes.length).toBeGreaterThan(0);
  });

  it('resultado local possui campos esperados', async () => {
    const resultado = await parseBankStatement(TEXTO_SANTANDER);

    expect(resultado).toMatchObject({
      transacoes: expect.arrayContaining([
        expect.objectContaining({
          data: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          descricao: expect.any(String),
          valor: expect.any(Number),
          tipo: expect.stringMatching(/^(receita|despesa)$/),
        }),
      ]),
    });
  });
});

// ── Fallback de providers ────────────────────────────────────────────────────

describe('parseBankStatement — cadeia de fallback', () => {
  it('tenta Groq quando Gemini falha com erro nao-429 (comportamento novo)', async () => {
    api.post.mockImplementation((url) => {
      if (url.includes('gemini')) {
        return Promise.reject({ response: { status: 500, data: { error: 'Internal Server Error' } } });
      }
      return Promise.resolve({ data: respGroq() });
    });

    const resultado = await parseBankStatement(TEXTO_AMBIGUO);

    const urls = api.post.mock.calls.map(([url]) => url);
    expect(urls).toContain('/ai/gemini');
    expect(urls).toContain('/ai/groq');
    expect(resultado.transacoes.length).toBeGreaterThan(0);
  });

  it('tenta Groq quando Gemini falha com 429', async () => {
    api.post.mockImplementation((url) => {
      if (url.includes('gemini')) {
        return Promise.reject({ response: { status: 429, data: { error: 'Rate limit' } } });
      }
      return Promise.resolve({ data: respGroq() });
    });

    const resultado = await parseBankStatement(TEXTO_AMBIGUO);

    const urls = api.post.mock.calls.map(([url]) => url);
    expect(urls).toContain('/ai/groq');
    expect(resultado.transacoes.length).toBeGreaterThan(0);
  });

  it('nao chama Mistral quando Groq tem sucesso', async () => {
    api.post.mockImplementation((url) => {
      if (url.includes('gemini')) {
        return Promise.reject({ response: { status: 500, data: {} } });
      }
      if (url.includes('groq')) {
        return Promise.resolve({ data: respGroq() });
      }
      return Promise.resolve({ data: respGroq() });
    });

    await parseBankStatement(TEXTO_AMBIGUO);

    const urls = api.post.mock.calls.map(([url]) => url);
    expect(urls).not.toContain('/ai/mistral');
  });

  it('tenta Mistral quando Gemini e Groq falham', async () => {
    const respMistral = {
      choices: [{ message: { content: JSON.stringify({
        transacoes: [TRANSACAO_VALIDA],
      }) } }],
    };

    api.post.mockImplementation((url) => {
      if (url.includes('gemini') || url.includes('groq')) {
        return Promise.reject({ response: { status: 500, data: {} } });
      }
      return Promise.resolve({ data: respMistral });
    });

    const resultado = await parseBankStatement(TEXTO_AMBIGUO);

    const urls = api.post.mock.calls.map(([url]) => url);
    expect(urls).toContain('/ai/mistral');
    expect(resultado.transacoes.length).toBeGreaterThan(0);
  });

  it('nao chama Groq nem Mistral quando Gemini tem sucesso', async () => {
    api.post.mockResolvedValue({ data: respGemini() });

    await parseBankStatement(TEXTO_AMBIGUO);

    const urls = api.post.mock.calls.map(([url]) => url);
    expect(urls).not.toContain('/ai/groq');
    expect(urls).not.toContain('/ai/mistral');
  });

  it('retorna fallback local quando todos os providers falham mas parser local tem dados', async () => {
    api.post.mockRejectedValue({ response: { status: 502, data: {} } });

    // TEXTO_AMBIGUO tem 1 transação detectada pelo parser local
    const resultado = await parseBankStatement(TEXTO_AMBIGUO);

    expect(resultado.transacoes).toBeDefined();
    expect(resultado.transacoes.length).toBeGreaterThanOrEqual(1);
    // Observação indica que foi o parser local como fallback
    expect(resultado.observacoes).toContain('parser local');
  });
});

describe('parseBankStatement — compras iguais no mesmo dia', () => {
  it('são duas, e as duas chegam à revisão', async () => {
    const { transacoes } = await parseBankStatement([
      '05/03/2026 COMPRA ONIBUS 5,00-', '05/03/2026 COMPRA ONIBUS 5,00-', '06/03/2026 COMPRA PADARIA 12,00-',
    ].join('\n'));
    expect(transacoes.map((t) => t.valor)).toEqual([5, 5, 12]);
  });
});

describe('parseBankStatement — ano das datas sem ano', () => {
  const LINHAS = { '12': '28/12 COMPRA MERCADO 50,00-', '01': '03/01 COMPRA PADARIA 12,00-', '05': '10/05 COMPRA FARMACIA 30,00-' };
  const datas = async (cabecalho, ...meses) =>
    (await parseBankStatement([cabecalho, ...meses.map((m) => LINHAS[m])].join('\n'))).transacoes.map((t) => t.data);
  beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-10T12:00:00Z'), toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  it('na virada, dezembro é do ano anterior e janeiro do ano novo, em qualquer ordem', async () => {
    const cabecalho = 'Período: 20/12/2026 a 05/01/2027';
    expect(await datas(cabecalho, '12', '01')).toEqual(['2026-12-28', '2027-01-03']);
    expect(await datas(cabecalho, '01', '12')).toEqual(['2027-01-03', '2026-12-28']);
    expect(await datas('Extrato', '12', '01')).toEqual(['2026-12-28', '2027-01-03']);
  });

  it('o extrato só de dezembro, emitido em janeiro, continua em dezembro', async () => {
    expect(await datas('Emitido em 03/01/2027', '12')).toEqual(['2026-12-28']);
    expect(await datas('Extrato 2027', '12')).toEqual(['2026-12-28']);
  });

  it('extrato antigo fica no ano dele, mesmo com uma data distante no rodapé', async () => {
    expect(await datas('De 01/05/2025 a 31/05/2025. Contrato válido até 31/12/2030', '05')).toEqual(['2025-05-10']);
    expect(await datas('Extrato maio/2025', '05')).toEqual(['2025-05-10']);
  });

  it('quando quem lê é a IA, o ano também é o do extrato', async () => {
    api.post.mockResolvedValue({ data: respGemini() }); // ela respondeu 2026-01-06
    const { transacoes, periodo } = await parseBankStatement(`Período: 01/01/2027 a 09/01/2027\n${TEXTO_AMBIGUO}`);
    expect(transacoes[0].data).toBe('2027-01-06');
    expect(periodo.fim).toBe('2027-01-06');
  });
});
