# AGENTS.md — SGB API (sgb-backend)

API do SGB, o Sistema de Gestão de Bolsas do PGCOMP/UFBA: estudantes,
orientadores, matrículas, bolsas, agências de fomento e alocações. NestJS 9 +
TypeORM + PostgreSQL, Node 22. O front é o repositório `sgb-frontend`.

Este arquivo é só um índice. Cada assunto mora num arquivo próprio:

| Assunto | Onde |
| --- | --- |
| Módulos, camadas, migrations, cron e PDF | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Nomes de arquivo, pastas, imports, camadas e erros HTTP | [docs/CONVENTIONS.md](docs/CONVENTIONS.md) |
| Termos do domínio (português ↔ código) | [docs/GLOSSARY.md](docs/GLOSSARY.md) |
| Regras de bolsa (agência, sigla, vagas, duração, status) | [docs/business-rules.md](docs/business-rules.md) |
| Como escrever testes e o ambiente e2e | [docs/testing.md](docs/testing.md) |
| Dívida técnica conhecida | [docs/tech-debt.md](docs/tech-debt.md) |

## Preparar o ambiente

```bash
npm ci                    # instala exatamente o package-lock.json
cp .env.example .env      # placeholders que já apontam para o banco local
docker compose up -d db   # Postgres em localhost:5432 (banco sgb_db)
npm run build             # migrations e ormconfig rodam a partir de dist/
npm run db:migrate
npm run start:dev         # API em http://localhost:3333
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run lint:ci` | ESLint sem `--fix` e sem warnings (é o do CI) |
| `npm run lint` | ESLint **com `--fix`**: altera arquivos |
| `npm test` | Vitest: todos os `src/**/*.spec.ts` |
| `npx vitest run <caminho>` | Só os specs de um arquivo ou pasta |
| `npm run build` | Compila para `dist/` e copia os templates de e-mail |
| `npm run db:migrate` | Aplica as migrations de `dist/` no `DATABASE_URL` |
| `npm run db:check-drift` | Falha se entidades e migrations discordarem |
| `npm run migration:generate -- src/common/database/migrations/<Nome>` | Gera migration a partir das entidades (rode `npm run build` antes: o ormconfig lê `dist/`) |

O e2e é Playwright e mora no `sgb-frontend`. Este repositório só fornece a API
e o banco do e2e: veja [docs/testing.md](docs/testing.md#e2e).

## Subir o ambiente completo para testar no navegador

Funciona num clone limpo e numa git worktree; não precisa de `.env` nem de
`.env.e2e`.

| Comando | O que faz |
| --- | --- |
| `npm run e2e:up` | Sobe Postgres do e2e e Mailpit (docker), builda, aplica migrations e seed e sobe a API em background. Rodar de novo reinicia a API e refaz o seed. |
| `npm run e2e:status` | Mostra se a API e os containers estão de pé |
| `npm run e2e:down` | Para a API e derruba os containers (o banco é descartável) |

- API em http://localhost:3334, Mailpit em http://localhost:8025, log da API
  em `.e2e/sgb-e2e/api.log`.
- O front completo (porta 4173) sobe pelo `npm run dev:e2e` do `sgb-frontend`,
  que chama o `e2e:up` daqui.
- Usuário seed: `admin.e2e@sgb.test`, perfil `ADMIN`, senha `E2e@Sgb1`; os
  demais estão em `E2E_USERS` (`src/common/database/seeds/e2e-seed.util.ts`).
- Porta ocupada? O `e2e:up` para com erro e diz qual. Troque com
  `SGB_E2E_API_PORT`, `SGB_E2E_DB_PORT`, `SGB_E2E_SMTP_PORT`,
  `SGB_E2E_MAILPIT_PORT`, `SGB_E2E_WEB_PORT` (origem do CORS) e
  `SGB_E2E_PROJECT` (projeto do docker) — detalhes em
  [docs/testing.md](docs/testing.md#subir-e-derrubar).

## Quando a tarefa está pronta

A PR só passa se estes passos, os mesmos de `.github/workflows/checks.yml`,
passarem. Rode-os localmente, nesta ordem, antes de dar a tarefa por concluída:

1. `npm run lint:ci`
2. `npm test`
3. `npm run build`
4. `npm run db:migrate` num banco limpo
5. `npm run db:check-drift` no mesmo banco

Os passos 4 e 5 só importam se a mudança tocou entidade ou migration; precisam
de um Postgres local (`docker compose up -d db`).

Além dos checks:

- Teste novo ou alterado para cada regra de negócio tocada, seguindo
  [docs/testing.md](docs/testing.md).
- Mudou uma regra de bolsa? Atualize [docs/business-rules.md](docs/business-rules.md)
  na mesma PR.
- Mensagens para o usuário em português, em `src/common/utils/constants.ts`.

## O que não tocar

- **Migrations já na `main`** (`src/common/database/migrations/`): nunca edite
  nem renomeie. Para mudar o schema, altere a entidade e crie uma migration
  nova.
- **`.env`, `.env.e2e`** e qualquer segredo: não leia, não edite, não versione.
  Os modelos são `.env.example` e `.env.e2e.example` (só placeholders). O
  ambiente e2e lê direto o `.env.e2e.example`; o `.env.e2e` é só um override
  local opcional.
- **Variável de ambiente nova**: entra no `env.validation.ts`, no
  `.env.example` e no `.env.e2e.example` na mesma PR; o
  `src/config/env-files.spec.ts` falha se um deles ficar para trás.
- **Gerados**: `dist/`, `coverage/`, `node_modules/`.
- **`package-lock.json`**: só muda numa PR de dependência. Instale com
  `npm ci`, não com `npm install`.
- **`.github/workflows/`**: só numa PR que trate do CI.
- **Seed do e2e** (`src/common/database/seeds/e2e-seed.util.ts`): os usuários
  estão espelhados no front; mude os dois juntos.

## Onde achar as coisas

- Regra de bolsa: `src/scholarship/scholarship.service.ts` e
  `src/scholarship/utils/`; explicação em
  [docs/business-rules.md](docs/business-rules.md).
- Agências institucionais × `OUTRAS`: `src/common/utils/agency-kind.util.ts`.
- Mensagens de erro e de validação: `src/common/utils/constants.ts`.
- Variáveis de ambiente validadas: `src/config/env.validation.ts`.
- Factories e mocks de teste: `src/common/testing/`.
