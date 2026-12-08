import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * A coluna sempre foi `varchar(20)`: só os DTOs limitavam o valor a MESTRADO
 * ou DOUTORADO. O CHECK leva a mesma regra para o banco, valendo também para
 * scripts e seeds que não passam pela API.
 */
export class AddCheckToEnrollmentProgram1794900000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "enrollment" ADD CONSTRAINT "CHK_ENROLLMENT_PROGRAM" CHECK ("enrollment_program" IN ('MESTRADO', 'DOUTORADO'))`
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "enrollment" DROP CONSTRAINT "CHK_ENROLLMENT_PROGRAM"`
    )
  }
}
