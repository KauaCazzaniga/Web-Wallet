# context/

Responsabilidade: estado compartilhado entre páginas: categorias (as personalizadas vêm do servidor;
as ocultas, do localStorage) e controle de importação.

## Arquivos

### `FinanceContext.jsx`

Provider: `FinanceProvider` — recebe `userKey` (derivado de `user._id` ou
`user.email`) para isolar dados por usuário.

Hook de acesso: `useFinance()` — lança erro se usado fora do provider.

**Estados expostos:**

| Estado | Tipo | Fonte | Descrição |
|--------|------|-------|-----------|
| `legacyImportedTransactions` | Array | localStorage | Importações de versões antigas, à espera de `useMigracaoDeImportacoes` |
| `importedKeys` | Set | localStorage | Chaves do que já foi importado, para reconhecer repetição (`addImportedKeys`) |
| `customCats` | Array | servidor | Categorias da casa `{ key, label, icon, dona }` |
| `categoriasFalharam` | boolean | memória | A lista não veio do servidor: não permitir criar, renomear ou remover |
| `hiddenCatLabels` / `hiddenGfKeys` | Array | localStorage | Categorias e gastos fixos ocultos |

**Funções expostas:**

| Função | Parâmetros | O que faz |
|--------|-----------|-----------|
| `criarCategoria` / `renomearCategoria` / `removerCategoria` | — | Só mudam a lista depois de o servidor confirmar; lançam o erro para a tela |
| `recarregarCategorias()` | — | Relê do servidor |

**Chaves do localStorage:**

| Chave | Conteúdo |
|-------|----------|
| `@WebWallet:imports:${userKey}` | Transações importadas (legado) |
| `webwallet_hidden_cats:${userKey}` / `webwallet_hidden_gf:${userKey}` | Categorias ocultas |
| `webwallet_metas`, `webwallet_gastos_fixos_metas`, `webwallet_custom_cats` (`:${userKey}`) | Legado: enviados ao servidor uma vez e apagados só depois de ele confirmar |

## Regras

- **Metas não moram aqui**: o servidor é a única fonte (`services/metas`, lidas junto do extrato).
- **Padrão de hydration**: leitura em `useEffect([userKey])` com try/catch +
  flag `*Hydrated`; escrita só após `*Hydrated === true`.
- **Não salvar o mês aberto aqui**: ele fica no endereço (`hooks/useMesSelecionado`).
- `FinanceProvider` fica em `App.jsx` envolvendo todas as rotas — não mover
  para dentro de uma página específica.
