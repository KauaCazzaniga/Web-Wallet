// Hook: useTransactions
// Responsabilidade: extrato do mês selecionado e CRUD de transações
// Depende de: api, services/extratos (cache compartilhado), dashboardUtils

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import api from '../services/api';
import { aoLimparExtratos, limparExtratos, obterExtrato, ultimoExtrato } from '../services/extratos';
import {
  competenciaHoje,
  formatarCompetencia,
  getTransactionCompetencia,
  sortTransactionsByDateDesc,
} from '../components/dashboard/dashboardUtils';

const SEM_TRANSACOES = [];
const SEM_EXCLUSAO = { open: false, id: null };

/**
 * @param {string} mesSelecionado - "YYYY-MM" do mês ativo
 * @param {{ notify: Function, onMesesChanged: Function }} opts
 * @returns {{ transacoesMes, limites, temDados, erro, initialLoading, loadingMes, saving,
 *             delConfirm, fetchMesSelecionado, clearCache, addTransaction, editTransaction,
 *             requestDelete, cancelDelete, confirmDelete }}
 *          `erro`: a última carga do mês falhou. `temDados`: há extrato do mês para mostrar, ainda
 *          que seja o anterior à falha. `limites` é null enquanto não houver dados.
 */
export function useTransactions(mesSelecionado, { notify, onMesesChanged }) {
  // { mes, extrato }: guardar o mês junto impede mostrar os números de um mês sob o nome de outro.
  const [carregado, setCarregado] = useState(null);
  const [erro, setErro] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMes, setLoadingMes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [delConfirm, setDelConfirm] = useState(SEM_EXCLUSAO);
  // Some da lista enquanto o servidor confirma a exclusão.
  const [excluindoId, setExcluindoId] = useState(null);

  // Só a resposta do pedido mais recente vale: trocar de mês rápido não pode misturar os dois.
  const pedidoRef = useRef(0);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  /** @returns {Promise<boolean>} se o extrato foi carregado */
  const fetchMesSelecionado = useCallback(async ({ silent = false, skipCache = false } = {}) => {
    pedidoRef.current += 1;
    const pedido = pedidoRef.current;
    const atual = () => pedido === pedidoRef.current;

    if (!silent) setLoadingMes(true);
    try {
      const extrato = await obterExtrato(mesSelecionado, { ignorarCache: skipCache });
      if (!atual()) return true;
      setCarregado({ mes: mesSelecionado, extrato });
      setErro(false);
      return true;
    } catch {
      if (!atual()) return false;
      const reserva = ultimoExtrato(mesSelecionado);
      if (reserva) setCarregado({ mes: mesSelecionado, extrato: reserva });
      setErro(true);
      return false;
    } finally {
      if (atual()) {
        setInitialLoading(false);
        setLoadingMes(false);
      }
    }
  }, [mesSelecionado]);

  useEffect(() => { fetchMesSelecionado(); }, [fetchMesSelecionado]);

  // Mutação feita em outro lugar (metas, categorias) também atualiza esta tela.
  useEffect(
    () => aoLimparExtratos(() => fetchMesSelecionado({ silent: true })),
    [fetchMesSelecionado],
  );

  useEffect(() => () => { pedidoRef.current += 1; }, []);

  // ── Derivados ──────────────────────────────────────────────────────────────

  const extrato = carregado?.mes === mesSelecionado ? carregado.extrato : null;
  const transacoes = extrato?.transacoes || SEM_TRANSACOES;

  const transacoesMes = useMemo(
    () => transacoes.filter((tx) => tx._id !== excluindoId).sort(sortTransactionsByDateDesc),
    [transacoes, excluindoId],
  );

  /** Invalida o cache e espera o mês recarregar. Compartilha o pedido disparado pelo aviso. */
  const recarregar = useCallback(() => {
    limparExtratos();
    return fetchMesSelecionado({ silent: true });
  }, [fetchMesSelecionado]);

  // ── Adicionar ──────────────────────────────────────────────────────────────

  /**
   * Envia uma transação para a API. O mês dela é o da data. Retorna true em caso de sucesso.
   * @param {{ tipo, valor, descricao, categoria, data?: string }} form - `data` em "YYYY-MM-DD"
   */
  const addTransaction = useCallback(async ({ data, ...form }) => {
    const competencia = data ? data.slice(0, 7) : mesSelecionado || competenciaHoje();
    setSaving(true);
    try {
      await api.post('/wallet/transacao', {
        ...form,
        descricao: form.descricao.trim(),
        valor: Number(form.valor),
        competencia,
        ...(data ? { data_hora: data } : {}),
      });
      await recarregar();
      onMesesChanged();
      notify(competencia === mesSelecionado
        ? 'Transação registrada!'
        : `Transação registrada em ${formatarCompetencia(competencia)}.`);
      return true;
    } catch (err) {
      notify(err?.response?.data?.erro || 'Erro ao salvar transação', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }, [mesSelecionado, notify, onMesesChanged, recarregar]);

  // ── Editar ───────────────────────────────────────────────────────────────

  /**
   * Atualiza uma transação existente (PATCH parcial). Retorna true em caso de sucesso.
   * @param {string} id - _id da transação
   * @param {{ categoria?, valor?, data_hora?, descricao?, tipo? }} changes
   */
  const editTransaction = useCallback(async (id, changes) => {
    setSaving(true);
    try {
      await api.patch(`/wallet/transacao/${id}`, changes);
      await recarregar();
      onMesesChanged();
      notify('Transação atualizada!');
      return true;
    } catch (err) {
      notify(err?.response?.data?.erro || 'Erro ao atualizar transação', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }, [notify, onMesesChanged, recarregar]);

  // ── Excluir ────────────────────────────────────────────────────────────────

  const requestDelete = useCallback((tx) => setDelConfirm({ open: true, id: tx?._id }), []);
  const cancelDelete = useCallback(() => setDelConfirm(SEM_EXCLUSAO), []);

  const confirmDelete = useCallback(async () => {
    const { id } = delConfirm;
    const tx = transacoes.find((t) => t._id === id);
    setExcluindoId(id);
    setDelConfirm(SEM_EXCLUSAO);
    try {
      await api.delete(`/wallet/transacao/${id}`, {
        data: { competencia: getTransactionCompetencia(tx) || mesSelecionado || competenciaHoje() },
      });
      const atualizou = await recarregar();
      // Sem o extrato novo, a lista guardada ainda tem a transação: ela segue escondida.
      if (atualizou) setExcluindoId(null);
      notify('Transação removida!');
    } catch (err) {
      setExcluindoId(null);
      recarregar();
      notify(err?.response?.data?.erro || 'Não foi possível excluir a transação. Tente de novo.', 'error');
    }
  }, [delConfirm, transacoes, mesSelecionado, notify, recarregar]);

  return {
    transacoesMes,
    limites: extrato?.limites || null,
    temDados: Boolean(extrato),
    erro,
    initialLoading,
    loadingMes,
    saving,
    delConfirm,
    fetchMesSelecionado,
    clearCache: limparExtratos,
    addTransaction,
    editTransaction,
    requestDelete,
    cancelDelete,
    confirmDelete,
  };
}
