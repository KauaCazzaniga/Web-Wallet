# components/

Responsabilidade: componentes React reutilizáveis fora do escopo de uma única página.

## `base/`: o sistema visual em componentes

Tokens e regras em `styles/CLAUDE.md`. Tela nova usa estes; não criar botão, janela ou aviso próprio.

| Componente | Uso |
|---|---|
| `Casca` `{ titulo, aoLancar? }` | moldura da tela: navegação, largura, título da aba |
| `Navegacao` `{ aoLancar? }` | única navegação. Topo no computador, barra inferior até 760 px. Sem `aoLancar`, "Lançar" abre `/lancamentos` com o formulário. Tela nova entra em `PRINCIPAIS` ou `DEMAIS` |
| `Botao` `$variante` | `principal` (uma por tela), `contorno` (padrão), `texto`, `perigo` (só excluir). `BotaoIcone` exige `aria-label` |
| `Segmento` `{ rotulo, opcoes, valor, aoMudar }` | uma entre poucas opções à vista (`aria-pressed`) |
| `Campo` `{ rotulo, dica, erro }` | liga rótulo, dica e erro ao controle filho |
| `Dialogo` `{ titulo, aoFechar, bloqueado, largura }` | janela: prende e devolve o foco, Esc e clique fora fecham, exceto com `bloqueado`. Botões em `Acoes` |
| `Painel` `$pessoa` | agrupa um assunto; com `$pessoa`, na cor dela. Não aninhar |
| `Avatar` `{ pessoa, decorativo }` | cor e inicial; `decorativo` quando o nome já está ao lado |
| `Texto` | `TituloTela`, `TituloSecao`, `Nota`, `Valor`, `SoLeitor` |
| `IconeCategoria` `{ categoria }` | traço do sistema, ou o emoji da categoria criada pela pessoa |

Aviso depois de uma ação: `useAviso().avisar(mensagem, { tipo, acoes })` (`contexts/AvisoContext`).

## Arquivos raiz

### `ProtectedRoute.jsx`
Guarda de rota: sem sessão, leva a `/login` com o endereço pedido em `state.de`, e o login volta a ele. Envolve todas as rotas privadas em `App.jsx`.

### `CarregandoPagina.jsx`
Espera enquanto o código de uma rota é baixado (`role="status"`). Só aparece depois de 250 ms.

### `ImportButton.jsx`
Botão que abre o file picker nativo (`<input type="file" accept=".pdf">`).
Ao selecionar um PDF chama `extractTextFromPdf` e passa o texto para o pai via
callback `onExtracted`. Não faz parsing — apenas extração de texto.

### `ImportModal.jsx`
Modal de revisão das transações extraídas do PDF antes de confirmar a importação.
Recebe `transacoes` (brutas), exibe `TransacaoCategorizavel` para cada item,
e ao confirmar chama `importTransactionsBatch` do `FinanceContext`.

Aceita `destinos` (mapa `idLocal → { investimentoRef | novoDestino }`) e `onChangeDestino`.
Cada linha com `categoria === 'Investimentos'` exibe um `SeletorDestinoInvestimento` por
linha; o botão **Confirmar fica desabilitado** enquanto alguma linha de investimento incluída
estiver sem destino (decisão #4 / RW-1).

As possíveis duplicatas (`utils/duplicatas`) chegam desmarcadas.

Com `temConexaoBancaria` mostra um aviso (`role="note"`) de possível duplicação: o PDF pode
trazer as mesmas compras que a sincronização bancária já trouxe.

### `ui/AvisoFalha.jsx`
Falha de carga com "Tentar de novo" (`role="alert"`). Props `{ children, onTentar, tentando }`. Herda a cor
do texto, então serve às páginas com `--dash-*`, `--rel-*` e `--cfg-*`. Usar sempre no lugar de zeros.

### `dashboard/DashboardHeader.jsx`
Seletor de mês com os futuros no grupo "Parcelas a vencer"; só neles Nova Transação e Importar ficam
desabilitados.

### `dashboard/ContasPanel.jsx`
Cartão "Contas". Recebe o retorno de `useSincronizacaoBancaria` em `sincronizacao` e não faz
fetch. Com `disponivel: false` devolve `null` (RP-15). **Disponível em contas e devido nos
cartões nunca são somados.** O botão usa `aria-disabled` (o foco não se perde ao clicar) e a
região `role="status"` fica sempre no DOM, senão a mensagem não é anunciada.

### `dashboard/EditarTransacaoModal.jsx`
Edição de transação, extraída do Dashboard. As regras moram em `utils/edicaoTransacao`. Envia
**só os campos alterados**: campo enviado é campo congelado contra a sincronização (RP-7).
O PATCH não aceita `investimentoRef`; escolher `Investimentos` aqui não altera o saldo de
nenhum ativo, e o modal diz isso.

### `dashboard/TransactionList.jsx`
Transferência é neutra: sem sinal, sem verde nem vermelho, com selo do que ela é
(`rotuloTipo`). Mostra a conta, a parcela (`2/3`) e o selo "Pendente". Até 600 px as colunas
Categoria e Data somem e a categoria desce para junto da descrição (`CategoriaMovel`): sem
isso a tabela era cortada, porque `TableScroll` esconde o excedente.

### `SubscriptionPanel.jsx` / `SubscriptionCard.jsx`
Assinatura é só acompanhamento: **não existe mais "lançar"** (RP-14), a cobrança vem do
extrato. **Excluir** pede confirmação (`ModalConfirmacao`, por portal em `#dashboard-root`) e só sai da
lista depois de o servidor confirmar. `next_charge_date` é exibida por `dataCivil`, para não recuar um dia no fuso do Brasil.

### `dashboard/MetaInvestimentoCard.jsx`
Indicador da meta de investimento mensal. Props `{ aportadoNoMes, sugestaoMensal, onConfigurarRenda }`.
Semântica de cores **invertida** (RM-4): aportado `<` sugestão = vermelho ("faltam R$ X");
`≥` = verde (meta batida); `sugestaoMensal === 0` (renda não configurada) = neutro com CTA
"Informe sua renda"; qualquer dos dois valores `null` = não carregou (`falhou`, `onTentarDeNovo`). Moeda via `Intl` pt-BR com arredondamento; cores de status via variáveis
locais que reusam `--dash-*` (positivo = `--dash-primary`, déficit = `--dash-danger-*`). Expõe
`data-state` para testes. Reutilizado no Dashboard (junto dos `GoalCards`) e na aba Investimentos
(onde é o protagonista do `MetaInvestimentoPanel`).

A barra de progresso é `transform: scaleX()` com `transform-origin: left`, **nunca `width`**
(regra de performance da fundação de movimento — `width` força layout a cada quadro), e a
mensagem de meta batida entra com um pop curto (`$celebra`). Ambos são desligados sob
`prefers-reduced-motion`. Curvas vêm de `motion/tokens.EASE_CSS`.

### `TransacaoCategorizavel.jsx`
Linha editável dentro do `ImportModal` — permite ao usuário ajustar categoria,
tipo e valor de cada transação antes de importar.

### `SeletorDestinoInvestimento.jsx`
Destino de um aporte: tipo de ativo (`TIPOS_INVESTIMENTO`) + nome e taxa. Não busca nada na
API. **Os cofrinhos foram descontinuados na interface** (2026-12): os dados seguem no banco,
mas nenhuma tela os lista nem os oferece como destino.

Prop `onChange(destino)`: `{ novoDestino:{ destinoTipo:'ativo', nome, tipo, taxa } }` quando há
tipo e nome; `null` enquanto incompleto ou ao trocar o tipo. Cada aporte cria um ativo novo:
não há opção de escolher um ativo existente.

Com `APORTE_ATIVO_PAUSADO`, escolher um tipo de ativo mostra uma nota: a transação é gravada,
mas o valor do ativo não muda até a etapa 2 (RP-12).

Reutilizado em: Nova Transação, Registrar Aporte (Dashboard) e `ImportModal` (por linha).

### `GerenciarMetas.jsx`
Modal de metas do mês selecionado. Lê `limites` do servidor (prop) e grava por `services/metas`, a mesma
API de Configurações; vale para os meses seguintes. Falha ao salvar aparece como falha e o modal
continua aberto.

O select de nova meta filtra por `ehCategoriaDeGasto` além de `'Salário'` — `Investimentos`
não é categoria orçável.

O overlay é renderizado via `createPortal` em `z-index: 600` (mesma camada de
`ImportModal`). **Obrigatório**: o gatilho fica dentro de `GoalCards`, cujos
ancestrais (panels do Dashboard) usam `transform` (scroll-reveal e hover) — isso cria
stacking context e faz `position: fixed` se ancorar ao ancestral, prendendo o modal dentro
da coluna e neutralizando qualquer `z-index`. O portal tira o modal dessa subárvore.

O alvo do portal é `document.getElementById('dashboard-root')` (o `AppContainer` do Dashboard,
que **não** tem `transform`), **não `document.body`** — porque as variáveis `--dash-*` são
declaradas no `AppContainer`. Portalar para fora dele deixa o modal sem tema (`var(--dash-*)`
não resolve → fundo/inputs transparentes). Fallback para `document.body` se o id não existir.

Props: `{ mesSelecionado, limites, notify }`

### `dashboard/InvestmentPanel.jsx`
Capital (soma dos ativos, com rendimento) ao lado do aporte do mês, e o botão "Registrar
aporte". Não repetir o mesmo total num segundo bloco.

## Subpastas

- `relatorios/` — componentes exclusivos da página Relatórios (ver CLAUDE.md lá)
- `investimentos/` — blocos da aba Investimentos (**ver `investimentos/CLAUDE.md`**):
  `InvestimentosKpis` (hero + faixa), `MetaInvestimentoPanel`, `CarteiraPanel`/`AtivoRow`,
  `Sparkline`, `EvolucaoPatrimonialChart`, `modals/` (casca + 3 modais), `investimentosStyles.js` e `investimentosUtils.js`

### `investimentos/EvolucaoPatrimonialChart.jsx`
Painel de evolução patrimonial. Props `{ dados, meses }` — `dados` é a série de
`derivarEvolucaoAportes` (`[{ competencia, mes, aporte, patrimonio }]`, cronológica).

Decisões que **não** devem ser desfeitas sem substituto:
- **Eixo Y duplo.** Aporte (centenas) e patrimônio (milhares) num eixo só transformavam as
  barras em lascas invisíveis. O `yAxisId="aporte"` é `hide` e existe só para dar escala,
  com domínio `[0, maiorAporte × 2.4]` — confina as barras à faixa inferior, deixando o
  traço do patrimônio como elemento principal.
- **Leitura no lugar de tooltip flutuante.** O cabeçalho `Readout` (mês, patrimônio, aporte,
  variação) reage ao hover via `onMouseMove`/`activeTooltipIndex`; o `Tooltip` do recharts
  fica com `content={() => null}`, servindo só para desenhar o crosshair. Em repouso a
  leitura mostra o mês mais recente. Tem `role="group"` + `aria-label="Leitura do mês"`,
  necessários porque "Patrimônio" também é nome de botão do seletor.
- **Cores só por variável local** (`--chart-*` no root do painel, derivadas das `--dash-*`).
  A versão anterior tinha `#7F77DD` hardcoded, fora da paleta da marca.
- Estado vazio próprio quando `dados` está vazio (não renderiza seletor nem gráfico).

## Regras

- Componentes aqui devem ser **agnósticos de página** — se só faz sentido em
  uma página, fica no arquivo da página mesmo.
- Estilização com **styled-components** usando `--dash-*` CSS variables.
  Sem Tailwind, sem inline style exceto valores dinâmicos pontuais.
- Props booleanas de estilo devem ser transient (`$dark`, `$active`, `$off`).
- **Durações e curvas de animação vêm de `motion/tokens`** (`DUR`/`EASE` no Motion,
  `DUR_CSS`/`EASE_CSS` em CSS). Não escrever tempo solto em componente novo.
- Transição CSS nova acompanha `@media (prefers-reduced-motion: reduce)` desligando-a.
- Nunca usar `window.alert` / `window.confirm` — usar `notify()` passado por prop
  ou o sistema de toast da página.
