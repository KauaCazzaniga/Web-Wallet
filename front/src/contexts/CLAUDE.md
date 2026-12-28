# contexts/

Responsabilidade: contextos de infraestrutura da aplicação (sessão, tema, casa e avisos).
Diferente de `context/` (dados financeiros), aqui ficam os contextos transversais.

## Arquivos

### `AuthContext.jsx`

Provider: `AuthProvider` — deve envolver toda a aplicação em `App.jsx`.

Acesso: `useContext(AuthContext)`.

| Export | Tipo | Descrição |
|--------|------|-----------|
| `user` | Object \| null | `{ _id, name, email }` |
| `authenticated` | boolean | true se há token válido |
| `sessaoVencida` | boolean | havia uma entrada neste aparelho e ela terminou: `/login` explica, em vez de só pedir a senha |
| `login(email, password)` | async fn | POST /auth/login, salva token + user |
| `logout()` | fn | Limpa localStorage, caches de dados do PWA e o cache de extratos (o login também), zera estado |
| `register(name, email, password)` | async fn | POST /auth/register |
| `forgotPassword(email)` | async fn | POST /auth/forgot-password — dispara o envio do código |
| `resetPassword(email, code, newPassword)` | async fn | POST /auth/reset-password — redefine com o código |
| `verifyEmail(email, code)` | async fn | POST /auth/verify-email — verifica e-mail por código |
| `resendVerification(email)` | async fn | POST /auth/resend-verification — reenvia o código de verificação |

A entrada dura **30 dias** e é lida já na primeira renderização (`utils/sessao.lerSessao`), sem espera. Resposta 401 de qualquer rota
passa por `sessaoRecusada`, que apaga a sessão e avisa este contexto.

**Chaves do localStorage** (ler só por `utils/sessao`):
- `@WebWallet:token` — JWT string
- `@WebWallet:user` — JSON do objeto user

### `ThemeContext.jsx`

Provider: `ThemeProvider`

Acesso: `useContext(ThemeContext)`. Publica `data-tema` no `<html>` antes da pintura; as cores vêm de `styles/tokens`.

| Export | Tipo | Descrição |
|--------|------|-----------|
| `isDark` | boolean | true = modo escuro |
| `toggleTheme()` | fn | Alterna e salva em localStorage |

**Chave do localStorage:** `@WebWallet:theme` (`"dark"` ou `"light"`, padrão claro)

### `EspacoContext.jsx`

`useEspaco()`: quem são as pessoas da casa e o jeito de cada uma (EC-11). Publica `data-jeito` no `<html>`.

| Export | Descrição |
|--------|-----------|
| `pessoas` | membros com `curto`, `inicial`, `tom` (ver `utils/pessoas`); sempre inclui quem entrou |
| `eu` / `outra` / `pessoaDe(id)` | `outra` é `null` para quem usa sozinho |
| `temEspaco`, `convite`, `podeConvidar` | situação da casa |
| `definirJeito({ cor?, formato? })` | muda na hora e **lança** se o servidor recusar (e volta atrás) |
| `receber(dados)` | guarda a resposta de aceitar convite, sem outro pedido |
| `recarregar()`, `carregando`, `falhou` | falha não bloqueia: a tela segue com a pessoa logada |

`@WebWallet:jeito` guarda o último jeito do aparelho, só para não abrir com a cor errada.

`useCorDaCasa()` é um contexto à parte (EC-14), para arrastar uma cor não redesenhar as telas:

| Export | Descrição |
|--------|-----------|
| `corDaCasa` / `corNoSite` / `emTeste` | a guardada, a que aparece agora e se há uma escolha ainda não salva. `null` é a original |
| `experimentar(cor)` / `desfazerPrevia()` | a prévia fica só na memória e vale em todas as telas. Recarregar, sair ou trocar de conta a descarta |
| `definirCorDaCasa(cor)` / `salvandoCor` | grava para os dois e **lança** se o servidor recusar; o site volta à de antes |

`@WebWallet:corDaCasa` guarda a última cor vista no aparelho: as telas de fora (Entrar, convite, página inicial) a usam. Sair da
conta não a apaga. Ler sempre por `normalizarCor` (`utils/cor`): o valor vira CSS.

### `AvisoContext.jsx`

`useAviso()`: `avisar(mensagem, { tipo: 'ok'|'erro', acoes: [{ nome, aoClicar }] })`. Um por vez; 5 s, ou 12 s com
ação, e o tempo para com o mouse ou o foco nele. `notify(mensagem, 'error')` é o formato que os hooks e
componentes antigos esperam.

## Regras

- Ordem dos providers em `App.jsx`: `ThemeProvider > AuthProvider > FinanceGate > EspacoProvider > AvisoProvider`.
- Não usar `window.alert` para erros de autenticação — lançar o erro para o
  formulário tratar com mensagem inline.
