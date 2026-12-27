# components/relatorios/

Responsabilidade: os blocos da página Relatórios. Todos recebem `linhas` e categorias prontas de `utils/relatorio`;
nenhum soma lançamento nem chama a API.

| Componente | O que mostra |
|---|---|
| `GastosPorMes` | uma coluna por mês, dividida em "só" de cada pessoa e casa. Cada coluna é um botão: escolher um mês faz a tela inteira falar dele. Até 760 px as colunas viram linhas de 44 px com o valor |
| `EmQue` | categorias, do maior gasto ao menor. No período, a parte no total; com um mês escolhido, o quanto mudou |
| `MesAMes` | tabela de comparação; no celular, lista. Os papéis de tabela são declarados à mão, porque `display: grid` os apagaria |
| `Mudanca` | "R$ 40,00 a mais (12%)". Sem verde nem vermelho: gastar mais não é erro |

## Regras

- **HTML e CSS, sem biblioteca de gráfico.** Uma coluna empilhada não justifica os 100 KB do recharts.
- **Um eixo só**, com marcas redondas (`marcasDoEixo`) e valor abreviado (`valorCurto`). O valor inteiro está sempre
  no topo da tela, na tabela e no nome acessível da coluna.
- Barra e amostra usam `marcaDe(pessoa)` (tom vivo com filete forte); `marcaDe(null)` é a casa, sempre entre as duas. O mês em
  curso leva um ponto em `--acao`.
- **O mês em curso não é comparado** nem entra na média: metade de um mês contra um mês inteiro pareceria economia.
- Exportar fica em Configurações; aportes, em Investimentos.
