<div align="center">

# TradeScore

**Plataforma interna de gestão de cobrança e negociação de dívidas da TradeStars.**

Clientes inadimplentes entram por sincronização com o BigQuery. Operadores negociam desconto e cronograma, geram cobrança em múltiplos gateways e acompanham comissão — e o resultado volta para o BigQuery.

[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://prisma.io)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Testes](https://img.shields.io/badge/testes-910%20passando-success)](#-testes)

</div>

---

## Sumário

- [O que é](#-o-que-é)
- [Visão geral](#-visão-geral)
- [Estrutura do monorepo](#-estrutura-do-monorepo)
- [Stack](#-stack)
- [Módulos do backend](#-módulos-do-backend)
- [Fluxo de dados: BigQuery ↔ TradeScore](#-fluxo-de-dados-bigquery--tradescore)
- [Rodando localmente](#-rodando-localmente)
- [Variáveis de ambiente](#-variáveis-de-ambiente)
- [Scripts úteis](#-scripts-úteis)
- [Testes](#-testes)
- [Arquitetura](#-arquitetura)
- [Deploy](#-deploy)
- [Documentação](#-documentação)

---

## 📌 O que é

Alunos e clientes com títulos financeiros em aberto são geridos por operadores de Cobrança. O TradeScore cobre o ciclo inteiro:

| Etapa | O que acontece |
|---|---|
| **Entrada** | Títulos e parcelas chegam do BigQuery por sincronização idempotente e auditável |
| **Negociação** | Operador propõe desconto e novo cronograma; acima do teto configurado, exige aprovação de gestor |
| **Cobrança** | Geração de PIX, boleto, cartão e recorrência via Asaas, Cielo ou PayPal |
| **Confirmação** | Webhook do gateway ou upload manual de comprovante |
| **Comissão** | Lançada automaticamente quando a negociação fecha, com regra por forma de pagamento ou taxa individual |
| **Devolução** | O status apurado volta ao BigQuery, fechando o ciclo com a origem |

Tudo com trilha de auditoria, controle de papéis e permissões por usuário.

---

## 🗺 Visão geral

```mermaid
flowchart LR
    BQ[(BigQuery<br/>inadimplentes)]
    subgraph TS[TradeScore]
        API[apps/api<br/>NestJS]
        DB[(PostgreSQL<br/>Supabase)]
        WEB[apps/web<br/>painel interno]
        CHK[apps/checkout<br/>página pública]
    end
    PAY[Asaas · Cielo · PayPal]

    BQ -->|financial-sync<br/>diário| API
    API -->|bigquery-writeback<br/>a cada 15 min| BQ
    API <--> DB
    WEB -->|proxy /api| API
    CHK -->|checkout público| API
    API <-->|cobranças e webhooks| PAY
```

O painel interno nunca fala com a API por domínio cruzado: o Next.js reescreve `/api/*` para o backend, mantendo o cookie de sessão em primeira parte.

---

## 📂 Estrutura do monorepo

Workspaces npm em `apps/*`.

```
TradeScore/
├── apps/
│   ├── api/          → Backend NestJS + Prisma  (porta 3001)
│   ├── web/          → Painel interno Next.js   (porta 6767)
│   └── checkout/     → Checkout público Next.js (porta 3002)
├── docs/             → Guia de uso e documentação de produto
├── scripts/          → Utilitários de manutenção
└── DOCUMENTACAO.md   → Documentação técnica completa
```

---

## 🧰 Stack

<table>
<tr><td valign="top" width="50%">

**Backend — `apps/api`**

- NestJS 11 + TypeScript
- Prisma 6 → PostgreSQL (Supabase)
- Passport JWT + SAML
- `@google-cloud/bigquery`
- Helmet, Throttler, Winston
- Jest

</td><td valign="top" width="50%">

**Frontend — `apps/web` · `apps/checkout`**

- Next.js 16 + React 19
- Tailwind CSS + Radix UI
- Recharts (gráficos)
- Sonner (toasts)
- Firebase Auth (SSO SAML)
- Axios

</td></tr>
</table>

**Autenticação:** login SSO via Firebase/SAML no frontend → o `idToken` é trocado em `POST /auth/session-login` por um par de JWTs próprios da aplicação, entregues em cookies `httpOnly`. Papel e setor são resolvidos ao vivo contra o Supabase de origem a cada login.

---

## 🧩 Módulos do backend

Cada módulo segue Clean Architecture com quatro camadas isoladas — ver [`apps/api/src/modules/README.md`](apps/api/src/modules/README.md).

| Módulo | Responsabilidade |
|---|---|
| `auth` | Login SAML, refresh, logout, denylist de token |
| `users` | Contas internas, papéis, permissões individuais |
| `customers` | Cadastro consolidado, notas internas, blacklist |
| `financial-titles` | Título original e suas parcelas, agnóstico de origem |
| `financial-sync` | Importação idempotente e auditável a partir do BigQuery |
| `bigquery-writeback` | Devolução do status apurado para o BigQuery |
| `negotiations` | Renegociação: desconto, cronograma, aprovação, fechamento |
| `billing` | Cobranças PIX/boleto/cartão/recorrência, webhooks, estorno |
| `payments` | Links e registro de pagamento (fluxo legado, ainda em uso) |
| `receipts` | Upload e validação manual de comprovante |
| `commissions` | Regras por forma de pagamento e lançamento por negociação |
| `campaigns` | Campanhas com teto de desconto próprio |
| `dashboard` · `reports` | Indicadores e relatórios agregados |
| `notifications` | Central de notificações por usuário |
| `audit` | Trilha de todas as ações do sistema |
| `settings` | Parâmetros globais (teto de desconto, juros por atraso) |
| `guide` | Conteúdo editável do guia de uso |

---

## 🔄 Fluxo de dados: BigQuery ↔ TradeScore

O ciclo é bidirecional e desacoplado nos dois sentidos.

```mermaid
sequenceDiagram
    participant BQ as BigQuery
    participant Sync as financial-sync
    participant DB as PostgreSQL
    participant Neg as Negociação
    participant Box as Outbox
    participant Flush as writeback

    Note over BQ,DB: Entrada — diária
    BQ->>Sync: linhas de inadimplentes
    Sync->>Sync: agrupa em títulos + parcelas
    Sync->>DB: grava e registra no ledger

    Note over Neg,BQ: Devolução — a cada 15 min
    Neg->>Box: enfileira status ao fechar
    Flush->>Box: lê lote pendente
    Flush->>BQ: append em tradescore_status
```

**Idempotência.** Cada parcela importada deixa rastro em `sync_source_records` com o `real_id` da origem. Reexecutar a sincronização pula o que já entrou em vez de duplicar — e o mesmo identificador é o que permite casar os dois lados na devolução.

**Por que outbox na volta.** Escrever no BigQuery dentro do request que fecha um acordo acoplaria a operação à disponibilidade de um sistema externo. A mudança apenas enfileira; um job periódico empurra o lote e faz retry.

**Por que tabela separada.** A `inadimplentes` é recriada por completo a cada carga do ETL a montante — todas as linhas compartilham o mesmo `_carregado_em`. Status escrito nela seria apagado na recarga seguinte. A devolução vai para `tradescore_status` (append-only) e uma view junta as duas em `inadimplentes_com_status`. DDL em [`apps/api/bigquery-writeback.sql`](apps/api/bigquery-writeback.sql).

---

## 🚀 Rodando localmente

**Pré-requisitos:** Node.js 20+, npm 10+, acesso a um projeto Supabase.

```bash
git clone <url-do-repo>
cd TradeScore
npm install
```

Configure o ambiente a partir dos exemplos:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Prepare o banco e suba os serviços:

```bash
cd apps/api
npx prisma generate
npx prisma migrate deploy
npm run dev              # API   → http://localhost:3001/api

cd ../web
npm run dev              # Painel → http://localhost:6767

cd ../checkout
npm run dev              # Checkout → http://localhost:3002
```

> **Atenção:** o `FRONTEND_URL` da API **substitui** a allow-list de CORS em vez de complementar. Inclua todas as origens que for usar, inclusive a do checkout, ou as requisições são rejeitadas com `Origin não permitida`.

---

## 🔐 Variáveis de ambiente

Os arquivos `.env.example` de cada app documentam cada variável e onde obtê-la. Os grupos principais da API:

| Grupo | Variáveis | Para quê |
|---|---|---|
| Banco | `DATABASE_URL_SANDBOX`, `DIRECT_URL_SANDBOX` | Conexão Prisma → Supabase |
| Servidor | `PORT`, `FRONTEND_URL`, `REQUEST_TIMEOUT_MS` | Porta, CORS, timeout |
| JWT | `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_TTL` | Sessão própria da aplicação |
| Firebase | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_API_KEY` | Verificação do SSO SAML |
| Origem de usuários | `SOURCE_SUPABASE_URL`, `SOURCE_SUPABASE_KEY` | Papel e setor resolvidos no login |
| BigQuery | `BIGQUERY_SERVICE_ACCOUNT`, `FINANCIAL_SYNC_ENABLED` | Sincronização e devolução |
| Agendamento | `CRON_SECRET` | Autentica as rotas de cron |
| Gateways | `ASAAS_*`, `CIELO_*`, `PAYPAL_*` | Cobrança e webhooks |
| Checkout | `CHECKOUT_LINK_SECRET`, `CHECKOUT_PUBLIC_URL` | Assinatura dos links públicos |

> Nesta branch (`dev`) o código lê as variáveis com sufixo `_SANDBOX`, mantendo homologação isolada do par sem sufixo usado em produção.
>
> ⚠️ Nenhum `.env` vai para o repositório — todos estão no `.gitignore`. Chaves de service account e segredos de gateway nunca devem ser commitados nem trafegar por chat.

---

## 🛠 Scripts úteis

Executados a partir de `apps/api`:

| Comando | O que faz |
|---|---|
| `npm run dev` | API em modo watch |
| `npm run build` | `prisma generate` + build Nest |
| `npm test` | Suíte completa |
| `npm run prisma:migrate` | Cria e aplica migração em desenvolvimento |
| `npm run prisma:seed` | Popula papéis, permissões e usuário inicial |
| `npm run sync:users` | Importa usuários do Supabase de origem |
| `npm run sync:financial-initial-load` | Carga inicial a partir do BigQuery |
| `npm run import:inadimplentes -- "<arquivo.csv>"` | Carga a partir de um CSV exportado — análise por padrão, `--execute` para gravar |

Rotas agendadas pelo [`vercel.json`](apps/api/vercel.json), autenticadas por `CRON_SECRET`:

| Rota | Frequência |
|---|---|
| `GET /api/financial-sync/cron` | Diária, 6h |
| `GET /api/bigquery-writeback/flush` | A cada 15 min |

---

## ✅ Testes

```bash
cd apps/api
npm test                 # 910 testes · 112 suítes
npm run test:cov         # com cobertura
npm test -- <caminho>    # arquivo ou pasta específica
```

Testes de domínio rodam sem I/O; use cases usam repositório mockado. Nenhum teste depende de banco, BigQuery ou gateway real.

---

## 🏛 Arquitetura

Regra de dependência unidirecional, com `infra` implementando o que `domain` define:

```
presentation  →  application  →  domain
                                    ↑
                                  infra
```

```
modules/<nome>/
├── domain/          regras de negócio puras — sem Prisma, sem NestJS, sem HTTP
├── application/     use cases: uma classe, um execute(); repositório por interface
├── infra/           única camada que conhece persistência e serviços externos
└── presentation/    controllers, DTOs com class-validator, guards
```

Detalhamento em [`apps/api/src/modules/README.md`](apps/api/src/modules/README.md).

---

## ☁️ Deploy

Três projetos na Vercel, com deploy automático a partir do repositório.

| App | Projeto | Produção |
|---|---|---|
| Painel | `trade-score-web` | https://trade-score-web.vercel.app |
| API | `trade-score-api` | https://trade-score-api.vercel.app/api |
| Checkout | — | https://payment.tradestars.com.br |

Variáveis de ambiente são configuradas por projeto e por ambiente (Production / Preview) no painel da Vercel. **Toda variável nova exige redeploy para entrar em vigor.**

> Agendadores em memória (`@Cron` do `@nestjs/schedule`) não disparam de forma confiável em ambiente serverless, porque o processo não sobrevive entre requisições. O agendamento real é o do `vercel.json`, que chama as rotas de cron.

---

## 📚 Documentação

| Documento | Conteúdo |
|---|---|
| [`DOCUMENTACAO.md`](DOCUMENTACAO.md) | Documentação técnica completa: rotas, DTOs, guards, schema, migrations |
| [`docs/DOCUMENTACAO_DE_USO.md`](docs/DOCUMENTACAO_DE_USO.md) | Guia de uso do produto, tela a tela |
| [`apps/api/src/modules/README.md`](apps/api/src/modules/README.md) | Convenções de arquitetura dos módulos |

O guia de uso também é servido dentro do próprio painel, em `/docs`, com edição pelo time.

---

<div align="center">
<sub>Uso interno — TradeStars</sub>
</div>
