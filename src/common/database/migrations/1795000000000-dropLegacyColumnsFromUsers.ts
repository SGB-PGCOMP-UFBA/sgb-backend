import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * `legacy_table` e `legacy_id` guardavam de qual tabela antiga (admin,
 * advisor ou student) e com qual id cada usuário veio na unificação. A
 * aplicação nunca leu esses campos; eles só serviam para o `down` da
 * UnifyUsersTable devolver os ids originais.
 *
 * O `down` daqui recria as colunas e a unique vazias: os valores não voltam.
 * Desfazer a unificação depois disso ainda funciona, mas cada usuário ganha
 * um id novo nas tabelas antigas.
 */
export class DropLegacyColumnsFromUsers1795000000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "UQ_USERS_LEGACY"`
    )
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "legacy_table", DROP COLUMN "legacy_id"`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN "legacy_table" varchar, ADD COLUMN "legacy_id" integer`
    )
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "UQ_USERS_LEGACY" UNIQUE ("legacy_table", "legacy_id")`
    )
  }
}
