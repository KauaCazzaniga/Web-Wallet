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

Lê `/pluggy/status`, sincroniza e mantém os saldos das contas. Consumido por Mês, Lançamentos e
Nossa casa, que passam `limparExtratos` em `onSincronizado`: as telas abertas recarregam sozinhas.

- Ao abrir, sincroniza só se `precisaSincronizar`, em segundo plano e **uma conexão por vez**.
- `sincronizarAgora()` envia `forcarColeta: true`.
- No máximo uma tentativa automática por conexão a cada 15 min, **mesmo com erro**. A memória
  fica no módulo, porque trocar de tela remonta o hook. Testes chamam `limparTentativas()`.
- `iniciadoRef` impede o disparo duplo do StrictMode.
- 409 e tempo esgotado significam "ainda rodando", não falha. 403 esconde a integração.
- `verificar()` relê o status depois de cadastrar, testar ou remover as chaves.
- Falha no status não quebra a tela: a integração só não aparece.
- Contas, status e mês são relidos uma única vez no fim, mesmo com falha parcial.

### `useMesSelecionado.js`

O mês em foco em Mês e Lançamentos, guardado em `?mes=`. O atual não aparece no endereço: abrir o app é sempre
abrir no mês atual. Se a lista de meses falhar, as setas continuam funcionando.

### `useTrocaDeCategoria.jsx`

`{ abrir(lancamento), dialogo }`. Troca, avisa com "Desfazer" e, quando o lançamento tem `destinatario`, oferece
"Usar sempre para <destinatário>" (EC-10), que também pode ser desfeito.

### `useMigracaoDeImportacoes.js`

Leva para o servidor, uma vez por abertura, as importações que versões antigas guardavam no navegador.

### `useCountUp.js`

Anima um número do valor anterior até `target` usando `requestAnimationFrame`.
Usado no hero patrimonial da aba Investimentos.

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
