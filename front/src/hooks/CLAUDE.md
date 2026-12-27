# hooks/

Responsabilidade: hooks reutilizáveis de lógica de estado e efeitos.

## Arquivos

### `useTransactions.js`

Extrato do mês selecionado e CRUD de transações. Recebe `mesSelecionado` ("YYYY-MM") e
`{ notify, onMesesChanged }`. O cache não é dele: fica em `services/extratos`, compartilhado entre telas.

- `clearCache()` é o `limparExtratos()` do serviço: invalida **todos** os meses, porque editar a data ou
  sincronizar o banco mexe em mais de um. O hook recarrega sozinho quando outra tela o chama.
- Guarda o mês junto do extrato: números de um mês nunca aparecem sob o nome de outro, e só vale a
  resposta do pedido mais recente.
- Falha: `erro` fica true e o último extrato do mês continua na tela. Sem nenhum, `temDados` é false e a
  página mostra o erro no lugar dos valores.
- Exclusão é otimista e volta atrás se o servidor recusar.

| Campo | Descrição |
|---|---|
| `transacoesMes` | Transações do mês, por data decrescente |
| `limites` | Metas do servidor para o mês; `null` sem dados |
| `temDados` / `erro` | Há extrato para mostrar / a última carga falhou |
| `initialLoading` / `loadingMes` / `saving` | Primeira carga / troca de mês / gravação em curso |
| `fetchMesSelecionado({ silent?, skipCache? })` | Recarrega; devolve se conseguiu |
| `addTransaction(form)` | `form.data` ("YYYY-MM-DD") define a competência |
| `editTransaction(id, changes)` | PATCH parcial |
| `requestDelete` / `cancelDelete` / `confirmDelete` / `delConfirm` | Exclusão com confirmação |

Não existe mais "Excluir tudo", nem na tela nem no backend.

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

- **Extrato só por `services/extratos`** (ou por este hook): GET direto em `/wallet/extrato` repete
  requisições e perde o aviso de falha.
- Handler externo que muda lançamentos chama `clearCache()` antes de recarregar.
