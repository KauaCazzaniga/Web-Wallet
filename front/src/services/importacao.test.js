// Testes: importação de extrato
// Domínio: Lancamento de PDF: nada em dobro, aporte sempre com destino, e as importações antigas do navegador.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from './api';
import { esquecerExtratos } from './extratos';
import { aplicarAprendidas, gravarImportacao, migrarImportacoesLocais, semDestino } from './importacao';

vi.mock('./api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const linha = (extra) => ({ idLocal: 'l1', incluir: true, tipo: 'despesa', categoria: 'Lazer', valor: '50', descricao: 'Cinema', data: '2026-11-05', ...extra });
const enviadas = () => api.post.mock.calls[0]?.[1].transacoes;

beforeEach(() => {
  vi.clearAllMocks();
  esquecerExtratos();
  api.get.mockResolvedValue({ data: { transacoes: [{ _id: '1', tipo: 'despesa', categoria: 'Lazer', valor: 50, descricao: 'Cinema', data: '2026-11-05T00:00:00.000Z' }], limites: {} } });
  api.post.mockImplementation(async (_, { transacoes }) => ({ data: { transacoes } }));
});

describe('Importar um extrato', () => {
  it('aporte marcado sem destino segura a importação; desmarcado, não (RW-1)', () => {
    const aporte = linha({ categoria: 'Investimentos' });
    expect(semDestino([aporte, linha({ idLocal: 'l2' })], {})).toEqual([aporte]);
    expect(semDestino([aporte], { l1: { novoDestino: {} } })).toEqual([]);
    expect(semDestino([{ ...aporte, incluir: false }], {})).toEqual([]);
  });

  it('grava só as linhas marcadas, no mês da data', async () => {
    const { chaves } = await gravarImportacao([linha(), linha({ idLocal: 'l2', incluir: false })], {});
    expect(enviadas()).toEqual([expect.objectContaining({ descricao: 'Cinema', valor: 50, competencia: '2026-11', data_hora: '2026-11-05' })]);
    expect(chaves).toHaveLength(1);
  });

  it('destino só acompanha linha que continua sendo aporte', async () => {
    await gravarImportacao([linha()], { l1: { novoDestino: { nome: 'CDB' } } });
    expect(enviadas()[0]).not.toHaveProperty('novoDestino');
  });
});

describe('Categoria aprendida no extrato (EC-10)', () => {
  const linhas = [linha({ descricao: 'Padaria Aurora' }), linha({ idLocal: 'l2', descricao: 'Pix Carlos Lima', categoria: 'Outros' })];

  it('entra no lugar da deduzida, só nas linhas que a casa já ensinou', async () => {
    api.post.mockResolvedValue({ data: { sugestoes: [null, 'Saúde'] } });
    const [padaria, pix] = await aplicarAprendidas(linhas);
    expect(padaria).toEqual(linhas[0]);
    expect(pix).toMatchObject({ categoria: 'Saúde', aprendida: true });
    // Só o necessário para achar a regra sai daqui.
    expect(api.post).toHaveBeenCalledWith('/regras-categoria/sugerir', { lancamentos: [
      { descricao: 'Padaria Aurora', tipo: 'despesa' }, { descricao: 'Pix Carlos Lima', tipo: 'despesa' },
    ] });
  });

  it('sem resposta do servidor, a importação segue com a categoria deduzida', async () => {
    api.post.mockRejectedValue(new Error('rede'));
    expect(await aplicarAprendidas(linhas)).toEqual(linhas);
  });
});

describe('Importações antigas guardadas no navegador', () => {
  const antiga = (extra) => ({ tipo: 'despesa', categoria: 'Lazer', valor: 50, descricao: 'Cinema', data: '2026-11-05', ...extra });

  it('leva só o que o servidor não tem e apaga do navegador', async () => {
    const apagar = vi.fn();
    await migrarImportacoesLocais([antiga(), antiga({ descricao: 'Teatro' })], apagar);
    expect(enviadas().map((t) => t.descricao)).toEqual(['Teatro']);
    expect(apagar).toHaveBeenCalledOnce();
  });

  it('sem conseguir conferir o mês, não grava nem apaga', async () => {
    api.get.mockRejectedValue(new Error('rede'));
    const apagar = vi.fn();
    await expect(migrarImportacoesLocais([antiga()], apagar)).rejects.toThrow();
    expect(api.post).not.toHaveBeenCalled();
    expect(apagar).not.toHaveBeenCalled();
  });

  it('se o servidor recusar, o que está no navegador fica', async () => {
    api.post.mockRejectedValue(new Error('500'));
    const apagar = vi.fn();
    await expect(migrarImportacoesLocais([antiga({ descricao: 'Teatro' })], apagar)).rejects.toThrow();
    expect(apagar).not.toHaveBeenCalled();
  });
});
