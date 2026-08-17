# components/investimentos/

Responsabilidade: blocos da aba Investimentos. A página (`pages/Investimentos.jsx`) é só
shell + estado + composição; **toda** apresentação mora aqui.

Origem: `docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`. Antes a página
tinha 1603 linhas, nenhum teste e todos os blocos executavam o mesmo fade de 0,35 s
simultaneamente no mount — um flash e nunca mais nada.

## Ordem da tela (hierarquia decidida, não arbitrária)

1. **Hero patrimonial** (`InvestimentosKpis`) — número grande, variação, sequência, silhueta
2. **Faixa de indicadores** (mesmo arquivo) — aporte, rendimento, cofrinhos
3. **Evolução Patrimonial** (`EvolucaoPatrimonialChart`) — subiu; é a peça que conta a
   história de crescimento e estava no fim da página
4. **Meta do mês** (`MetaInvestimentoPanel`) — a config desceu do topo para trás de um botão
5. **Carteira** (`CarteiraPanel` + `AtivoRow`)
6. **Cofrinhos** (`CofrinhosPanel` + `CofrinhoCard`)

## Arquivos

### `investimentosUtils.js` — funções puras (alvo primário de teste)

| Export | Descrição |
|--------|-----------|
| `TIPOS_ATIVO` | Catálogo de UI. As **chaves** vêm de `services/investments.TIPOS_INVESTIMENTO` (espelho do enum do model); este mapa só acrescenta rótulo/ícone/cor |
| `tipoInfo(key)` | Metadados do tipo; cai em `Outro` para tipo desconhecido (dado legado não quebra a lista) |
| `ICONES_COFRINHO` / `CORES_COFRINHO` | Catálogos do cadastro de cofrinho |
| `fmt` / `fmtPct` / `fmtMesAno` | Formatação (moeda sempre arredondada antes) |
| `participacao(valor, total)` | Fatia do ativo na carteira, 0..1, sem divisão por zero |
| `progressoCofrinho(atual, meta)` | Progresso %, **nunca negativo** |
| `mesesRestantes(prazo, hoje?)` | Meses até o prazo, nunca negativo; `null` sem prazo |
| `prazoLabel(prazo)` | `"2026-11"` → `"nov. de 2026"` |
| `caminhoSparkline(valores, opcoes)` | Caminhos SVG da silhueta do hero; `null` com < 2 pontos |

Um teste garante que `TIPOS_ATIVO` **cobre todos os tipos válidos do backend** — tipo novo
no model sem aparência aqui quebra a suíte em vez de virar ativo sem ícone em produção.

`caminhoSparkline` descarta ponto ausente (`null`/`undefined`/`''`) em vez de convertê-lo em
zero: `Number(null)` é 0 e desenharia um mergulho até a base que nunca existiu.

### `investimentosStyles.js`
Styled-components compartilhados: `Panel`, `PanelHeader`, `PanelTitle`, `AddButton`,
`IconBtn`, `EmptyState`, `ProgressTrack`/`ProgressFill`, `FormGroup`, `FormRow`,
`FormActions`, `IconPicker`/`IconChoice`, `ColorPicker`/`ColorChoice`, `Spinner`, `LoadingBox`.

Todo tempo/curva vem de `motion/tokens` (`DUR_CSS`, `EASE_CSS`) — nenhum número solto.

**`Spinner` precisa ser styled-component.** A versão antiga da página usava
`style={{ animation: 'spin 1s linear infinite' }}` referenciando um keyframe do
styled-components, cujo nome real é hasheado: o ⏳ nunca girava.

### `InvestimentosKpis.jsx`
Hero + faixa. Props `{ patrimonioTotal, aporteMes, rendimentoTotal, totalCofrinhos,
qtdCofrinhos, evolucao, aportesPorMes }`.

- Contagem de entrada com `useCountUp`. O alvo é **derivado** de `visivel`
  (`visivel ? patrimonioTotal : 0`), sem efeito — sem `IntersectionObserver` o número entra
  pronto, o que também torna o teste determinístico.
  **Quando não há contagem, o exibido é `patrimonioTotal` direto, sem passar pelo
  interpolador.** O hero mostra dinheiro: valor intermediário ali é defeito visível. (O
  `useCountUp` também foi endurecido contra `duration = 0`, que renderizava `-R$ ∞`.)
- Variação: `variacaoUltimoMes` de `utils/aportes` — **a mesma função do gráfico**. Não
  reimplementar; foi decisão explícita do spec para as duas leituras não divergirem.
- Sequência de aportes: `sequenciaDeAportes` de `utils/aportes`. Satura em `6+` porque a
  janela do ledger é de 6 meses (sequência longa real exige endpoint dedicado).
- `data-variacao` (`up`/`down`/`flat`) e `data-sequencia` existem para teste.

### `Sparkline.jsx`
Silhueta do patrimônio: dois `<path>`, sem eixos, sem interação, `aria-hidden`. É
**ornamento, não informação** — a leitura exata é do gráfico. A matemática vive em
`investimentosUtils.caminhoSparkline` (componente não exporta função: `react-refresh`).

### `EvolucaoPatrimonialChart.jsx`
Painel de evolução (11 testes). Decisões preservadas: eixo Y duplo, leitura no lugar de
tooltip flutuante, cores só por variável local, estado vazio próprio — ver `components/CLAUDE.md`.

Mudou no redesenho: a variação agora vem de `utils/aportes.variacaoPercentual` (era função
local) e o keyframe `traceIn` foi **removido** — a entrada é do `Reveal`, e dois fades
disputando o mesmo elemento é o defeito que o redesenho veio corrigir.

### `MetaInvestimentoPanel.jsx`
`MetaInvestimentoCard` (protagonista) + barra de resumo + configuração atrás de
**"Editar meta"** (`AnimatePresence`, `aria-expanded`/`aria-controls`). Antes o formulário
de renda ocupava o topo da página: é coisa que se configura uma vez.

`onSalvar` deve devolver `Promise<boolean>` — o editor **só fecha quando salvou**. Salvar com
erro e fechar mesmo assim faria o usuário perder o que digitou.

O CTA "Informe sua renda" do card abre este mesmo bloco e o foco vai para o input.

A configuração anima só `opacity` + `y`. **Não animar `height`** — forçaria layout por quadro.

### `CarteiraPanel.jsx` + `AtivoRow.jsx`
Lista de ativos com entrada escalonada. A **participação** de cada ativo usa como base
`Σ(valor + rendimento)`, o mesmo total do rodapé — senão as fatias passariam de 100% para
quem tem rendimento acumulado.

**Ações reveladas por hover/foco:** o gatilho é estado React
(`onMouseEnter`/`onMouseLeave`/`onFocus`/`onBlur`), a transição é CSS. Os botões **nunca saem
do DOM** — teclado e leitor de tela precisam alcançá-los, e cada um tem `aria-label` com o
nome do ativo (`"Aportar em CDB Inter"`), que é como os testes os localizam.
`data-acoes="visivel|oculto"` expõe o estado. Em `@media (hover: none)` as ações ficam
sempre visíveis: em tela de toque não existe hover.

`onBlur` só esconde quando o foco sai da linha inteira (`currentTarget.contains(relatedTarget)`).

### `CofrinhosPanel.jsx` + `CofrinhoCard.jsx`
Grade de metas. Progresso enche com mola (`SPRING.soft`, `scaleX`), profundidade no hover,
**conclusão distinta** (borda/halo azuis + badge, `data-concluido`).

**Saldo de cofrinho nunca é exibido negativo** — `Math.max(0, atual)` no número e
`progressoCofrinho` na barra. É invariante de domínio, não detalhe visual.

### `modals/`
`ModalShell` (casca) + `ModalInvestimento`, `ModalCofrinho`, `ModalAporte`,
`ModalMovimentarCofrinho`, `ModalConfirmacao`.

- `ModalShell` faz `AnimatePresence` (entrada **e saída** — antes os modais sumiam no corte),
  `role="dialog"` + `aria-modal` + `aria-labelledby`, fechar por **X, Esc e clique fora**.
- **Contrato de alvo:** modais com payload (`ModalAporte`, `ModalMovimentarCofrinho`) exigem
  que a página mantenha o objeto e alterne **só** `aberto`. Zerar o alvo no fechamento faz o
  nome sumir no meio do fade de saída. Por isso a página usa `{ aberto, alvo }` nesses dois
  estados. (Guardar o último alvo num `useRef` **não** serve: ler `ref.current` durante o
  render é reprovado pelo lint `react-hooks/refs`.)
- `ModalInvestimento` mantém RI-3: em edição o campo `valor` é `readOnly`/`disabled` e o
  payload leva só metadados.
- `ModalConfirmacao` existe porque `window.confirm` é proibido no projeto.

## Testes

Uma suíte por bloco (a página inteira não tinha nenhuma antes):
`investimentosUtils.test.js`, `InvestimentosKpis.test.jsx`, `MetaInvestimentoPanel.test.jsx`,
`CarteiraPanel.test.jsx`, `CofrinhosPanel.test.jsx`, `modals/modals.test.jsx`,
`EvolucaoPatrimonialChart.test.jsx`.

Mais `pages/Investimentos.test.jsx` (31 testes), que cobre o que **só existe na página**:
interação → API → estado → números recalculados.

| Bloco | Cobre |
|---|---|
| Carga inicial | soma de patrimônio, aporte lido do ledger, falha de rede |
| Aporte (RI-1) | payload, recálculo de hero e do mês, `recarregarAportes()`, validação, erro do backend |
| Cofrinho (RG-1) | depósito, saque com valor negativo, valor zero, erro de saque acima do saldo (RG-2) |
| CRUD de ativo | criação (RI-6), validações, edição **sem `valor`** (RI-3), exclusão com confirmação e cancelamento |
| CRUD de cofrinho | criação, validação, edição sem saldo no payload, exclusão pelo modal de edição, falha na exclusão |
| Meta (RM-1/RM-2) | percentual enviado como fração, editor segue aberto em erro |
| Carregamento | indicador presente antes dos dados, estados vazios, patrimônio zero sem `∞`/`NaN` |

Foi essa suíte que pegou o `-R$ ∞` do hero — as suítes de bloco, com props estáticas, não
exercitavam a **troca** de valor, que é onde o interpolador quebrava.

**Asserção de patrimônio precisa ser escopada.** O total aparece de propósito em dois
lugares (hero e leitura do gráfico); `getByText` solto falha por ambiguidade. Escopar pelo
hero via `[data-variacao]`.

- **Não há teste de quadros de animação** — é frágil e não pega regressão real. Cobrimos
  regra de negócio, interação e acessibilidade.
- `input[type=range]` não reage a teclado em jsdom: usar `fireEvent.change`.
- Fechamento de modal exige `waitFor` — a saída animada desmonta de forma assíncrona.
