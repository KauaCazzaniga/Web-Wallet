/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CAT_ICONS, CATS as ALL_CATS, competenciaHoje } from '../components/dashboard/dashboardUtils';
import { GASTOS_FIXOS } from '../constants/gastosFixos';
import {
  criarCategoria as criarNoServidor,
  enviarCategoriasLocais,
  listarCategorias,
  removerCategoria as removerNoServidor,
  renomearCategoria as renomearNoServidor,
} from '../services/categorias';
import { enviarMetasLocais } from '../services/metas';

const LEGACY_IMPORTS_PREFIX   = '@WebWallet:imports:';
const INVESTMENTS_STORAGE_KEY = 'webwallet_investimentos';
const HIGHLIGHT_DURATION      = 3000;
const toImportKeysKey = (userKey) => `@WebWallet:import-keys:${String(userKey || 'anon').replace(/[^\w@.-]/g, '_')}`;

const HIDDEN_CATS_KEY  = (uk) => `webwallet_hidden_cats:${uk}`;
const HIDDEN_GF_KEY    = (uk) => `webwallet_hidden_gf:${uk}`;
const SEM_USUARIO      = 'anon';
const porNome = (a, b) => a.label.localeCompare(b.label, 'pt-BR');

const toLegacyImportsKey = (userKey) => `${LEGACY_IMPORTS_PREFIX}${String(userKey || 'anon').replace(/[^\w@.-]/g, '_')}`;

export const FinanceContext = createContext(null);

export const FinanceProvider = ({ children, userKey }) => {
  const legacyImportsKey = useMemo(() => toLegacyImportsKey(userKey), [userKey]);
  const [investimentos, setInvestimentos] = useState([]);
  const [highlightedIds, setHighlightedIds] = useState([]);
  const [legacyImportedTransactions, setLegacyImportedTransactions] = useState([]);
  const [investimentosHydrated, setInvestimentosHydrated] = useState(false);
  const [hiddenCatLabels, setHiddenCatLabelsRaw] = useState([]);
  const [hiddenGfKeys, setHiddenGfKeysRaw] = useState([]);
  const [hiddenHydrated, setHiddenHydrated] = useState(false);
  const [customCats, setCustomCats] = useState([]);
  const [categoriasFalharam, setCategoriasFalharam] = useState(false);
  const [importedKeys, setImportedKeys] = useState(() => new Set());
  const highlightTimerRef = useRef(null);
  // Só a carga mais recente vale: a pessoa pode sair e entrar com outra conta no meio.
  const cargaCategoriasRef = useRef(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(legacyImportsKey);
      setLegacyImportedTransactions(raw ? JSON.parse(raw) : []);
    } catch {
      setLegacyImportedTransactions([]);
    }
  }, [legacyImportsKey]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(INVESTMENTS_STORAGE_KEY);
      setInvestimentos(raw ? JSON.parse(raw) : []);
    } catch {
      setInvestimentos([]);
    } finally {
      setInvestimentosHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!investimentosHydrated) return;
    localStorage.setItem(INVESTMENTS_STORAGE_KEY, JSON.stringify(investimentos));
  }, [investimentos, investimentosHydrated]);

  // Metas que só existiam neste navegador vão para o servidor. Falha não incomoda ninguém: elas
  // continuam guardadas e a próxima abertura tenta de novo.
  useEffect(() => {
    if (userKey === SEM_USUARIO) return;
    enviarMetasLocais(userKey, competenciaHoje()).catch(() => {});
  }, [userKey]);

  useEffect(() => {
    try {
      const hc = localStorage.getItem(HIDDEN_CATS_KEY(userKey));
      const hg = localStorage.getItem(HIDDEN_GF_KEY(userKey));
      setHiddenCatLabelsRaw(hc ? JSON.parse(hc) : []);
      setHiddenGfKeysRaw(hg ? JSON.parse(hg) : []);
    } catch {
      setHiddenCatLabelsRaw([]);
      setHiddenGfKeysRaw([]);
    } finally {
      setHiddenHydrated(true);
    }
  }, [userKey]);

  useEffect(() => {
    if (!hiddenHydrated) return;
    localStorage.setItem(HIDDEN_CATS_KEY(userKey), JSON.stringify(hiddenCatLabels));
  }, [hiddenCatLabels, hiddenHydrated, userKey]);

  useEffect(() => {
    if (!hiddenHydrated) return;
    localStorage.setItem(HIDDEN_GF_KEY(userKey), JSON.stringify(hiddenGfKeys));
  }, [hiddenGfKeys, hiddenHydrated, userKey]);

  // ── Categorias personalizadas (servidor) ─────────────────────────────────
  const recarregarCategorias = useCallback(async () => {
    cargaCategoriasRef.current += 1;
    const carga = cargaCategoriasRef.current;
    if (userKey === SEM_USUARIO) {
      setCustomCats([]);
      setCategoriasFalharam(false);
      return;
    }
    const { pendentes, recusadas } = await enviarCategoriasLocais(userKey);
    let doServidor = null;
    try { doServidor = await listarCategorias(); } catch { /* sinalizado abaixo */ }
    if (carga !== cargaCategoriasRef.current) return;

    setCategoriasFalharam(!doServidor || pendentes.length > 0);
    setCustomCats((atuais) => {
      const base = doServidor || atuais;
      const nomes = new Set(base.map((c) => c.label.toLowerCase()));
      return [...base, ...pendentes.filter((c) => !nomes.has(String(c.label).toLowerCase()))];
    });
    // Nome que virou categoria do app: a padrão assume o lugar, então não pode estar oculta.
    if (recusadas.length) setHiddenCatLabelsRaw((ocultas) => ocultas.filter((nome) => !recusadas.includes(nome)));
  }, [userKey]);

  useEffect(() => {
    setCustomCats([]);
    recarregarCategorias();
  }, [recarregarCategorias]);

  /** As três devolvem erro para a tela avisar; a lista só muda depois de o servidor confirmar. */
  const criarCategoria = useCallback(async (nome, icone) => {
    const nova = await criarNoServidor(nome, icone);
    setCustomCats((atuais) => [...atuais, nova].sort(porNome));
  }, []);

  const renomearCategoria = useCallback(async (key, nome) => {
    const nova = await renomearNoServidor(key, nome);
    setCustomCats((atuais) => atuais.map((c) => (c.key === key ? nova : c)).sort(porNome));
  }, []);

  const removerCategoria = useCallback(async (key) => {
    await removerNoServidor(key);
    setCustomCats((atuais) => atuais.filter((c) => c.key !== key));
  }, []);

  // ── Import keys (deduplicação persistida) ────────────────────────────────
  useEffect(() => {
    try {
      const raw = localStorage.getItem(toImportKeysKey(userKey));
      setImportedKeys(raw ? new Set(JSON.parse(raw)) : new Set());
    } catch {
      setImportedKeys(new Set());
    }
  }, [userKey]);

  useEffect(() => () => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
  }, []);

  const ativarDestaques = (ids) => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }

    setHighlightedIds(ids);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedIds([]);
    }, HIGHLIGHT_DURATION);
  };

  const importTransactionsBatch = useCallback(async (transactions = []) => {
    const ids = transactions
      .map((transaction) => transaction?._id)
      .filter(Boolean);

    ativarDestaques(ids);
    return transactions;
  }, []);

  /**
   * Persiste um conjunto de chaves de transações já importadas no localStorage.
   * Usado para deduplicação cross-session ao re-importar o mesmo extrato.
   * @param {string[]} keys - chaves geradas por gerarChaveTransacao()
   */
  const addImportedKeys = useCallback((keys = []) => {
    setImportedKeys((current) => {
      const next = new Set(current);
      keys.forEach((k) => next.add(k));
      try {
        localStorage.setItem(toImportKeysKey(userKey), JSON.stringify([...next]));
      } catch {
        // Ignora falha de escrita no localStorage
      }
      return next;
    });
  }, [userKey]);

  const adicionarAporte = useCallback((mes, valor, descricao = '') => {
    const mesNormalizado = String(mes || '').slice(0, 7);
    const valorNumerico = Number(valor || 0);

    if (!/^\d{4}-\d{2}$/.test(mesNormalizado)) {
      throw new Error('Informe um mês válido para o aporte.');
    }

    if (!Number.isFinite(valorNumerico) || valorNumerico <= 0) {
      throw new Error('Informe um valor válido para o aporte.');
    }

    if (investimentos.some((investimento) => investimento.mes === mesNormalizado)) {
      throw new Error('Já existe um aporte registrado para este mês.');
    }

    const novoAporte = {
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mes: mesNormalizado,
      valor: valorNumerico,
      descricao: String(descricao || '').trim(),
    };

    setInvestimentos((current) => [...current, novoAporte].sort((a, b) => b.mes.localeCompare(a.mes)));

    return novoAporte;
  }, [investimentos]);

  const clearLegacyImportedTransactions = useCallback(() => {
    setLegacyImportedTransactions([]);
    try {
      localStorage.removeItem(legacyImportsKey);
    } catch {
      // Ignora falha ao limpar o legado local.
    }
  }, [legacyImportsKey]);

  const setHiddenCatLabels = useCallback((updated) => setHiddenCatLabelsRaw(updated), []);
  const setHiddenGfKeys    = useCallback((updated) => setHiddenGfKeysRaw(updated), []);

  const visibleCatIcons = useMemo(() => {
    const base = Object.fromEntries(Object.entries(CAT_ICONS).filter(([k]) => !hiddenCatLabels.includes(k)));
    customCats.forEach(c => { base[c.label] = c.icon; });
    return base;
  }, [hiddenCatLabels, customCats]);

  const visibleCats = useMemo(() => [
    // Categoria personalizada com o mesmo nome de uma padrão vence, para não aparecer duas vezes.
    ...ALL_CATS.filter(c => !hiddenCatLabels.includes(c) && !customCats.some(({ label }) => label === c)),
    ...customCats.map(c => c.label),
  ], [hiddenCatLabels, customCats]);

  const visibleGastosFix = useMemo(() =>
    GASTOS_FIXOS.filter(gf => !hiddenGfKeys.includes(gf.key)),
  [hiddenGfKeys]);

  const editarAporte = useCallback((id, { valor, descricao } = {}) => {
    const valorNumerico = Number(valor || 0);

    if (!Number.isFinite(valorNumerico) || valorNumerico <= 0) {
      throw new Error('Informe um valor válido para o aporte.');
    }

    setInvestimentos((current) =>
      current.map((inv) =>
        inv.id === id
          ? { ...inv, valor: valorNumerico, descricao: String(descricao || '').trim() }
          : inv,
      ),
    );
  }, []);

  const removerAporte = useCallback((id) => {
    setInvestimentos((current) => current.filter((inv) => inv.id !== id));
  }, []);

  const value = useMemo(() => ({
    investimentos,
    highlightedIds,
    legacyImportedTransactions,
    importedKeys,
    importTransactionsBatch,
    addImportedKeys,
    adicionarAporte,
    editarAporte,
    removerAporte,
    clearLegacyImportedTransactions,
    hiddenCatLabels,
    hiddenGfKeys,
    setHiddenCatLabels,
    setHiddenGfKeys,
    visibleCatIcons,
    visibleCats,
    visibleGastosFix,
    customCats,
    categoriasFalharam,
    recarregarCategorias,
    criarCategoria,
    renomearCategoria,
    removerCategoria,
  }), [
    adicionarAporte, addImportedKeys, clearLegacyImportedTransactions,
    highlightedIds, importTransactionsBatch, importedKeys, investimentos,
    legacyImportedTransactions, editarAporte, removerAporte,
    hiddenCatLabels, hiddenGfKeys, setHiddenCatLabels, setHiddenGfKeys,
    visibleCatIcons, visibleCats, visibleGastosFix, customCats, categoriasFalharam,
    recarregarCategorias, criarCategoria, renomearCategoria, removerCategoria,
  ]);

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => {
  const context = useContext(FinanceContext);

  if (!context) {
    throw new Error('useFinance precisa ser usado dentro de FinanceProvider.');
  }

  return context;
};
