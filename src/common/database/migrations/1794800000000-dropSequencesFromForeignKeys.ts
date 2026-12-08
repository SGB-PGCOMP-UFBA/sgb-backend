import { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * As migrations que criaram estas tabelas declararam as chaves estrangeiras
 * como `serial`, então cada uma ganhou uma sequence e um `DEFAULT nextval`.
 * Chave estrangeira não se gera sozinha: um insert sem o id gravaria o
 * próximo número da sequence, apontando para um registro qualquer. Remove o
 * default e a sequence; os valores das linhas não mudam.
 */
const FOREIGN_KEY_COLUMNS = [
  ['scholarship', 'agency_id'],
  ['scholarship', 'enrollment_id'],
  ['enrollment', 'student_id'],
  ['enrollment', 'advisor_id'],
  ['embed_notification', 'owner_id']
] as const

const sequenceOf = (table: string, column: string) => `${table}_${column}_seq`

export class DropSequencesFromForeignKeys1794800000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of FOREIGN_KEY_COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" DROP DEFAULT`
      )
      await queryRunner.query(
        `DROP SEQUENCE IF EXISTS "${sequenceOf(table, column)}"`
      )
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of FOREIGN_KEY_COLUMNS) {
      const sequence = sequenceOf(table, column)

      await queryRunner.query(
        `CREATE SEQUENCE IF NOT EXISTS "${sequence}" OWNED BY "${table}"."${column}"`
      )
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT nextval('"${sequence}"')`
      )
    }
  }
}
