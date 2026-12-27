# pages/

Responsabilidade: páginas completas — gerenciam estado local, fazem fetch e
compõem componentes.

## Arquivos

### `Dashboard.jsx`
Página principal. Estado local relevante:

| Estado | Descrição |
|--------|-----------|
| `mesSelecionado` | "YYYY-MM" ativo; começa sempre no mês atual, sem persistir |
| `transacoesMes`, `limites`, `temDados`, `erro` | De `useTransactions` |
| `mesesDisponiveis` | Array "YYYY-MM" com dados no backend |
| `paginaAtual` | Página da tabela de transações (15 por página) |

Dados derivados via `useMemo`: `transacoesPaginadas`,
`kpiReceitas`, `kpiDespesas`, `kpiResultado`, `gastosAtuais`, `limites`,
`despesasOrcamento`, `aporteMesSelecionado`.

**Investimento não entra no orçamento.** `gastosAtuais` (`agregarGastosPorCategoria`),
`despesasOrcamento` (`somarDespesasOrcaveis`), `limites` e `todasCategorias` filtram por
`ehCategoriaDeGasto` — aporte é patrimônio, não consumo. `GoalCards` recebe
`totalDespesas={despesasOrcamento}` e `acima` compara contra ele, **não** contra `kpiDespesas`.

**"Resultado do mês" no lugar do saldo encadeado (RP-9).** Os três KPIs saem de
`calcularTotais` (`utils/movimentos`): receitas menos despesas do mês, sem herdar nada do mês
anterior. Transferência, pagamento de fatura e aporte ficam fora dos dois lados. Saldo de
verdade é o do cartão **Contas**.

**Conexão bancária.** `useSincronizacaoBancaria({ onSincronizado })` alimenta o `ContasPanel`;
ao terminar, `clearCache()` + recarga silenciosa. As contas vão também para o
`TransactionList` (nome da conta) e a existência de conexão para o `ImportModal` (aviso de
duplicação). Editar para ou de `Investimentos` também chama `refetchPatrimonio()`.

Fluxo de fetch:
1. `fetchMesesDisponiveis` — GET /wallet/meses
2. `fetchMesSelecionado` — extrato do mês, pelo cache de `services/extratos`

`visibilitychange` só busca com `visibilityState === 'visible'`: o evento também dispara ao sair.

Mês passado aceita lançamento, importação e aporte. Mês futuro aparece no grupo "Parcelas a vencer" e é
só consulta. Nova Transação tem campo de data, e o mês do lançamento é o dela.

**Falha de carga:** sem dados do mês (`temDados` false), `AvisoFalha` entra no lugar de KPIs, metas e
lista; com dados anteriores, acompanha os valores e diz que podem estar desatualizados. Patrimônio e meta
de investimento têm o próprio estado de falha.

**Roteamento de aportes (decisão #5 / RW-1):** quando `categoria === 'Investimentos'` (modal
Nova Transação) ou no modal Registrar Aporte, o `SeletorDestinoInvestimento` é renderizado e o
destino é **obrigatório** — o handler bloqueia o save via `notify()` (nunca `window.alert`) e
anexa `investimentoRef`/`novoDestino` ao payload. Estados: `txDestino`, `investDestino`,
`importDestinos` (por `idLocal`). `handleConfirmImport` bloqueia o submit enquanto qualquer linha
`Investimentos` selecionada estiver sem destino. Após a mutação, mantém o contrato de cache
(`clearCache()` + `fetchMesSelecionado({ silent:true, skipCache:true })`).

`sugestaoMensal` é carregado via `obterConfigInvestimento()` no mount e ao voltar para a aba. O
`MetaInvestimentoCard` é exibido junto dos `GoalCards`, alimentado por `aporteMesSelecionado` e
`sugestaoMensal`; o CTA navega para `/investimentos`.

`aporteMesSelecionado` usa `somarAportes(transacoesMes)` de `utils/aportes` — mesma função da
aba Investimentos, para as duas telas não mostrarem "Aporte do Mês" diferente. É aporte
**líquido**: resgate (direção `entrada`) subtrai.

**Total de patrimônio:** `portfolioTotal` (exibido no `InvestmentPanel`) é a soma dos ativos com
rendimento; o saldo deles é recalculado pelo backend a partir do ledger
(`recalcularSaldoDestino`). É buscado por `refetchPatrimonio()` (`listarInvestimentos`) no mount, ao voltar para a aba **e** após cada aporte
feito no Dashboard — `handleSaveTransaction` (categoria `Investimentos`), `handleSaveInvestment` e
`handleConfirmImport` (quando há linha `Investimentos`). Sem esse re-fetch o painel mostra o saldo
do destino desatualizado até a próxima troca de aba.

### `Investimentos.jsx`
**Shell + estado + composição (~640 linhas, das quais ~230 são o shell de navegação).**
Toda a apresentação vive em `components/investimentos/*` — ver o CLAUDE.md de lá. Antes o
arquivo tinha 1603 linhas e nenhum teste; o redesenho
(`docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`) quebrou em blocos com
suíte própria.

**Falha:** cada parte (ativos, meta, aportes) carrega por si. A que nunca carregou não aparece (nem
patrimônio zero, nem "renda não configurada"); `AvisoFalha` oferece tentar de novo. Aporte do mês que não
carregou é `null`. Com `APORTE_ATIVO_PAUSADO` o gráfico de evolução dá lugar a `MOTIVO_EVOLUCAO_OCULTA`.

Ordem dos blocos (hierarquia decidida): `InvestimentosKpis` (hero + faixa) →
`EvolucaoPatrimonialChart` → `MetaInvestimentoPanel` → `CarteiraPanel`.
O gráfico **subiu** (era o último) e o formulário de renda **desceu** para trás de um botão
"Editar meta" (era o topo da página).

Bloco de meta: renda mensal + slider de percentual (default 10%), carregado via
`obterConfigInvestimento()` no mount e salvo via
`salvarConfigInvestimento({ rendaMensal, percentualSugestao })`. `sugestaoMensal = renda ×
percentual` calculada em tempo real. Percentual validado em `(0, 1]`. **`salvarConfig` devolve
`boolean`** — o `MetaInvestimentoPanel` só fecha o editor quando salvou.

**O modal com alvo guarda `{ aberto, alvo }`** (`aporteModal`) e o fechamento
altera **só** `aberto`. Os modais têm saída animada (`AnimatePresence`): zerar o alvo no
fechamento faria o nome do ativo sumir no meio do fade.

**Testes**: `Investimentos.test.jsx` cobre a fiação (interação → API → estado → números
recalculados) para aporte, CRUD de ativo, meta mensal e
estados de carregamento/vazio. As suítes de `components/investimentos/` cobrem cada bloco
isolado; esta cobre o que só existe na composição. Asserção de patrimônio precisa ser
escopada pelo hero (`[data-variacao]`) — o total aparece de propósito também na leitura do
gráfico. `patrimonio.integracao.test.jsx` monta Dashboard e Investimentos com os serviços reais
(só o `api` é simulado) e garante que nenhuma das duas chama `/investments/goals`.

Blocos entram com `Reveal` (`motion/`). Removidos no redesenho por serem código morto:
`invFiltro`/`FilterBar`/`FilterChip` (declarados e nunca renderizados) e os estilos de
alocação por tipo (`AllocGrid`, `AllocDonut`, `AllocLegend`…), resquício de um donut que já
não existia.

**Aporte do Mês e Evolução Patrimonial vêm do ledger, não do ativo.** `carregarDados` busca
`obterAportesPorCompetencia(mesAtual)` junto de investimentos/config e guarda em
`aportesPorMes` (`[{ competencia, aporte }]`). Daí saem `aporteMes` (KPI + `aportadoNoMes` do
`MetaInvestimentoCard`) e `evolucao` (`derivarEvolucaoAportes(aportesPorMes, patrimonioTotal)`).
**Nunca derivar aporte de `mesInicio`/`valor`** do ativo: `mesInicio` é o mês de criação, então
aporte em ativo antigo não conta. `patrimonioTotal` já
inclui rendimento — não somar `rendimentoTotal` de novo ao ancorar o gráfico.

`mesAtual` usa `competenciaHoje()` (hora local) — `toISOString()` é UTC e viraria o mês cedo
demais no fuso do Brasil, desalinhando da competência que o backend grava.

O gráfico vive em `components/investimentos/EvolucaoPatrimonialChart` (a página só passa
`dados={evolucao}`). A página **não importa recharts** — se precisar de outro gráfico aqui,
crie um componente em `components/investimentos/` em vez de trazer o recharts de volta.

**Toda mutação que cria transação vinculada chama `recarregarAportes()`** (aporte em ativo); sem isso o KPI do mês e o gráfico ficam defasados até o próximo
mount.

**Aporte em ativo está pausado (RP-12)** por `constants/investimentos`: o botão explica o
motivo e o modal não abre.

**Ativo: `valor` é derivado.** Na edição o campo fica `readOnly` e o payload do `PUT` leva só
metadados (`tipo`, `nome`, `taxa`, `mesInicio`) — mandar `valor` devolve `400` por RI-3. Para
mudar o saldo existe a ação **Aportar** (`aportarAtivo` → `PATCH /investments/:id/aportar`), que
cria a transação vinculada. Na criação o `valor` é o saldo pré-existente e vira `saldoBase`.

### `Relatorios.jsx`
Relatórios mensais. Busca os meses do período com `carregarMeses` e monta `mesesProcessados` via
`processarMeses()`. Mês que não carregou é nomeado no `AvisoFalha`, fica fora de totais e médias e
bloqueia o CSV; sem mês nenhum, o erro substitui os cartões. O período não passa do mês atual. Compõe:
`FiltroMes`, `CardsResumo`, `GraficoBarrasMensal`, `GraficoSaldoAcumulado`,
`CardTaxaPoupanca`, `TabelaComparativo`.

Transferência fica fora de receita e despesa, e o mês é sempre o da `competencia`. O CSV usa
`rotuloTipo`, assim como a exportação de `Configuracoes.jsx`.

### `Configuracoes.jsx`
- **Metas**: leitura e gravação no servidor, no mês atual (`services/metas`). Sem conseguir ler, não há
  formulário: salvar por cima apagaria o que existe.
- **Categorias personalizadas**: no servidor, pelo `FinanceContext`. Remover pede confirmação e leva os
  lançamentos para `Outros`.
- **Exportar**: não oferece mês futuro e não gera arquivo se algum mês falhar.

### `Login.jsx` / `Register.jsx`
Formulários de autenticação. Chamam `login()` / `register()` do `AuthContext`.
Redirecionam para `/dashboard` em caso de sucesso.

### `Index.jsx`
Landing page pública (`/`). Sem estado, sem fetch.

## Regras

- **Não subir estado do Dashboard para o contexto global** — `mesSelecionado` é local à página.
- `ITEMS_POR_PAGINA = 15` — constante no topo do arquivo; não hardcodar em
  outro lugar.
- `competenciaHoje()` retorna o mês atual em "YYYY-MM" — usar sempre que precisar
  do mês padrão sem depender de estado.
- Não há mais saldo encadeado entre meses. Após uma mutação:
  `clearCache()` + `fetchMesSelecionado({ silent: true, skipCache: true })`.
- Styled-components do Dashboard usam variáveis `--dash-*`; os de Relatórios
  usam `--rel-*`. Não misturar.
- **Shell de navegação duplicado** entre as quatro páginas (sidebar + bottom nav + topbar).
  É dívida assumida conscientemente no redesenho da aba Investimentos; extrair é item
  separado de roadmap, não se resolve de passagem.
