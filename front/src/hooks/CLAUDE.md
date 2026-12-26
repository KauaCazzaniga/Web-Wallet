# hooks/

Responsabilidade: hooks reutilizáveis de lógica de estado e efeitos.

## Arquivos

### `useTransactions.js`

Gerencia estado, fetch e CRUD de transações do mês selecionado.
Recebe `mesSelecionado` ("YYYY-MM") e callbacks `{ notify, onMesesChanged, onLimitesLoaded }`.

**Cache em memória (`cacheRef`)**

O hook mantém um `Map` via `useRef` com o seguinte contrato:

| Comportamento | Regra |
|---|---|
| Cache hit (TTL < 5 min) | Retorna dados locais imediatamente, sem request HTTP |
| Cache miss | Fetch da API, armazena resultado no Map |
| `skipCache: true` | Ignora o cache e sempre busca da API |
| Toda mutação (add/delete/import) | Chama `cacheRef.current.clear()` — limpa **todos** os meses |

**Por que `clear()` e não `delete(mesSelecionado)`:**
editar a data move a transação de mês, e uma sincronização bancária grava em vários meses
de uma vez. Se apenas o mês atual fosse removido, os outros ficariam defasados dentro do TTL.

**`clearCache()`:**
Função exportada pelo hook para que handlers externos (Dashboard.jsx)
possam invalidar o cache após mutações que afetam meses diferentes do `mesSelecionado`
(ex: `handleSaveInvestment`, `handleConfirmImport`).

**Ciclo de vida do cache:**
O cache é por instância do hook — é destruído ao desmontar o Dashboard.
Não há benefício cross-page (Dashboard → Relatórios → Dashboard reinicia vazio).
O benefício é exclusivamente intra-sessão: troca de mês dentro do Dashboard
sem sair da página.

**Retorno do hook:**

| Campo | Tipo | Descrição |
|---|---|---|
| `transactions` | `Array` | Transações do mês (raw, sem filtro de soft-delete — já filtrado no fetch) |
| `transacoesMes` | `Array` | `transactions` ordenado por data desc (memoizado) |
| `resumoMes` | `Object` | `{ total_receitas, total_despesas, resultado }` + `saldo_inicial`/`saldo_atual` de compatibilidade: não usar os dois últimos |
| `initialLoading` | `boolean` | true até o primeiro fetch completar (exibe skeleton) |
| `loadingMes` | `boolean` | true durante troca de mês (não exibido como skeleton) |
| `saving` | `boolean` | true durante `addTransaction` |
| `delConfirm` | `Object` | Estado do modal de confirmação de exclusão |
| `fetchMesSelecionado` | `Function` | `({ silent?, skipCache? })` — re-fetch manual |
| `clearCache` | `Function` | Limpa todo o cache — usar antes de mutations externas |
| `addTransaction` | `Function` | POST + invalida cache + re-fetch |
| `editTransaction` | `Function` | `(id, changes)` — PATCH parcial + invalida cache + re-fetch |
| `requestDelete` | `Function` | Abre modal de confirmação single |
| `cancelDelete` | `Function` | Fecha modal |
| `confirmDelete` | `Function` | DELETE otimista + invalida cache + re-fetch |
| `requestDeleteAll` | `Function` | Abre modal de confirmação em massa |
| `confirmDeleteAll` | `Function` | DELETE em massa + invalida cache + re-fetch |

### `useSincronizacaoBancaria.js`

Lê `/pluggy/status`, sincroniza e mantém os saldos das contas. Consumido pelo Dashboard, que
passa `onSincronizado` (`clearCache()` + recarga silenciosa).

- Ao abrir, sincroniza só se `precisaSincronizar`, em segundo plano e **uma conexão por vez**.
- `sincronizarAgora()` envia `forcarColeta: true`.
- No máximo uma tentativa automática por conexão a cada 15 min, **mesmo com erro**. A memória
  fica no módulo, porque sair e voltar ao Dashboard remonta o hook. Testes chamam `limparTentativas()`.
- `iniciadoRef` impede o disparo duplo do StrictMode.
- 409 e tempo esgotado significam "ainda rodando", não falha. 403 esconde a integração.
- Falha no status não quebra a tela: a integração só não aparece.
- Contas, status e mês são relidos uma única vez no fim, mesmo com falha parcial.

### `useToast.js`

Gerencia estado de toast (`{ show, type, message }`).
Expõe `notify(mensagem, type?)` — exibe por 3 s e auto-fecha.

### `useScrollReveal.js`

Usa `IntersectionObserver` para animar seções ao entrar no viewport.
Retorna `[ref, visible]` — `visible` vira `true` uma única vez (one-shot).

**Só o Dashboard usa.** A aba Investimentos usa a fundação de movimento
(`motion/Reveal` + `motion/useEntradaNoViewport`). Os dois mecanismos convivendo é dívida
assumida no redesenho de 2026-08-17: migrar o Dashboard para o `Reveal` e aposentar este hook
é item de roadmap. **Não criar tela nova em cima deste hook** — use `motion/Reveal`.

### `useCountUp.js`

Anima um número do valor anterior até `target` usando `requestAnimationFrame`.
Usado nos KPI cards do Dashboard e no hero patrimonial da aba Investimentos.

Detalhe que importa para quem reusa: o estado inicial **é** `target`, então montar o
componente já com o valor final não anima nada. O hero de `InvestimentosKpis` resolve
derivando o alvo da visibilidade (`visivel ? total : 0`).

**O progresso `t` é sempre clampeado em `[0, 1]` — isso não é defensividade decorativa.**
Duas entradas o quebram na prática e as duas renderizaram **`-R$ ∞`** no KPI:

| Entrada | Sem a guarda |
|---|---|
| `duration = 0` (caminho de `prefers-reduced-motion` / sem `IntersectionObserver`) | `(now - start) / 0` → `NaN`/`±Infinity` |
| quadro do rAF com timestamp **anterior** ao `performance.now()` do efeito | `t < 0` → `1 - (1 - t)³` explode |

Regressão real, encontrada pelo teste de integração de `pages/Investimentos.test.jsx`.
Coberta por teste em `useCountUp.test.js` — não remover o clamp.

## Regras

- **Não duplicar lógica de fetch fora de `useTransactions`** — todo acesso a
  `/wallet/extrato/:competencia` passa por esse hook para se beneficiar do cache.
- **`clearCache()` obrigatório antes de qualquer `fetchMesSelecionado({ skipCache: true })`
  em handlers externos** (fora do próprio hook) que seguem uma mutação. Sem isso,
  outros meses afetados pela mutação ficam desatualizados no cache.
- **Não passar `onLimitesLoaded` como arrow function inline** no call site —
  isso recria a referência a cada render, recria `fetchMesSelecionado` via `useCallback`,
  e dispara o `useEffect` de fetch desnecessariamente. Usar `useCallback` no pai.
