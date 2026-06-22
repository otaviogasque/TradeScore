# Arquitetura dos Módulos — Backend NestJS

Cada módulo segue **Clean Architecture (DDD)** com quatro camadas isoladas. A regra de dependência é unidirecional: `presentation → application → domain`, com `infra` implementando interfaces definidas em `domain`.

---

## Estrutura de um Módulo

```
modules/<nome>/
├── <nome>.module.ts          ← Registro NestJS (providers, exports, imports)
├── domain/
│   ├── <nome>.entity.ts      ← Entidade: construtor, invariantes, métodos de negócio
│   ├── <nome>.entity.spec.ts ← Testes unitários puros (sem I/O)
│   ├── <nome>-rules.ts       ← Regras de negócio extraídas (evitar entidade gorda)
│   └── <nome>-status.ts      ← Enum de status do domínio
├── application/
│   ├── create-<nome>.use-case.ts   ← Orquestra criação via repositório + domínio
│   ├── list-<nome>.use-case.ts
│   ├── get-<nome>.use-case.ts
│   ├── update-<nome>.use-case.ts
│   └── *.use-case.spec.ts    ← Testes com repositório mockado
├── infra/
│   ├── <nome>.repository.ts  ← Implementação do repositório (Prisma/TypeORM)
│   └── <nome>.mapper.ts      ← Converte Prisma model ↔ Domain entity
└── presentation/
    ├── <nome>.controller.ts  ← Rotas HTTP, guards, decorators
    ├── create-<nome>.dto.ts  ← Validação de entrada (class-validator)
    └── update-<nome>.dto.ts
```

---

## Camadas e Responsabilidades

### `domain/`
- Entidades com regras de negócio puras — sem imports de Prisma, NestJS ou HTTP.
- Validações invariantes ficam no construtor ou em métodos da entidade.
- `*-rules.ts` extrai validações complexas para não engordar a entidade.
- `*-status.ts` define os valores possíveis de status como enum tipado.

### `application/`
- Use cases: recebem DTOs simples, delegam ao domínio e ao repositório.
- **Nunca** importam Prisma diretamente — apenas a interface do repositório.
- Cada use case é uma classe com um único método público (`execute`).
- Testáveis sem banco de dados (repositório é mockado nos specs).

### `infra/`
- `*.repository.ts`: implementação concreta usando `PrismaService` (injeta via DI).
- `*.mapper.ts`: converte `PrismaModel` (retornado pelo Prisma) em `DomainEntity` e vice-versa.
- Esta é a única camada que conhece detalhes de persistência.

### `presentation/`
- Controllers NestJS: recebem `@Body()`, `@Param()`, `@Query()`, chamam o use case correto.
- DTOs com `class-validator` (`@IsString()`, `@IsUUID()`, etc.) + `@ApiProperty()` para Swagger.
- Decorators personalizados: `@CurrentUser()`, `@Roles()`, `@Public()` (definidos em `shared/`).

---

## Módulos Disponíveis

| Módulo          | Domínio                                          |
|-----------------|--------------------------------------------------|
| `auth`          | Login, logout, refresh token, JWT strategy       |
| `users`         | Criação e gestão de usuários da plataforma       |
| `debtors`       | Inadimplentes: criação, listagem, atualização    |
| `negotiations`  | Negociações: ciclo de vida, parcelas, fechamento |
| `payments`      | Links de pagamento e formas de pagamento         |
| `receipts`      | Comprovantes de pagamento (upload S3)            |
| `commissions`   | Cálculo e configuração de comissões por usuário  |
| `notifications` | Criação e leitura de notificações por usuário    |
| `reports`       | Relatórios agregados e dashboards                |
| `audit`         | Log de atividades (auditoria de ações)           |
| `settings`      | Configurações globais da plataforma              |

---

## Shared

Código transversal que não pertence a nenhum módulo específico:

```
shared/
├── shared.module.ts
├── decorators/         ← @CurrentUser, @Public, @Roles
├── guards/             ← JwtAuthGuard, RolesGuard, TokenDenylistService
├── interceptors/       ← AuditInterceptor, LoggingInterceptor
├── exceptions/         ← AppExceptions (erros de domínio padronizados)
└── pipes/              ← ParseOptionalUuidPipe
```

---

## Fluxo de uma Requisição

```
HTTP Request
    └─ Controller (presentation)     ← valida DTO, extrai dados
        └─ Use Case (application)    ← orquestra domínio + repositório
            ├─ Entity (domain)       ← aplica regra de negócio
            └─ Repository (infra)    ← persiste via Prisma → Supabase/PostgreSQL
```

O frontend chama `lib/api/client.ts` → NestJS API (`/api/*`) → esta camada.
