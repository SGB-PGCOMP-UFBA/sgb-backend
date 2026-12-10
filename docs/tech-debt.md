# Dívida técnica conhecida

Só o que foi visto no código. Ao resolver um item, apague-o daqui na mesma PR;
ao achar um novo que fica para depois, registre-o aqui.

## Segurança

- **Rotas de relatório sem autenticação.** `src/pdf-reports/pdf-reports.controller.ts`
  (`GET v1/report/generate-pdf` e `POST v1/report/quadrennial/pdf`) não tem
  `JwtAuthGuard` nem `@Roles`: qualquer um que alcance a API baixa os
  relatórios com dados de bolsistas. As outras features usam
  `@UseGuards(JwtAuthGuard, RolesGuard)`.

## Arquitetura

- **Service de domínio importando outro service**, contra a regra 2 de
  [CONVENTIONS.md §4](CONVENTIONS.md#4-dependências-entre-camadas):
  - `ScholarshipService` → `AgencyService`, `AllocationService`, `EnrollmentService`
    (por isso `ScholarshipModule` importa os três módulos);
  - `PdfReportsService` → `ScholarshipService`;
  - `AuthService` → `UserService` (registrado de novo nos providers do `AuthModule`).

  O caminho é injetar os repositórios desses domínios, que o `DatabaseModule`
  (`@Global`) já expõe.
- **CONVENTIONS.md desatualizado na regra 4**: diz que "a regra 4 chega no passo
  3 do refactor" e marca `repositories/` como "a partir do passo 3", mas todos
  os services já injetam a classe abstrata e só os `typeorm-*.repository.ts`
  usam `@InjectRepository`.
- **`EnvironmentGuard` sem uso.** `src/auth/guards/environment.guard.ts` (e o
  spec) não é usado em nenhuma rota.

## Código morto e dependências

- **Rota xlsx comentada** em `pdf-reports.controller.ts` (`/quadrennial/xlsx`).
- **`pdfkit` nas dependências sem nenhum import**: os PDFs usam jsPDF.
- **Jest só para o scaffold**: `test/app.e2e-spec.ts` testa um `GET /` que não
  existe, não roda no CI e mantém `jest`, `ts-jest`, `@types/jest`,
  `test/jest-e2e.json` e o script `test:e2e` no `package.json` (o `supertest`
  continua em uso nos specs de `src/auth/`). O e2e de verdade está no front
  ([testing.md](testing.md#e2e)).

## Configuração

- **CORS configurado duas vezes** em `src/main.ts`: `cors: true` no
  `NestFactory.create` e depois `app.enableCors({ origin: env.CORS_ALLOWED_ORIGIN, ... })`.
  Vale o segundo, mas o primeiro engana quem lê.
- **`format:check` fora do CI**: o Prettier só é checado indiretamente pelo
  `eslint-plugin-prettier` no `lint:ci`, e só para `src/` e `test/`.
- **ESLint com `env.jest: true`** e a regra `@typescript-eslint/no-explicit-any`
  repetida em `.eslintrc.js`; os testes usam Vitest.

## Documentação

- **README desatualizado**: pede Node >= 18.20.4 e PostgreSQL >= 16.1, mas o
  `package.json` exige Node >= 22.12, o `docker-compose.yml` usa Postgres 17 e o
  CI, Postgres 16; cita uma pasta `.vscode` que não existe no repositório.
