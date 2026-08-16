# services/

Responsabilidade: clientes HTTP e integrações com serviços externos.

## Arquivos

### `api.js`

Instância Axios configurada para comunicação com o backend Node.js.

| Configuração | Valor |
|-------------|-------|
| `baseURL` | `http://localhost:3000/api` |
| `timeout` | 10 000 ms |

**Interceptor de requisição:** injeta `Authorization: Bearer <token>` se
`@WebWallet:token` existir no localStorage.

**Interceptor de resposta:** loga erro `401` no console (token expirado).
Não faz logout automático — comportamento a implementar futuramente.

**Uso:**
```js
import api from '../services/api';

// GET
const { data } = await api.get('/wallet/extrato/2025-03');

// POST
await api.post('/wallet/transacao', { competencia, tipo, categoria, valor, descricao });

// PUT
await api.put(`/wallet/${comp}/limites`, { limites });

// DELETE
await api.delete(`/wallet/${comp}/transacao/${id}`);
```

### `investments.js`

Wrapper axios dos endpoints de investimentos/cofrinhos. Exporta `TIPOS_INVESTIMENTO`
(`Object.freeze`) — espelha o enum `TIPOS_VALIDOS` do model `Investment.js`, fonte única
no frontend.

| Função | Endpoint |
|--------|----------|
| `aportarAtivo(id, valor, competencia?)` | `PATCH /investments/:id/aportar` |
| `depositarCofrinho(id, valor, competencia?)` | `PATCH /investments/goals/:id/depositar` (competência opcional, 3º parâmetro) |
| `obterConfigInvestimento()` | `GET /investments/config` → `{ rendaMensal, percentualSugestao, sugestaoMensal }` |
| `salvarConfigInvestimento(payload)` | `PUT /investments/config` (body `{ rendaMensal?, percentualSugestao? }`) |
| `obterAportesPorCompetencia(competenciaFinal, meses?)` | `GET /wallet/extrato/:mes` (um por mês da janela) → `[{ competencia, aporte }]` cronológico |

`obterAportesPorCompetencia` lê o **ledger** (transações `categoria: 'Investimentos'`) e
soma via `utils/aportes`. Fica aqui, e não na página, para nenhuma tela precisar saber que
"aporte" mora no extrato da carteira — foi esse vazamento que fez a aba Investimentos
derivar aporte de `mesInicio` e não captar histórico. Usa `Promise.allSettled`: um mês que
falhe vira aporte 0 em vez de derrubar a série; mês sem carteira devolve extrato virtual
(`transacoes: []`).

`depositarCofrinho` só inclui `competencia` no body quando informada (compatível com
chamadas antigas).

## Regras

- **Não criar instâncias Axios avulsas** — importar sempre esta instância para
  que o interceptor de autenticação funcione.
- Chamadas à API Gemini/Groq/Mistral (parsing de PDF) **não passam por aqui** —
  são feitas diretamente em `geminiParser.js` com chaves do `.env` do frontend.
- Se o backend mudar de porta, alterar **apenas** o `baseURL` aqui.
- Não adicionar lógica de retry neste arquivo — tratar erros em cada chamada
  individualmente ou em utils dedicados.
