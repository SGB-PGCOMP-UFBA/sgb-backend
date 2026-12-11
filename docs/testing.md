# Testes — SGB API

## Unitários (Vitest)

- `npm test` roda todos os `src/**/*.spec.ts` (`vitest.config.mts`). Um
  arquivo só: `npx vitest run src/scholarship/scholarship.service.spec.ts`.
- O spec fica **ao lado** do arquivo testado (`x.service.ts` →
  `x.service.spec.ts`), nunca numa pasta `__tests__`.
- `globals: false`: importe `describe`, `it`, `expect` e `vi` de `vitest`.
- `src/common/testing/setup.ts` roda antes de tudo: fixa `TZ=America/Sao_Paulo`,
  preenche um env de teste fictício (o `env.validation` exige o contrato
  completo) e silencia o `Logger` do Nest. Nenhum teste unitário abre conexão
  com banco ou SMTP.

### Ferramentas prontas (`src/common/testing/`)

| Arquivo | Para quê |
| --- | --- |
| `factories.ts` | `makeStudent`, `makeAdvisor`, `makeAdmin`, `makeAgency`, `makeAllocation`, `makeEnrollment`, `makeScholarship`… com `overrides` e `.list(n)`; períodos prontos relativos a hoje (`notStartedScholarship`, `activeScholarship`, `extendedScholarship`, `finishedScholarship`) e `dayFromToday(n)` / `daysFromToday(n)`. |
| `repository.mock.ts` | `createRepositoryMock` e `createQueryBuilderMock` (query builder encadeável). |
| `wiring.ts` | `compileFeatureModule`: monta o módulo da feature no container do Nest para pegar injeção quebrada, que os specs com `new Service(...)` não pegam. |

Use as factories em vez de montar entidades à mão.

## Nomes de teste em português

`describe` com o nome da classe ou função; `it` em português, de preferência no
formato **"quando <situação>, <resultado esperado>"**:

```ts
describe('ScholarshipService', () => {
  describe('create', () => {
    it('quando a matrícula já tem bolsa institucional vigente, recusa cadastrar a segunda', ...)
  })
})
```

O nome diz a regra de negócio, não a implementação ("recusa", "não salva",
"responde 404", "notifica cada administrador ativo").

## Datas relativas, nunca fixas

O status da bolsa e a ocupação de vaga dependem do dia de hoje
([business-rules.md §5](business-rules.md#5-status-e-ocupação-de-vaga)). Um
teste com datas fixas passa hoje e quebra quando o calendário chega nelas.

- Para "uma bolsa em andamento", "uma bolsa encerrada" etc., use os períodos
  de `factories.ts` ou `dayFromToday(n)`:

  ```ts
  const currentPeriod = () => ({
    scholarship_starts_at: dayFromToday(-30),
    scholarship_ends_at: dayFromToday(150)
  })
  ```

- Quando o teste precisa de um dia exato (virada de mês, ano bissexto, texto
  com a data), congele o relógio e devolva-o no fim:

  ```ts
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 3, 12))
  // ...
  vi.useRealTimers()
  ```

- Funções puras que recebem o dia de referência (`deriveScholarshipStatus`,
  `occupiesSlot`, `expectedEndDay`) podem usar datas fixas: o dia vai como
  argumento.

### `npm run test:future`

Roda a suíte inteira com o relógio adiantado 5 anos
(`vitest.future.config.mts` + `src/common/testing/future-clock.setup.ts`). Só
o `Date` é falso, e ele já está adiantado quando o spec é importado, então
datas montadas no topo do arquivo também andam. O CI roda.

- Passou no `npm test` e falhou só aqui? O teste prende uma data fixa ao dia de
  hoje. Troque a data por `dayFromToday(n)` ou congele o relógio.
- Quer olhar mais longe? `SGB_TEST_YEARS_AHEAD=10 npm run test:future`.
- Teste que congela o relógio (`vi.setSystemTime`) não é afetado: ele vence o
  adiantamento até chamar `vi.useRealTimers()`.

## Mensagens de validação

O `ValidationPipe` devolve **só a primeira mensagem do primeiro campo com
erro** (`src/common/exceptions/custom-validation.exception.ts`), e a primeira
mensagem depende da ordem dos decorators:

- O class-validator aplica os decorators de baixo para cima: **o decorator mais
  perto da propriedade (o último da lista) gera a primeira mensagem.**
- Decorator sem `message` responde em inglês (`custom_agency_name must be a
  string`). Toda constraint que pode ser a primeira precisa de `message` em
  português, vinda de `src/common/utils/constants.ts`.

Exemplo, em `create-scholarship.dto.ts`: `@IsNotEmpty` fica por último para
que a falta da sigla responda "Informe a sigla da agência…", e não a mensagem
do `@MaxLength`.

O lint cobre a parte mecânica: num `*.dto.ts`, decorator de validação sem
`message` quebra com `[validação] …` (`eslint/validation-messages.js`;
`IsOptional`, `ValidateIf`, `ValidateNested` e `IsCalendarDay` ficam de fora).
Os DTOs que já existiam sem as mensagens estão listados em
`DTOS_WITHOUT_MESSAGES` ([SGB-76](https://linear.app/sgb-pgcomp/issue/SGB-76)); ao escrever as mensagens de
um, tire-o da lista. A ordem dos decorators continua sendo
escolha de quem escreve o DTO.

Teste a mensagem, não só a existência do erro (ver
`create-scholarship.dto.spec.ts`):

```ts
const [error] = await validate(plainToInstance(CreateScholarshipDto, body))
expect(Object.values(error.constraints ?? {})[0]).toBe('Informe a sigla da agência...')
```

## Pre-commit

O `npm ci` instala o hook (husky, `prepare`). A cada commit, o lint-staged
(`.lintstagedrc.json`) roda `eslint --fix --max-warnings=0` nos `.ts` em
stage: lint, formatação do Prettier (pelo `eslint-plugin-prettier`) e regras
de arquitetura. Os testes não rodam no hook, para o commit não travar; o
`npm test` e o `test:future` rodam no CI.

- **Worktree**: o `core.hooksPath` (`.husky/_`) fica no `.git/config`
  compartilhado e é relativo, então cada worktree usa a própria `.husky/_`,
  que só existe depois do `npm ci` nela. Sem isso o commit passa sem hook.
- O lint-staged guarda um backup temporário no `git stash`, que é
  compartilhado entre as worktrees, e o apaga no fim. Não rode `git stash pop`
  sem conferir qual entrada vai sair.
- `git commit --no-verify` pula o hook, mas o CI roda as mesmas checagens.

## E2E

O e2e é Playwright e mora no `sgb-frontend` (ver o `docs/testing.md` de lá);
roda no GitHub Actions do front, que sobe banco, Mailpit, esta API e o front no
próprio job. Este repositório fornece a API e o banco do e2e.

### Subir e derrubar

```bash
npm run e2e:up       # Postgres :5434 (sgb_e2e), Mailpit :1025/:8025, build, migrations, seed e API em :3334
npm run e2e:status   # API e containers de pé?
npm run e2e:down     # para a API e derruba os containers
```

`scripts/e2e-env.sh` faz o trabalho:

- Instala as dependências se faltar `node_modules`, sobe `db-e2e` e `mailpit`
  no projeto docker `sgb-e2e` (`docker compose --wait`), roda `npm run build`
  só se o `dist/` faltar ou estiver mais velho que o código, aplica as
  migrations, roda o seed e sobe a API em background (pid e log em
  `.e2e/<projeto>/`, ignorado pelo git). No fim imprime as URLs da API e do
  Mailpit.
- Rodar `e2e:up` de novo reinicia a API do mesmo projeto e refaz o seed: o
  banco volta ao estado inicial. A API de outro projeto não é tocada.
- Antes de mexer em qualquer coisa, falha com código ≠ 0 e uma mensagem curta
  se a porta da API, do banco ou do Mailpit estiver ocupada por outro processo.
- O front completo sobe pelo `npm run dev:e2e` do `sgb-frontend`, que acha este
  repositório por `SGB_BACKEND_DIR` (padrão: pasta irmã) e chama o `e2e:up`.

Variáveis do ambiente:

- Vêm do `.env.e2e.example`, versionado e só com valores de teste. Se existir
  um `.env.e2e`, ele sobrescreve o que repetir (`--env-file-if-exists`); não é
  preciso criá-lo. `e2e:prepare` e `e2e:start` leem os mesmos arquivos.
- `src/config/env-files.spec.ts` (no `npm test`, portanto no CI) falha quando
  `.env.example`, `.env.e2e.example` e `EnvironmentVariables` não têm as mesmas
  variáveis, e quando o `.env.e2e.example` deixa de passar na validação ou nas
  travas do e2e.

Portas e projeto trocam por variável, para rodar duas cópias ao mesmo tempo
(por exemplo, duas worktrees) ou desviar de outro serviço na mesma porta. Elas
vencem o que estiver nos arquivos de env:

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `SGB_E2E_API_PORT` | 3334 | API |
| `SGB_E2E_DB_PORT` | 5434 | Postgres do e2e |
| `SGB_E2E_SMTP_PORT` | 1025 | SMTP do Mailpit |
| `SGB_E2E_MAILPIT_PORT` | 8025 | Painel do Mailpit |
| `SGB_E2E_WEB_PORT` | 4173 | Origem do front no CORS (`http://localhost:<porta>`) |
| `SGB_E2E_PROJECT` | sgb-e2e | Projeto do docker compose |

Use as mesmas variáveis no `e2e:status` e no `e2e:down` de uma cópia com
portas trocadas. Duas cópias podem sair do mesmo diretório (por exemplo, duas
worktrees do front apontando para o mesmo back), com `SGB_E2E_PROJECT` e
portas diferentes. O limite: se o código do back mudar com uma cópia no ar, o
`e2e:up` da outra rebuilda o `dist/` que a primeira usa; rode `e2e:up` de novo
nela.

Passo a passo manual, se precisar de um passo isolado:

```bash
docker compose -p sgb-e2e --profile e2e up -d --wait db-e2e mailpit
npm run build
npm run e2e:prepare                  # migrations + seed no sgb_e2e
npm run e2e:start                    # API do e2e em http://localhost:3334
```

Travas de segurança (`src/common/database/seeds/e2e-environment.util.ts`):
com `NODE_ENV=test`, a API só sobe com banco e SMTP locais, e o seed (que apaga
as tabelas do domínio) só roda num banco local cujo nome termina em `_e2e`.

### Seed e usuários

`src/common/database/seeds/e2e-seed.util.ts` cria os dados com datas relativas
ao dia em que roda (`addMonths(today, …)`):

- um usuário de cada perfil e alguns casos especiais (`E2E_USERS`), todos com a
  senha `E2e@Sgb1` (`E2E_PASSWORD`; 8 caracteres porque o campo de senha do
  front corta em 8);
- agências com vagas (`E2E_AGENCIES`), alocações (`E2E_ALLOCATIONS`), bolsas
  (`E2E_SCHOLARSHIPS`: em andamento, prorrogada, encerrada e de doutorado) e
  notificações do admin.

Os usuários estão espelhados em `e2e/fixtures/users.ts` do front: mudou aqui,
mude lá na mesma leva.

`test/app.e2e-spec.ts` (Jest, `npm run test:e2e`) é resto do scaffold do Nest,
não roda no CI e não é o e2e do projeto (ver [SGB-77](https://linear.app/sgb-pgcomp/issue/SGB-77)).
