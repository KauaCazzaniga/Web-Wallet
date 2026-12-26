import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { carregarPagina } from './carregarPagina';

const pagina = { default: () => null };
const pedacoSumiu = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

describe('carregarPagina — recuperação depois de uma publicação nova', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    delete navigator.serviceWorker;
  });

  it('entrega a página sem recarregar quando o pedaço existe', async () => {
    const recarregar = vi.fn();
    await expect(carregarPagina(() => Promise.resolve(pagina), recarregar)()).resolves.toBe(pagina);
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('recarrega o app uma vez quando o pedaço antigo não existe mais', async () => {
    const recarregar = vi.fn();
    carregarPagina(pedacoSumiu, recarregar)();
    await vi.waitFor(() => expect(recarregar).toHaveBeenCalledOnce());
  });

  it('não entra em ciclo: se a recarga não resolveu, mostra o erro', async () => {
    const recarregar = vi.fn();
    carregarPagina(pedacoSumiu, recarregar)();
    await vi.waitFor(() => expect(recarregar).toHaveBeenCalledOnce());

    await expect(carregarPagina(pedacoSumiu, recarregar)()).rejects.toThrow(/não foi possível baixar/i);
    expect(recarregar).toHaveBeenCalledOnce();
  });

  it('volta a se recuperar em uma publicação posterior', async () => {
    const recarregar = vi.fn();
    sessionStorage.setItem('webwallet_recarga_versao', String(Date.now() - 61 * 1000));
    carregarPagina(pedacoSumiu, recarregar)();
    await vi.waitFor(() => expect(recarregar).toHaveBeenCalledOnce());
  });

  it('sem internet mostra o erro em vez de recarregar', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const recarregar = vi.fn();
    await expect(carregarPagina(pedacoSumiu, recarregar)()).rejects.toThrow(/internet/i);
    expect(recarregar).not.toHaveBeenCalled();
  });

  it('só recarrega depois que a versão nova do service worker assume', async () => {
    const novo = Object.assign(new EventTarget(), { state: 'installing' });
    const update = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: async () => ({ update, installing: novo }) },
    });
    const recarregar = vi.fn();
    carregarPagina(pedacoSumiu, recarregar)();
    await vi.waitFor(() => expect(update).toHaveBeenCalled());
    await new Promise((r) => { setTimeout(r, 20); });
    expect(recarregar).not.toHaveBeenCalled();

    novo.state = 'activated';
    novo.dispatchEvent(new Event('statechange'));
    await vi.waitFor(() => expect(recarregar).toHaveBeenCalledOnce());
  });
});
