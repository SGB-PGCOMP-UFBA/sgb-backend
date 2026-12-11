# Arquitetura — SGB API

Mapa do código. As regras de estilo (nomes, pastas, imports, erros HTTP) estão
em [CONVENTIONS.md](CONVENTIONS.md); as regras de bolsa, em
[business-rules.md](business-rules.md); os termos, em [GLOSSARY.md](GLOSSARY.md).

## Visão geral

NestJS 9 com TypeORM sobre PostgreSQL. Todas as features vivem na raiz de
`src/` e são registradas em `src/app.module.ts`. `src/main.ts` fixa o fuso
(`APP_TIME_ZONE`), registra o `AllExceptionsFilter` e um `ValidationPipe`
global (`whitelist`, `forbidNonWhitelisted`, `transform`) cujos erros saem pela
`CustomValidationException`. As rotas são versionadas por prefixo (`v1/...`).

## Módulos de domínio

| Módulo | Pasta | O que faz |
| --- | --- | --- |
| scholarship | `src/scholarship/` | Bolsas: cadastro, edição, status derivado das datas, vagas, contagens e listas para relatórios. Regras em `utils/`. |
| enrollment | `src/enrollment/` | Matrículas (mestrado ou doutorado) que ligam estudante, orientador e bolsas. |
| agency | `src/agency/` | Agências de fomento e as vagas concedidas a cada uma, por curso. |
| allocation | `src/allocation/` | Alocações (onde a bolsa está lotada). Não têm vagas. |
| user | `src/user/` | Tabela única de usuários (`ADMIN`, `ADVISOR`, `ADVISOR_WITH_ADMIN_PRIVILEGES`, `STUDENT`); services separados para conta, gestão e registros. |
| auth | `src/auth/` | Login local, JWT de acesso e refresh token persistido, `RolesGuard` + `@Roles(...)`, throttling nas rotas de credencial. |
| pdf-reports | `src/pdf-reports/` | Relatórios em PDF (jsPDF + jspdf-autotable): geral (lê os dados pelo `ScholarshipService`) e quadrienal (monta o PDF com as contagens que o front envia). |
| cron-tasks | `src/cron-tasks/` | Tarefas agendadas sobre bolsas (ver [Cron](#cron)). |

De apoio:

| Módulo | Pasta | O que faz |
| --- | --- | --- |
| email | `src/email/` | Envio por SMTP (`@nestjs-modules/mailer`) com templates Handlebars em `src/email/templates/`. |
| embed-notification | `src/embed-notification/` | Notificações dentro do app (sino), por dono e tipo de usuário. |
| password-recovery | `src/password-recovery/` | Código de recuperação de senha por e-mail. |

## Camadas

```
request → guards → ValidationPipe (DTO) → controller → service → repositório abstrato → repositório TypeORM → entity
                                               ↑                                                                   │
                                          mapper (entity → resposta)  ←──────────────────────────────────────────┘
```

- **Controller** (`<feature>.controller.ts`): rota, guards e `@Roles`; chama o
  service e devolve o que o mapper monta.
- **DTO** (`dtos/*.dto.ts`): forma do corpo e da query com class-validator e
  class-transformer. A primeira constraint do primeiro campo vira a mensagem do
  422 (ver [testing.md](testing.md#mensagens-de-validação)).
- **Service** (`<feature>.service.ts`): regra de negócio; lança as exceções HTTP
  do Nest com mensagens de `src/common/utils/constants.ts`.
- **Repositório**: a classe abstrata em `repositories/<feature>.repository.ts`
  é o que o service injeta; a implementação é
  `repositories/typeorm-<feature>.repository.ts`. O binding entre as duas, e a
  lista de entidades, ficam em `src/common/database/database.module.ts`, que é
  `@Global`. Mesmo assim, um service só injeta o repositório do próprio
  domínio; dado de outro domínio vem pelo service dele.
- **Entity** (`entities/<feature>.entity.ts`): mapeamento TypeORM. Datas de
  bolsa e matrícula são colunas `date` tratadas como dia de calendário
  (`src/common/utils/calendar-day.util.ts`), sem hora.
- **Mapper** (`<feature>.mapper.ts`, na raiz da feature): funções estáticas que
  convertem entidade e linhas agregadas na resposta da API.

`pdf-reports` não tem entidade nem repositório.

O lint quebra quando um import fura essas camadas ou quando um módulo usa o
repositório ou o controller de outro domínio em vez do service: veja
[CONVENTIONS.md §4.1](CONVENTIONS.md#41-o-lint-confere).

## Banco e migrations

- Schema só por migration: `DB_SYNCHRONIZE=false`.
- Migrations em `src/common/database/migrations/`, nome gerado pelo TypeORM
  (`<timestamp>-<descricao>.ts`).
- `src/config/ormconfig.ts` lê entidades e migrations de `dist/`: rode
  `npm run build` antes de `db:migrate`, `db:check-drift` e
  `migration:generate`.
- O CI aplica todas as migrations num Postgres limpo e roda
  `db:check-drift`, que falha se entidade e migration discordarem.
- Seed só existe para o e2e (`src/common/database/seeds/`).

## Cron

`@nestjs/schedule`, no fuso `CRON_TIME_ZONE` (= `APP_TIME_ZONE`), em
`src/cron-tasks/`:

| Service | Quando | O que faz |
| --- | --- | --- |
| `scholarship-finalizer.service.ts` | Todo dia às 7h | Cria notificação no app (embed-notification) para o estudante e o orientador de cada bolsa cujo fim efetivo (término ou prorrogação, o que for mais tarde) é hoje. Uma falha numa bolsa é registrada e o cron segue para a próxima. |
| `scholarship-monthly-report.service.ts` | Dia 1 de cada mês às 7h | Manda e-mail (template `notify-admin-scholarships-ending`) aos administradores com as bolsas cujo fim efetivo cai no mês. |

## PDF

`src/pdf-reports/pdf-reports.service.ts` monta os documentos com jsPDF e
jspdf-autotable; `pdf-reports.helper.ts` agrupa e formata os dados. Rotas em
`v1/report`: `GET /generate-pdf` (relatório geral) e `POST /quadrennial/pdf`
(relatório quadrienal: o front manda no corpo o período e as contagens por agência, e a API só monta o PDF).

## Infraestrutura comum

| Pasta | Conteúdo |
| --- | --- |
| `src/config/` | Validação do env (`env.validation.ts`), ormconfig, fuso, throttling. |
| `src/common/database/` | `DatabaseModule`, migrations e seed do e2e. |
| `src/common/filters/` | `AllExceptionsFilter`: todo erro sai como `{ statusCode, message }`; traduz erros do Postgres. |
| `src/common/exceptions/` | `CustomValidationException` (422 do `ValidationPipe`). |
| `src/common/constraints/` | Validadores próprios (dia de calendário, senha). |
| `src/common/utils/` | Utilitários compartilhados e `constants.ts` com as mensagens. |
| `src/common/pagination/` | DTOs de página. |
| `src/common/testing/` | Setup do Vitest, factories, mocks de repositório e de query builder. |
