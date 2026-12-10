# Regras de negócio — bolsas

O que vale hoje na `main` do sgb-backend, tirado do código e dos testes. Cada
regra cita o arquivo que a aplica e o spec que a garante. Mudou uma regra?
Atualize este arquivo na mesma PR.

> A regra de "0 ou 1 bolsa institucional + n bolsas de OUTRAS com sigla" veio
> da SGB-65 e está na `main` dos dois repositórios: no back pela PR #52
> (`44e3dff`), no front pela PR #41 (`385eb9f`). Veja também o
> `docs/business-rules.md` do `sgb-frontend`.

Os termos (matrícula, agência institucional, sigla, alocação, fim efetivo,
status) estão definidos em [GLOSSARY.md](GLOSSARY.md). Bolsas pertencem à
matrícula, não ao estudante.

## 1. Agências institucionais e OUTRAS

- Agências institucionais: `CAPES`, `CNPQ`, `FAPESB`
  (`INSTITUTIONAL_AGENCY_NAMES`). No service, a distinção é feita pelo nome
  `OUTRAS`: toda agência que não se chama `OUTRAS` (sem diferença de
  maiúsculas) é tratada como institucional (`isInstitutionalAgency`).
  `src/common/utils/agency-kind.util.ts` · spec: `agency-kind.util.spec.ts`
- O cadastro só aceita `agency_name` em `CAPES`, `CNPQ`, `FAPESB` ou `OUTRAS`.
  `src/scholarship/dtos/create-scholarship.dto.ts` · spec: `create-scholarship.dto.spec.ts`

## 2. Sigla da agência em OUTRAS

- Bolsa de `OUTRAS` exige a sigla real da agência em `custom_agency_name`
  (ex.: FUNDECT, FAPEMA), com no máximo 30 caracteres, sem espaços nas pontas.
  Sem sigla: 422 no DTO ou 400 no service
  (`CUSTOM_AGENCY_NAME_REQUIRED`).
  `create-scholarship.dto.ts`, `ScholarshipService.resolveCustomAgencyName` · specs: `create-scholarship.dto.spec.ts`, `scholarship.service.spec.ts`
- Bolsa institucional grava `custom_agency_name = null`, mesmo que o pedido
  traga um nome. Quando uma bolsa muda para institucional, o nome é apagado.
- Na edição, se o PATCH não traz a sigla, vale a já gravada; mudar para OUTRAS
  sem sigla gravada nem informada é recusado.
- Exibição: listas e e-mails mostram `OUTRAS – <sigla>` (`formatAgencyLabel`);
  relatórios mostram só a sigla (`reportAgencyName`).

## 3. Quantas bolsas por matrícula

- **No máximo 1 bolsa institucional ocupando vaga por matrícula.** Uma segunda
  institucional (no cadastro ou ao mudar a agência na edição) é recusada com
  400 `ENROLLMENT_ALREADY_HAS_ACTIVE`. Na edição, a própria bolsa não conta.
  `ScholarshipService.assertEnrollmentHasNoActiveInstitutionalScholarship`,
  `TypeOrmScholarshipRepository.countInstitutionalOccupyingSlotByEnrollment` ·
  specs: `scholarship.service.spec.ts`, `typeorm-scholarship.repository.spec.ts`
- **Bolsas de OUTRAS não têm limite**: a matrícula pode ter várias, com ou sem
  uma institucional ao lado.
- A checagem só roda se a bolsa nova (ou editada) ocupa vaga (ver §5); uma bolsa
  cadastrada já encerrada passa.
- **Divergência com o front.** O front esconde as agências institucionais ao
  adicionar bolsa por outra checagem (`hasOngoingInstitutionalScholarship` em
  `src/helpers/student-records.helper.ts` do `sgb-frontend`), e ela difere da
  API em dois pontos:
  - o front olha **todas as matrículas do estudante**, e a API olha só **a
    matrícula** da bolsa;
  - o front conta só bolsas `ON_GOING` ou `EXTENDED`, e a API conta também a
    institucional que ainda não começou (`INACTIVE`), porque ela já ocupa vaga.

  Quem decide é a API: o front pode bloquear um caso que ela aceitaria (outra
  matrícula do mesmo estudante) ou deixar passar um que ela recusa (uma
  institucional futura na mesma matrícula), e aí o usuário vê o 400.
- Bolsa duplicada (mesma matrícula, agência, sigla, alocação, valor e datas) é
  recusada com 409 `ALREADY_REGISTERED`.

## 4. Vagas por agência

- Cada agência tem vagas concedidas **por curso**:
  `masters_degree_awarded_scholarships` e `doctorate_degree_awarded_scholarships`
  (`Agency`). Alocação não tem vagas desde a migration
  `1790459057548-dropAllocationAwardedScholarships`.
- Ao cadastrar ou editar uma bolsa **institucional** que ocupa vaga, conta as
  bolsas da mesma agência e do mesmo curso que ocupam vaga (excluindo a própria,
  na edição). Se `ocupadas >= concedidas`, recusa com 400:
  - agência sem vaga concedida para o curso → `QUOTA_NOT_CONFIGURED` + nome da agência;
  - agência lotada → `NO_SLOTS_AVAILABLE` + quantas vagas existem e quantas estão alocadas.

  `ScholarshipService.assertAgencyHasAvailableSlot`,
  `src/scholarship/utils/scholarship-allocation.util.ts`,
  `TypeOrmScholarshipRepository.countAllocatedSlots` · specs:
  `scholarship.service.spec.ts`, `scholarship-allocation.util.spec.ts`
- **Bolsas de OUTRAS não passam pela checagem de vagas.**

## 5. Status e ocupação de vaga

O status não é gravado: é derivado das datas e do dia de hoje (fuso
`APP_TIME_ZONE`), em `src/scholarship/utils/scholarship-status.util.ts`
(versão em código e em SQL) · spec: `scholarship-status.util.spec.ts`.

| Status | Quando |
| --- | --- |
| `INACTIVE` | Hoje é antes do início. |
| `ON_GOING` | Do início até o término, inclusive. |
| `EXTENDED` | Depois do término, até a prorrogação, inclusive. |
| `FINISHED` | Depois do fim efetivo. |

- Uma prorrogação anterior ao término é ignorada.
- **Ocupa vaga toda bolsa que não está `FINISHED`**, inclusive a que ainda não
  começou (`occupiesSlot`).

## 6. Datas e duração

Datas de bolsa são dias de calendário (`YYYY-MM-DD`, sem hora;
`src/common/utils/calendar-day.util.ts`).

- O término não pode ser anterior ao início (400 `END_DATE_SMALLER`).
- A prorrogação, quando existe, não pode ser anterior ao término e não pode
  passar de **2 anos (mestrado) ou 4 anos (doutorado) contados a partir do
  término** (400 `EXTENSION_DATE_SMALLER` / `EXTENSION_DATE_EXCEEDED`).
  `ScholarshipService.assertValidPeriod`, `validateScholarshipDuration` em
  `src/common/utils/date.util.ts` · specs: `scholarship.service.spec.ts`, `date.util.spec.ts`
- **Duração acima da esperada não bloqueia.** A duração esperada é de 2 anos
  (mestrado) ou 4 anos (doutorado): o término esperado é a véspera do mesmo dia
  N anos depois do início. Uma bolsa que passa disso é salva, e cada
  administrador ativo recebe uma notificação no app. Na edição, só notifica de
  novo se o período mudou. Falha na notificação não desfaz o cadastro.
  `src/scholarship/utils/scholarship-duration.util.ts`,
  `ScholarshipService.notifyAdminsIfDurationExceeded` · specs:
  `scholarship-duration.util.spec.ts`, `scholarship.service.spec.ts`

## 7. Avisos automáticos

- No dia do fim efetivo, estudante e orientador recebem notificação no app.
- No dia 1 de cada mês, os administradores recebem por e-mail a lista das bolsas
  cujo fim efetivo cai no mês.

Detalhes em [ARCHITECTURE.md](ARCHITECTURE.md#cron).
