# components/investimentos/

Responsabilidade: blocos da aba Investimentos. A página (`pages/Investimentos.jsx`) é só
shell + estado + composição; **toda** apresentação mora aqui.

Origem: `docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`. Antes a página
tinha 1603 linhas, nenhum teste e todos os blocos executavam o mesmo fade de 0,35 s
simultaneamente no mount — um flash e nunca mais nada.

## Ordem da tela (hierarquia decidida, não arbitrária)

1. **Hero patrimonial** (`InvestimentosKpis`) — número grande, variação, sequência, silhueta
2. **Faixa de indicadores** (mesmo arquivo) — aporte e rendimento, duas colunas (uma até 520 px)
3. **Evolução Patrimonial** (`EvolucaoPatrimonialChart`) — subiu; é a peça que conta a
   história de crescimento e estava no fim da página
4. **Meta do mês** (`MetaInvestimentoPanel`) — a config desceu do topo para trás de um botão
5. **Carteira** (`CarteiraPanel` + `AtivoRow`)

Patrimônio = soma dos ativos com rendimento. **Os cofrinhos foram descontinuados na interface**
(2026-12); os dados seguem no banco.

## Arquivos

### `investimentosUtils.js` — funções puras (alvo primário de teste)

| Export | Descrição |
|--------|-----------|
| `TIPOS_ATIVO` | Catálogo de UI. As **chaves** vêm de `services/investments.TIPOS_INVESTIMENTO` (espelho do enum do model); este mapa só acrescenta rótulo/ícone/cor |
| `tipoInfo(key)` | Metadados do tipo; cai em `Outro` para tipo desconhecido (dado legado não quebra a lista) |
| `fmt` / `fmtPct` / `fmtMesAno` | Formatação (moeda sempre arredondada antes) |
| `participacao(valor, total)` | Fatia do ativo na carteira, 0..1, sem divisão por zero |
| `caminhoSparkline(valores, opcoes)` | Caminhos SVG da silhueta do hero; `null` com < 2 pontos |

Um teste garante que `TIPOS_ATIVO` **cobre todos os tipos válidos do backend** — tipo novo
no model sem aparência aqui quebra a suíte em vez de virar ativo sem ícone em produção.

`caminhoSparkline` descarta ponto ausente (`null`/`undefined`/`''`) em vez de convertê-lo em
zero: `Number(null)` é 0 e desenharia um mergulho até a base que nunca existiu.

### `investimentosStyles.js`
Styled-components compartilhados: `Panel`, `PanelHeader`, `PanelTitle`, `AddButton`,
`IconBtn`, `EmptyState`, `ProgressTrack`, `FormGroup`, `FormRow`,
`FormActions`, `Spinner`, `LoadingBox`.

Todo tempo/curva vem de `motion/tokens` (`DUR_CSS`, `EASE_CSS`) — nenhum número solto.

**`Spinner` precisa ser styled-component.** A versão antiga da página usava
`style={{ animation: 'spin 1s linear infinite' }}` referenciando um keyframe do
styled-components, cujo nome real é hasheado: o ⏳ nunca girava.

### `InvestimentosKpis.jsx`
Hero + faixa. Props `{ patrimonioTotal, aporteMes, rendimentoTotal, evolucao,
aportesPorMes, semHistorico }`. `semHistorico` (ativos congelados, RP-12) tira variação e silhueta;
`aporteMes: null` é mês que não carregou.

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

**Rendimento derivado (RR-1/RR-6).** O stat "Rendimento" mostra o **bruto** — é o número do
extrato do banco e o que mantém isento e tributado comparáveis. O líquido de IR/IOF entra
como leitura secundária, e **só quando difere do bruto**: em LCI/LCA/poupança (isentos) os
dois são iguais e repetir o valor só faria ruído. O selo do indexador (`CDI`) aparece
apenas em ativo derivado — num ativo manual ele diria "este número é acompanhado", que seria
mentira. `data-rendimento="derivado|manual"` e `data-indexador` expõem o estado ao teste.

**Quem decide se é derivado é o backend**, via `rendimentoCalculado`/`indexador` no
payload de `GET /investments` — a UI não reinterpreta a taxa. Uma segunda interpretação
aqui poderia divergir da que de fato vale.

**Aportes em ativo pausados (RP-12).** Com `APORTE_ATIVO_PAUSADO` (`constants/investimentos`)
a página passa `motivoAportePausado` ao `CarteiraPanel`, que o mostra em texto visível, e cada
"Aportar" fica com `aria-disabled` + `aria-describedby` apontando para ele. Não usar
`disabled`: tiraria o botão do teclado e a explicação junto.

### `modals/`
`ModalShell` (casca) + `ModalInvestimento`, `ModalAporte`, `ModalConfirmacao`.

- `ModalShell` faz `AnimatePresence` (entrada **e saída** — antes os modais sumiam no corte),
  `role="dialog"` + `aria-modal` + `aria-labelledby`, fechar por **X, Esc e clique fora**.
- **Contrato de alvo:** o `ModalAporte` recebe o ativo como payload e exige
  que a página mantenha o objeto e alterne **só** `aberto`. Zerar o alvo no fechamento faz o
  nome sumir no meio do fade de saída. Por isso a página usa `{ aberto, alvo }` nesse
  estado. (Guardar o último alvo num `useRef` **não** serve: ler `ref.current` durante o
  render é reprovado pelo lint `react-hooks/refs`.)
- `ModalInvestimento` mantém RI-3: em edição o campo `valor` é `readOnly`/`disabled` e o
  payload leva só metadados. **RR-1**: o campo `rendimento` só existe na edição (na criação
  não há curva nem histórico) e é `readOnly`/`disabled` quando derivado, com o líquido na
  copy e uma dica sob a taxa confirmando o indexador reconhecido. Em ativo manual ele é
  editável e **só então** entra no payload — a prop `derivado` carrega a leitura do ativo.
  Com `congelado`, a copy não promete que o rendimento se atualiza sozinho.
- `ModalAporte` descreve o aporte como transferência, não como despesa.
- `ModalConfirmacao` existe porque `window.confirm` é proibido no projeto.

## Testes

Uma suíte por bloco (a página inteira não tinha nenhuma antes):
`investimentosUtils.test.js`, `InvestimentosKpis.test.jsx`, `MetaInvestimentoPanel.test.jsx`,
`CarteiraPanel.test.jsx`, `AtivoRow.test.jsx`,
`modals/modals.test.jsx`, `EvolucaoPatrimonialChart.test.jsx`.

`AtivoRow.test.jsx` nasceu com o rendimento derivado: cobre bruto × líquido, o selo do
indexador, o ativo isento que não repete o número e as ações por teclado.

Mais `pages/Investimentos.test.jsx`, que cobre o que **só existe na página**:
interação → API → estado → números recalculados.

| Bloco | Cobre |
|---|---|
| Carga inicial | soma de patrimônio, aporte lido do ledger, falha de rede |
| Aporte (RI-1) | payload, recálculo de hero e do mês, `recarregarAportes()`, validação, erro do backend |
| CRUD de ativo | criação (RI-6), validações, edição **sem `valor`** (RI-3), exclusão com confirmação e cancelamento |
| Meta (RM-1/RM-2) | percentual enviado como fração, editor segue aberto em erro |
| Carregamento | indicador presente antes dos dados, estados vazios, patrimônio zero sem `∞`/`NaN` |

Foi essa suíte que pegou o `-R$ ∞` do hero — as suítes de bloco, com props estáticas, não
exercitavam a **troca** de valor, que é onde o interpolador quebrava.

**Asserção de patrimônio precisa ser escopada.** O total aparece de propósito em dois
lugares (hero e leitura do gráfico); `getByText` solto falha por ambiguidade. Escopar pelo
hero via `[data-variacao]`.

`Investimentos.test.jsx` substitui `constants/investimentos` por um mock mutável: o padrão é
pausado (RP-12) e as regras de aporte RI-1 rodam com a pausa desligada, para continuarem
cobertas até a etapa 2.

- **Não há teste de quadros de animação** — é frágil e não pega regressão real. Cobrimos
  regra de negócio, interação e acessibilidade.
- `input[type=range]` não reage a teclado em jsdom: usar `fireEvent.change`.
- Fechamento de modal exige `waitFor` — a saída animada desmonta de forma assíncrona.
