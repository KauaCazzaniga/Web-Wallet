# components/investimentos/

Responsabilidade: os blocos da página Investimentos. As contas ficam em `utils/investimentos` e `utils/aportes`; o
estado e as chamadas, na página. Cada formulário grava o próprio envio e devolve o resultado em `aoSalvar`.

| Componente | O que faz |
|---|---|
| `LinhaAtivo` | dona, tipo, taxa, parte no total, valor com rendimento. Editar e excluir só na linha de quem está usando (EC-4) |
| `FormularioAtivo` | criar ou editar. Na edição `valor` não existe (RI-3) e `rendimento` só aparece quando o servidor não reconhece a taxa (RR-1): enviar qualquer um deles devolve 400 |
| `AportarEmAtivo` | aporte em um ativo existente (RI-1). Só é aberto com `APORTE_ATIVO_PAUSADO` desligado |
| `MetaDoMes` | renda e percentual de **quem está usando**, contra os aportes só dela. Abaixo da meta, `--negativo`; batida, `--positivo` (RM-4, o inverso de um limite de gasto) |
| `AportesPorMes` | últimos seis meses, por pessoa, lidos dos lançamentos |

## Regras

- **Patrimônio = valor + rendimento bruto** de todos os ativos. O bruto é o número do extrato do banco; o líquido de
  IR e IOF é leitura secundária e só aparece quando difere dele.
- **Congelado (RP-12): a ação de aportar não aparece**, e `MOTIVO_APORTE_PAUSADO` explica em uma frase. Nada de botão
  desabilitado.
- Quem decide se o rendimento é calculado é o servidor (`rendimentoCalculado`, `indexador`); a tela não interpreta a taxa.
- **Aporte nunca se deriva do ativo**: `mesInicio` é o mês de criação. Mês que não carregou é `null`, nunca zero.
- A curva de evolução do patrimônio foi retirada: com os valores parados ela seria inventada. Refazer na etapa 2 da
  Pluggy, com posições reais, em **um eixo só**.
- A página recarrega com `aoLimparExtratos`: um aporte feito em Lançar cria um ativo.
