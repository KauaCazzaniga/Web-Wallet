# motion/

Responsabilidade: **fundação de movimento** do projeto. Fonte única de durações, curvas,
molas e da entrada de blocos. Nasceu no redesenho da aba Investimentos
(`docs/superpowers/specs/2026-08-17-investimentos-redesign-design.md`) e é a referência
que as telas novas usam e Relatórios deve herdar.

Biblioteca: **Motion** (`motion/react`, pacote `motion`). O uso é **deliberadamente misto**:
orquestração de entrada, `AnimatePresence` e molas em resposta a gesto usam Motion; hover e
transições simples ficam em CSS, que é mais barato e não paga custo de JS por quadro. Isso é
intencional, não inconsistência.

## Arquivos

### `tokens.js`
Constantes puras. **Nenhum número de tempo/curva pode ser escrito solto em componente** —
foi a dispersão de durações (`0.35`, `0.4`, `0.25`, `0.2`, `0.15`, `0.18`, `0.22`) que fazia
a tela parecer amadora mesmo tendo animação.

| Export | Uso |
|--------|-----|
| `DUR` | `{ tap: 0.10, fast: 0.16, base: 0.26, slow: 0.42 }` — segundos (Motion) |
| `EASE` | `{ out: [0.16,1,0.3,1], inOut: [0.65,0,0.35,1] }` — bezier (Motion) |
| `SPRING` | `{ press: {420/28}, soft: {180/22} }` — já com `type: 'spring'` embutido |
| `STAGGER` | `0.055` — intervalo da entrada escalonada |
| `REVEAL_Y` | `12` — deslocamento vertical da entrada |
| `DUR_CSS` / `EASE_CSS` | espelho em string para `styled-components` |
| `atraso(indice)` | atraso escalonado de um item |
| `transicao(dur, ease)` | objeto `transition` de tempo fixo |

### `useReducedMotion.js`
`prefers-reduced-motion` do sistema, reativo. Implementado com **`useSyncExternalStore`**,
não com `useState` + efeito: a preferência é estado externo, e sincronizá-la por efeito
dispara render em cascata (o lint `react-hooks/set-state-in-effect` reprova).
Exporta também `prefereMovimentoReduzido()` (leitura síncrona) e
`CONSULTA_MOVIMENTO_REDUZIDO` (a media query — os testes montam matchMedia em cima dela).

### `useEntradaNoViewport.js`
Visibilidade **one-shot** por `IntersectionObserver` (callback ref,
para funcionar em nó montado depois do carregamento). Retorna
`{ ref, visivel, animavel }`.

**`animavel` é o contrato que torna a página testável**: sem `IntersectionObserver`
(jsdom, browsers antigos) ele é `false`, `visivel` já nasce `true` e quem anima renderiza o
**estado final direto**. É por isso que os testes leem valores exatos sem esperar animação.

### `Reveal.jsx`
Único lugar que decide como as coisas aparecem: `opacity 0→1` + `translateY 12px→0`,
escalonado por `index`, **uma vez só** (`once`). Reanimar ao rolar de volta faz a página
parecer instável.

Props: `{ index, delay, y, amount, as, ...resto }` — `resto` inclui `className`, então
`styled(Reveal)` funciona.

**Garantia de acessibilidade (coberta por teste):** com `prefers-reduced-motion` o `Reveal`
renderiza a tag pedida, **estática e visível** (`data-reveal="estatico"`) — ninguém fica com
a tela em branco esperando um gatilho que não vai animar.

## Vocabulário de movimento

| Gatilho | Como | Ferramenta |
|---|---|---|
| Entrada no viewport | `opacity` + `translateY`, escalonado 55 ms, uma vez | Motion (`Reveal`) |
| Hover | elevação de 2 px, borda acendendo, ações surgindo — 160 ms | CSS |
| Ação / estado | molas: barra enchendo, modal entrando **e saindo** | Motion |

## Regras de performance (inegociáveis)

- Animar **só** `transform` e `opacity`.
- Barra de progresso é `scaleX()` com `transform-origin: left`, **nunca** `width` — `width`
  força layout a cada quadro. Vale para `AtivoRow` e `MetaInvestimentoCard`.
- `will-change` só durante a animação, nunca permanente (o Motion já gerencia; não fixar
  `will-change` em CSS).
- Todo bloco com transição CSS tem `@media (prefers-reduced-motion: reduce)` desligando-a.

## Efeitos de mouse e toque

- `efeitos.js` (CSS puro, para styled-components): `onda(cor)` nasce no ponto tocado e ocupa o `::after`;
  `linhaViva({ clicavel })` acende a linha sob o mouse e ocupa o `::before`; `marcaTexto` é o traço atrás de um valor,
  um por tela; `comMouse` e `comMovimento` envolvem a regra na media query certa.
- `ponteiro.js` publica a posição em `--x`/`--y`: ao tocar, em todo `button` e `a`; ao mover, só em `[data-brilho]`.
  Um ouvinte para o app, ligado em `main.jsx`. Sem ele (testes), o CSS cai no centro do elemento.
- `useDeslizar.js`: a marca do `Segmento` desliza da opção anterior até a nova (FLIP com Web Animations).
- Hover sempre dentro de `(hover: hover)`: no celular ele gruda depois do toque. `EASE_CSS.mola` só em peça pequena.
