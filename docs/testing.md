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

Teste a mensagem, não só a existência do erro (ver
`create-scholarship.dto.spec.ts`):

```ts
const [error] = await validate(plainToInstance(CreateScholarshipDto, body))
expect(Object.values(error.constraints ?? {})[0]).toBe('Informe a sigla da agência...')
```

## E2E

O e2e é Playwright e mora no `sgb-frontend` (ver o `docs/testing.md` de lá);
roda no GitHub Actions do front, que sobe banco, Mailpit, esta API e o front no
próprio job. Este repositório fornece a API e o banco do e2e:

```bash
docker compose --profile e2e up -d   # Postgres em :5434 (sgb_e2e) e Mailpit (http://localhost:8025)
cp .env.e2e.example .env.e2e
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
não roda no CI e não é o e2e do projeto (ver [tech-debt.md](tech-debt.md)).
