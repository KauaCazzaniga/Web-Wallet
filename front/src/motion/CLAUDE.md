# motion/

Responsabilidade: **fundação de movimento**: durações, curvas e as respostas ao mouse e ao toque. Tudo em CSS; o único
JavaScript é a posição do ponteiro e o deslizar do `Segmento`. Nenhuma biblioteca de animação.

## Arquivos

### `tokens.js`
Constantes puras. **Nenhum número de tempo/curva pode ser escrito solto em componente** —
foi a dispersão de durações (`0.35`, `0.4`, `0.25`, `0.2`, `0.15`, `0.18`, `0.22`) que fazia
a tela parecer amadora mesmo tendo animação.

| Export | Uso |
|--------|-----|
| `DUR` | `{ tap: 0.10, fast: 0.16, base: 0.26, slow: 0.42 }` em segundos; as telas usam `DUR_CSS` |
| `EASE` | `{ out: [0.16,1,0.3,1], inOut: [0.65,0,0.35,1] }` em bezier; as telas usam `EASE_CSS` |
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

## Regras de performance (inegociáveis)

- Animar **só** `transform` e `opacity`.
- Barra de progresso é `scaleX()` com `transform-origin: left`, **nunca** `width` — `width`
  força layout a cada quadro.
- `will-change` só durante a animação, nunca permanente.
- Todo bloco com transição CSS tem `@media (prefers-reduced-motion: reduce)` desligando-a.

## Efeitos de mouse e toque

- `efeitos.js` (CSS puro, para styled-components): `onda(cor)` nasce no ponto tocado e ocupa o `::after`;
  `linhaViva({ clicavel })` acende a linha sob o mouse e ocupa o `::before`; `marcaTexto` é o traço atrás de um valor,
  um por tela; `comMouse` e `comMovimento` envolvem a regra na media query certa.
- `ponteiro.js` publica a posição em `--x`/`--y`: ao tocar, em todo `button` e `a`; ao mover, só em `[data-brilho]`.
  Um ouvinte para o app, ligado em `main.jsx`. Sem ele (testes), o CSS cai no centro do elemento.
- `rolagem.js`: `animarNaRolagem(alvo, quadros, { assunto, faixa, de, ate })` conduz um elemento pela rolagem. Com `ViewTimeline`, o
  navegador anima sozinho; sem ele, os mesmos quadros andam por um ouvinte passivo e um `requestAnimationFrame` para todos. O
  `inset: 0px` é necessário: sem ele, o navegador desconta o `scroll-padding` da página. Só a página pública usa; nas telas do app,
  conteúdo não entra com a rolagem.
- `useDeslizar.js`: a marca do `Segmento` desliza da opção anterior até a nova (FLIP com Web Animations).
- Hover sempre dentro de `(hover: hover)`: no celular ele gruda depois do toque. `EASE_CSS.mola` só em peça pequena.
