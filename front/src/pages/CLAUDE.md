# pages/

Responsabilidade: páginas completas — gerenciam estado local, fazem fetch e
compõem componentes.

## Arquivos

### `Dashboard.jsx`
Página principal. Estado local relevante:

| Estado | Descrição |
|--------|-----------|
| `mesSelecionado` | "YYYY-MM" ativo; persiste em `webwallet_mes_selecionado` |
| `transactions` | Transações do mês (do backend) |
| `resumoMes` | `{ saldo_inicial, total_receitas, total_despesas, saldo_atual }` |
| `mesesDisponiveis` | Array "YYYY-MM" com dados no backend |
| `paginaAtual` | Página da tabela de transações (15 por página) |
| `totalInvestido` | Patrimônio acumulado até `mesSelecionado` (fetch backend) |

Dados derivados via `useMemo`: `transacoesMes`, `transacoesPaginadas`,
`kpiReceitas`, `kpiDespesas`, `kpiSaldo`, `gastosAtuais`, `limites`,
`despesasOrcamento`, `aporteMesSelecionado`.

**Investimento não entra no orçamento.** `gastosAtuais` (`agregarGastosPorCategoria`),
`despesasOrcamento` (`somarDespesasOrcaveis`), `limites` e `todasCategorias` filtram por
`ehCategoriaDeGasto` — aporte é patrimônio, não consumo. `GoalCards` recebe
`totalDespesas={despesasOrcamento}` e `acima` compara contra ele, **não** contra `kpiDespesas`.
`kpiDespesas`/`kpiSaldo` seguem sendo caixa total (têm de fechar com o resumo do backend); o
card de Despesas mostra um `KpiHint` com o quanto foi aporte quando há aporte no mês.

Fluxo de fetch:
1. `fetchMesesDisponiveis` — GET /wallet/meses
2. `fetchMesSelecionado` — GET /wallet/extrato/:competencia
3. `totalInvestido` — GET /wallet/total-investido?ate=:competencia

Mês histórico = `mesSelecionado !== competenciaHoje()` → botões de ação
desabilitados (sem add, sem import, sem aporte).

**Roteamento de aportes (decisão #5 / RW-1):** quando `categoria === 'Investimentos'` (modal
Nova Transação) ou no modal Registrar Aporte, o `SeletorDestinoInvestimento` é renderizado e o
destino é **obrigatório** — o handler bloqueia o save via `notify()` (nunca `window.alert`) e
anexa `investimentoRef`/`novoDestino` ao payload. Estados: `txDestino`, `investDestino`,
`importDestinos` (por `idLocal`). `handleConfirmImport` bloqueia o submit enquanto qualquer linha
`Investimentos` selecionada estiver sem destino. Após a mutação, mantém o contrato de cache
(`clearCache()` + `fetchMesSelecionado({ silent:true, skipCache:true })`).

`sugestaoMensal` é carregado via `obterConfigInvestimento()` no mount + `visibilitychange`. O
`MetaInvestimentoCard` é exibido junto dos `GoalCards`, alimentado por `aporteMesSelecionado` e
`sugestaoMensal`; o CTA navega para `/investimentos`.

`aporteMesSelecionado` usa `somarAportes(transacoesMes)` de `utils/aportes` — mesma função da
aba Investimentos, para as duas telas não mostrarem "Aporte do Mês" diferente. É aporte
**líquido**: saque (`receita` em `Investimentos`) subtrai.

**Integração Investimentos ↔ goals (totais de patrimônio):** `portfolioTotal`/`cofrinhoTotal`
(exibidos no `InvestmentPanel`) são derivados dos saldos de ativos/cofrinhos, que o backend
recalcula a partir do ledger (`recalcularSaldoDestino`). São buscados por `refetchPatrimonio()`
(`listarInvestimentos` + `listarCofrinhos`) no mount + `visibilitychange` **e** após cada aporte
feito no Dashboard — `handleSaveTransaction` (categoria `Investimentos`), `handleSaveInvestment` e
`handleConfirmImport` (quando há linha `Investimentos`). Sem esse re-fetch o painel mostra o saldo
do destino desatualizado até a próxima troca de aba.

### `Investimentos.jsx`
**Shell + estado + composição (~750 linhas, das quais ~230 são o shell de navegação).**
Toda a apresentação vive em `components/investimentos/*` — ver o CLAUDE.md de lá. Antes o
arquivo tinha 1603 linhas e nenhum teste; o redesenho
(`docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`) quebrou em blocos com
suíte própria.

Ordem dos blocos (hierarquia decidida): `InvestimentosKpis` (hero + faixa) →
`EvolucaoPatrimonialChart` → `MetaInvestimentoPanel` → `CarteiraPanel` → `CofrinhosPanel`.
O gráfico **subiu** (era o último) e o formulário de renda **desceu** para trás de um botão
"Editar meta" (era o topo da página).

Bloco de meta: renda mensal + slider de percentual (default 10%), carregado via
`obterConfigInvestimento()` no mount e salvo via
`salvarConfigInvestimento({ rendaMensal, percentualSugestao })`. `sugestaoMensal = renda ×
percentual` calculada em tempo real. Percentual validado em `(0, 1]`. **`salvarConfig` devolve
`boolean`** — o `MetaInvestimentoPanel` só fecha o editor quando salvou.

**Modais com alvo guardam `{ aberto, alvo }`** (`aporteModal`, `depModal`) e o fechamento
altera **só** `aberto`. Os modais têm saída animada (`AnimatePresence`): zerar o alvo no
fechamento faria o nome do ativo/cofrinho sumir no meio do fade.

**Testes**: `Investimentos.test.jsx` cobre a fiação (interação → API → estado → números
recalculados) para aporte, movimentação de cofrinho, CRUD de ativo e cofrinho, meta mensal e
estados de carregamento/vazio. As suítes de `components/investimentos/` cobrem cada bloco
isolado; esta cobre o que só existe na composição. Asserção de patrimônio precisa ser
escopada pelo hero (`[data-variacao]`) — o total aparece de propósito também na leitura do
gráfico.

Blocos entram com `Reveal` (`motion/`). Removidos no redesenho por serem código morto:
`invFiltro`/`FilterBar`/`FilterChip` (declarados e nunca renderizados) e os estilos de
alocação por tipo (`AllocGrid`, `AllocDonut`, `AllocLegend`…), resquício de um donut que já
não existia.

**Aporte do Mês e Evolução Patrimonial vêm do ledger, não do ativo.** `carregarDados` busca
`obterAportesPorCompetencia(mesAtual)` junto de investimentos/cofrinhos/config e guarda em
`aportesPorMes` (`[{ competencia, aporte }]`). Daí saem `aporteMes` (KPI + `aportadoNoMes` do
`MetaInvestimentoCard`) e `evolucao` (`derivarEvolucaoAportes(aportesPorMes, patrimonioTotal)`).
**Nunca derivar aporte de `mesInicio`/`valor`** do ativo: `mesInicio` é o mês de criação, então
aporte em ativo antigo não conta e depósito em cofrinho nunca conta. `patrimonioTotal` já
inclui rendimento — não somar `rendimentoTotal` de novo ao ancorar o gráfico.

`mesAtual` usa `competenciaHoje()` (hora local) — `toISOString()` é UTC e viraria o mês cedo
demais no fuso do Brasil, desalinhando da competência que o backend grava.

O gráfico vive em `components/investimentos/EvolucaoPatrimonialChart` (a página só passa
`dados={evolucao}`). A página **não importa recharts** — se precisar de outro gráfico aqui,
crie um componente em `components/investimentos/` em vez de trazer o recharts de volta.

**Toda mutação que cria transação vinculada chama `recarregarAportes()`** (aporte em ativo,
depósito/saque em cofrinho); sem isso o KPI do mês e o gráfico ficam defasados até o próximo
mount.

**Ativo: `valor` é derivado.** Na edição o campo fica `readOnly` e o payload do `PUT` leva só
metadados (`tipo`, `nome`, `taxa`, `mesInicio`) — mandar `valor` devolve `400` por RI-3. Para
mudar o saldo existe a ação **Aportar** (`aportarAtivo` → `PATCH /investments/:id/aportar`), que
cria a transação vinculada. Na criação o `valor` é o saldo pré-existente e vira `saldoBase`.

### `Relatorios.jsx`
Relatórios mensais. Busca todos os meses com dados e monta array
`mesesProcessados` via `processarMeses()`. Compõe:
`FiltroMes`, `CardsResumo`, `GraficoBarrasMensal`, `GraficoSaldoAcumulado`,
`CardTaxaPoupanca`, `TabelaComparativo`.

### `Login.jsx` / `Register.jsx`
Formulários de autenticação. Chamam `login()` / `register()` do `AuthContext`.
Redirecionam para `/dashboard` em caso de sucesso.

### `Index.jsx`
Landing page pública (`/`). Sem estado, sem fetch.

## Regras

- **Não subir estado do Dashboard para o contexto global** — `mesSelecionado`,
  `transactions` e `resumoMes` são locais à página.
- `ITEMS_POR_PAGINA = 15` — constante no topo do arquivo; não hardcodar em
  outro lugar.
- `competenciaHoje()` retorna o mês atual em "YYYY-MM" — usar sempre que precisar
  do mês padrão sem depender de estado.
- **`sincronizarCarteirasEmCadeia` já é chamada pelo backend** em toda mutação —
  não há necessidade de re-fetch completo, basta `fetchMesSelecionado({ silent: true })`.
- Styled-components do Dashboard usam variáveis `--dash-*`; os de Relatórios
  usam `--rel-*`. Não misturar.
- **Shell de navegação duplicado** entre as quatro páginas (sidebar + bottom nav + topbar).
  É dívida assumida conscientemente no redesenho da aba Investimentos; extrair é item
  separado de roadmap, não se resolve de passagem.
