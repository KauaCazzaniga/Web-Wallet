# hooks/

Responsabilidade: hooks reutilizáveis de lógica de estado e efeitos.

## Arquivos

### `useTransactions.js`

Extrato do mês selecionado, edição e exclusão (criar é de `services/lancamentos`). Recebe `mesSelecionado`
("YYYY-MM") e `{ notify }`. O cache não é dele: fica em `services/extratos`, compartilhado entre telas.

- Toda mutação chama o `limparExtratos()` do serviço: invalida **todos** os meses, porque editar a data ou
  sincronizar o banco mexe em mais de um. O hook recarrega sozinho quando outra tela o chama.
- Guarda o mês junto do extrato: números de um mês nunca aparecem sob o nome de outro, e só vale a
  resposta do pedido mais recente.
- Falha: `erro` fica true e o último extrato do mês continua na tela. Sem nenhum, `temDados` é false e a
  página mostra o erro no lugar dos valores.
- Exclusão é otimista e volta atrás se o servidor recusar.

| Campo | Descrição |
|---|---|
| `transacoesMes` | Transações do mês, por data decrescente |
| `limites` | Metas do servidor para o mês; `null` sem dados |
| `temDados` / `erro` | Há extrato para mostrar / a última carga falhou |
| `loadingMes` / `saving` | Carga do mês / gravação em curso |
| `fetchMesSelecionado({ silent?, skipCache? })` | Recarrega; devolve se conseguiu |
| `editTransaction(id, changes)` | PATCH parcial |
| `requestDelete` / `cancelDelete` / `confirmDelete` / `delConfirm` | Exclusão com confirmação |

Não existe mais "Excluir tudo", nem na tela nem no backend.

### `useSincronizacaoBancaria.js`

Lê `/pluggy/status`, sincroniza e mantém as contas da casa (os totais são de `resumirContas`, em `utils/contas`). Consumido por Mês, Lançamentos e
Nossa casa, que passam `limparExtratos` em `onSincronizado`: as telas abertas recarregam sozinhas.

- As conexões são as da **casa**: quem abre o app atualiza os bancos dos dois.
- Ao abrir, sincroniza só se `precisaSincronizar`, em segundo plano e **uma conexão por vez**.
- `sincronizarAgora()` envia `forcarColeta: true`.
- No máximo uma tentativa automática por conexão a cada 15 min, **mesmo com erro**. A memória
  fica no módulo, porque trocar de tela remonta o hook. Testes chamam `limparTentativas()`.
- `iniciadoRef` impede o disparo duplo do StrictMode.
- 409 e tempo esgotado significam "ainda rodando", não falha. 403 esconde a integração.
- `verificar()` relê o status depois de cadastrar, testar ou remover as chaves.
- Falha no status não quebra a tela: a integração só não aparece.
- Contas, status e mês são relidos uma única vez no fim, mesmo com falha parcial.

### `useRepetidos.js`

Gastos que podem estar em dobro (RP-21); `null` enquanto carrega. Falha não vira aviso: a tela só não afirma nada.

### `useMesSelecionado.js`

O mês em foco em Mês e Lançamentos, guardado em `?mes=`. O atual não aparece no endereço: abrir o app é sempre
abrir no mês atual. Se a lista de meses falhar, as setas continuam funcionando.

### `useTrocaDeCategoria.jsx`

`{ abrir(lancamento), dialogo }`. Troca, avisa com "Desfazer" e, quando o lançamento tem `destinatario`, oferece
"Usar sempre para <destinatário>" (EC-10), que também pode ser desfeito.

### `useMigracaoDeImportacoes.js`

Leva para o servidor, uma vez por abertura, as importações que versões antigas guardavam no navegador.

## Regras

- **Extrato só por `services/extratos`** (ou por este hook): GET direto em `/wallet/extrato` repete
  requisições e perde o aviso de falha.
- Quem muda lançamentos fora deste hook chama `limparExtratos()`: as telas abertas recarregam sozinhas.
