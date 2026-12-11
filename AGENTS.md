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
| Dívida técnica conhecida | Issues do time SGB no Linear (label `Backend`) |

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
| `npm run test:future` | A mesma suíte com o relógio adiantado 5 anos |
| `npx vitest run <caminho>` | Só os specs de um arquivo ou pasta |
| `npm run build` | Compila para `dist/` e copia os templates de e-mail |
| `npm run db:migrate` | Aplica as migrations de `dist/` no `DATABASE_URL` |
| `npm run db:check-drift` | Falha se entidades e migrations discordarem |
| `npm run migration:generate -- src/common/database/migrations/<Nome>` | Gera migration a partir das entidades (rode `npm run build` antes: o ormconfig lê `dist/`) |

Ambiente completo para testar no navegador (API em :3334, Mailpit em :8025,
usuário `admin.e2e@sgb.test` / `E2e@Sgb1`): `npm run e2e:up`, `e2e:status` e
`e2e:down`, sem `.env`, também numa worktree. O e2e é Playwright e mora no
`sgb-frontend`; portas e detalhes em [docs/testing.md](docs/testing.md#e2e).

## Sensores

- **Pre-commit** (husky + lint-staged, instalado pelo `npm ci`): nos `.ts`
  alterados roda `eslint --fix` (lint, Prettier e regras de arquitetura). Os
  testes ficam para o CI. Numa worktree, rode `npm ci` nela para ter o hook.
- **Lint de arquitetura** (`eslint/`): erro `[arquitetura]` ou `[validação]`
  diz o que corrigir e onde ler. Corrija o código; não acrescente exceção
  nem `eslint-disable` ([CONVENTIONS.md §4](docs/CONVENTIONS.md#4-dependências-entre-camadas)).
- **`test:future`**: falhou só aqui? O teste depende de uma data fixa; troque
  por `dayFromToday(n)` ([testing.md](docs/testing.md#datas-relativas-nunca-fixas)).

## Quando a tarefa está pronta

A PR só passa se estes passos, os mesmos de `.github/workflows/checks.yml`,
passarem. Rode-os localmente, nesta ordem, antes de dar a tarefa por concluída:

1. `npm run lint:ci`
2. `npm test` e `npm run test:future`
3. `npm run build`
4. `npm run db:migrate` num banco limpo
5. `npm run db:check-drift` no mesmo banco

Os passos 4 e 5 só importam se a mudança tocou entidade ou migration; precisam
de um Postgres local (`docker compose up -d db`).

Além dos checks:

- Teste para cada regra de negócio tocada ([docs/testing.md](docs/testing.md)).
- Mudou uma regra de bolsa? Atualize [docs/business-rules.md](docs/business-rules.md)
  na mesma PR.

## O que não tocar

- **Migrations já na `main`** (`src/common/database/migrations/`): nunca edite
  nem renomeie. Para mudar o schema, altere a entidade e crie uma migration
  nova.
- **`.env`, `.env.e2e`** e qualquer segredo: não leia, não edite, não versione.
  Os modelos são `.env.example` e `.env.e2e.example` (só placeholders).
- **Variável de ambiente nova**: no `env.validation.ts`, `.env.example` e
  `.env.e2e.example` juntos (o `src/config/env-files.spec.ts` confere).
- **Gerados**: `dist/`, `coverage/`, `node_modules/`. **`package-lock.json`**
  só muda numa PR de dependência; instale com `npm ci`, não `npm install`.
- **`.github/workflows/`**: só numa PR que trate do CI.
- **Seed do e2e** (`src/common/database/seeds/e2e-seed.util.ts`): os usuários
  estão espelhados no front; mude os dois juntos.

## Onde achar as coisas

- Regra de bolsa: `src/scholarship/scholarship.service.ts` e `src/scholarship/utils/`.
- Agências institucionais × `OUTRAS`: `src/common/utils/agency-kind.util.ts`.
- Mensagens de erro e de validação, sempre em português: `src/common/utils/constants.ts`.
- Variáveis de ambiente validadas: `src/config/env.validation.ts`.
- Factories e mocks de teste: `src/common/testing/`.
