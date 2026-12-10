# Glossário — SGB API

Termos do domínio, como aparecem nas telas (português) e no código (inglês). As
regras que usam esses termos estão em [business-rules.md](business-rules.md).

## Pessoas e acesso

| Termo | No código | Definição |
| --- | --- | --- |
| Usuário | `User` (tabela `users`) | Uma tabela única para todos os perfis; o perfil fica em `role`. |
| Estudante | `role: 'STUDENT'` | Bolsista ou candidato a bolsa; tem matrículas. |
| Orientador(a) | `role: 'ADVISOR'` | Orienta as matrículas (`advisor_id`). |
| Administrador(a) | `role: 'ADMIN'` | Gerencia cadastros, bolsas e relatórios (comissão de bolsas). |
| Orientador(a) administrador(a) | `ADVISOR_WITH_ADMIN_PRIVILEGES` | Não é um valor de `role`: é um `ADVISOR` com `has_admin_privileges = true`, que entra como orientador ou como administrador (`src/user/user-type.constant.ts`). |
| Perfil | `UserRole` (`src/user/user-role.constant.ts`) | Os quatro valores acima, usados no `@Roles(...)`. |
| Situação do usuário | `status: 'ACTIVE' \| 'INACTIVE'` | Situação de administradores e orientadores; só administradores ativos recebem o aviso de bolsa acima da duração esperada. Nos estudantes fica nulo. |
| Código de recuperação | `VerificationCode` | Código enviado por e-mail para trocar a senha (`password-recovery`). |
| Refresh token | `RefreshToken` | Token persistido que renova o JWT de acesso (`auth`). |

## Matrícula e curso

| Termo | No código | Definição |
| --- | --- | --- |
| Matrícula | `Enrollment` | Vínculo de um estudante com um curso, um orientador e um número de matrícula. As bolsas pertencem à matrícula. |
| Número de matrícula | `enrollment_number` | Até 15 caracteres; identifica a matrícula junto com o e-mail do estudante no cadastro de bolsa. |
| Curso | `enrollment_program`: `MESTRADO` \| `DOUTORADO` | Define a duração esperada da bolsa (2 ou 4 anos) e de qual cota da agência a bolsa sai. No corpo do relatório quadrienal, doutorado aparece como `phd` e mestrado como `masters`. |
| Data de matrícula | `enrollment_date` | Dia de início da matrícula. |
| Previsão de defesa | `defense_prediction_date` | Dia previsto para a defesa; opcional. |

## Bolsa

| Termo | No código | Definição |
| --- | --- | --- |
| Bolsa | `Scholarship` | Um período de bolsa de uma matrícula, com agência, alocação e valor. |
| Início / término | `scholarship_starts_at` / `scholarship_ends_at` | Dias de calendário (`YYYY-MM-DD`, sem hora; `CalendarDay`). |
| Prorrogação | `extension_ends_at` | Novo último dia, depois do término; opcional. |
| Fim efetivo | `effectiveEndDay`, `effectiveEndSql` | O mais tarde entre término e prorrogação. |
| Valor da bolsa | `salary` | Valor da bolsa; opcional. |
| Status da bolsa | `ScholarshipStatus` (`scholarship-status.util.ts`) | Derivado das datas e do dia de hoje, nunca gravado. Rótulos em `src/common/enums/status.enum.ts`. |
| Não iniciada | `INACTIVE` | Hoje é antes do início. |
| Em andamento | `ON_GOING` | Do início até o término. |
| Em andamento (prorrogado) | `EXTENDED` | Depois do término, até a prorrogação. |
| Finalizada | `FINISHED` | Depois do fim efetivo. |
| Ocupa vaga | `occupiesSlot` | Toda bolsa que não está `FINISHED`, inclusive a não iniciada. |
| Duração esperada | `EXPECTED_DURATION_IN_YEARS`, `expectedEndDay` | 2 anos no mestrado, 4 no doutorado; passar dela gera aviso aos administradores, não bloqueio. |

## Agência, vagas e alocação

| Termo | No código | Definição |
| --- | --- | --- |
| Agência (de fomento) | `Agency` | Quem paga a bolsa. |
| Agência institucional | `INSTITUTIONAL_AGENCY_NAMES`: `CAPES`, `CNPQ`, `FAPESB` | Agências com cota do programa; a matrícula pode ter no máximo uma bolsa institucional ocupando vaga. |
| OUTRAS | `OTHER_AGENCY_NAME = 'OUTRAS'` | Agência genérica para bolsas de projeto ou de outras fontes; sem limite por matrícula e sem checagem de vaga. |
| Sigla da agência | `custom_agency_name` | Nome real da agência numa bolsa de OUTRAS (ex.: FUNDECT), até 30 caracteres; nulo nas institucionais. Aparece como `OUTRAS – <sigla>` nas listas e só a sigla nos relatórios. |
| Vagas concedidas (cota) | `masters_degree_awarded_scholarships`, `doctorate_degree_awarded_scholarships` | Quantas bolsas a agência concedeu, por curso. |
| Vagas alocadas | `countAllocatedSlots` | Bolsas da agência e do curso que ocupam vaga hoje. |
| Alocação | `Allocation` | Onde a bolsa está lotada (cadastro livre, ex.: `REMOTO` nos testes). Não tem vagas. |

## Avisos e relatórios

| Termo | No código | Definição |
| --- | --- | --- |
| Notificação (sino) | `EmbedNotification` | Aviso dentro do app para um usuário (`owner_id`, `owner_type`); `consumed` marca lida. |
| Relatório geral | `GET v1/report/generate-pdf` | PDF com as bolsas, montado a partir dos dados da API. |
| Relatório quadrienal | `POST v1/report/quadrennial/pdf`, `QuadrennialReportDto` | PDF de bolsas por agência e curso num período informado; as contagens vêm prontas do front. |
| Relatório mensal | `ScholarshipMonthlyReportService` | E-mail do dia 1 aos administradores com as bolsas que terminam no mês. |
| PGCOMP | — | Programa de Pós-Graduação em Ciência da Computação da UFBA, dono do SGB. |
| Lattes | `link_to_lattes` | Link do currículo Lattes (CNPq) do usuário. |
