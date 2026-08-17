# components/

Responsabilidade: componentes React reutilizáveis fora do escopo de uma única página.

## Arquivos raiz

### `ProtectedRoute.jsx`
Guarda de rota — lê `authenticated` do `AuthContext`. Se falso, redireciona para
`/login` com `<Navigate replace>`. Envolve todas as rotas privadas em `App.jsx`.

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

### `dashboard/MetaInvestimentoCard.jsx`
Indicador da meta de investimento mensal. Props `{ aportadoNoMes, sugestaoMensal, onConfigurarRenda }`.
Semântica de cores **invertida** (RM-4): aportado `<` sugestão = vermelho ("faltam R$ X");
`≥` = verde (meta batida); `sugestaoMensal === 0` (renda não configurada) = neutro com CTA
"Informe sua renda". Moeda via `Intl` pt-BR com arredondamento; cores de status via variáveis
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
Seletor do destino de um aporte de investimento. Lista os cofrinhos existentes pelo nome
(via `listarCofrinhos`) + os 9 tipos genéricos de ativo (`TIPOS_INVESTIMENTO`) + opção
"➕ Novo cofrinho". Mini-forms inline para criar cofrinho (nome, meta, cor, ícone) ou
personalizar um ativo (nome, taxa).

Props `{ value, onChange }`:
- `value`: `{ investimentoRef } | { novoDestino } | null`.
- `onChange(destino)`: cofrinho existente → `{ investimentoRef:{ destinoTipo:'cofrinho', destinoId } }`;
  novo cofrinho → `{ novoDestino:{ destinoTipo:'cofrinho', nome, valorMeta, cor, icone } }`;
  novo ativo → `{ novoDestino:{ destinoTipo:'ativo', nome, tipo, taxa } }`; ou `null`. Só emite
  destino válido quando os campos mínimos estão preenchidos.

Reutilizado em: Nova Transação, Registrar Aporte (Dashboard), `ImportModal` (por linha) e edição.

### `GerenciarMetas.jsx`
Modal autônomo de gerenciamento de metas de gastos. Lê e salva `metas` e
`gastosFixosMetas` via `useFinance()`. Sincroniza limites no backend via
`PUT /wallet/:competencia/limites` como operação secundária.

O select de nova meta filtra por `ehCategoriaDeGasto` além de `'Salário'` — `Investimentos`
não é categoria orçável. Uma meta de Investimentos salva antes dessa regra é omitida dos
`goalDrafts` na abertura, o que também a limpa do localStorage no próximo salvamento (o
`handleSaveAllGoals` reconstrói `metas` a partir dos drafts).

O overlay é renderizado via `createPortal` em `z-index: 600` (mesma camada de
`ImportModal`/`AIAdvisor`). **Obrigatório**: o gatilho fica dentro de `GoalCards`, cujos
ancestrais (panels do Dashboard) usam `transform` (scroll-reveal e hover) — isso cria
stacking context e faz `position: fixed` se ancorar ao ancestral, prendendo o modal dentro
da coluna e neutralizando qualquer `z-index`. O portal tira o modal dessa subárvore.

O alvo do portal é `document.getElementById('dashboard-root')` (o `AppContainer` do Dashboard,
que **não** tem `transform`), **não `document.body`** — porque as variáveis `--dash-*` são
declaradas no `AppContainer`. Portalar para fora dele deixa o modal sem tema (`var(--dash-*)`
não resolve → fundo/inputs transparentes). Fallback para `document.body` se o id não existir.

Props: `{ mesSelecionado, notify, onSaved }`

## Subpastas

- `relatorios/` — componentes exclusivos da página Relatórios (ver CLAUDE.md lá)
- `investimentos/` — blocos da aba Investimentos (**ver `investimentos/CLAUDE.md`**):
  `InvestimentosKpis` (hero + faixa), `MetaInvestimentoPanel`, `CarteiraPanel`/`AtivoRow`,
  `CofrinhosPanel`/`CofrinhoCard`, `Sparkline`, `EvolucaoPatrimonialChart`, `modals/` (os 5
  modais), `investimentosStyles.js` e `investimentosUtils.js`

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
