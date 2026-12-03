import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm'

export class AddCustomAgencyNameToScholarship1794700000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'scholarship',
      new TableColumn({
        name: 'custom_agency_name',
        type: 'varchar',
        length: '30',
        isNullable: true
      })
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('scholarship', 'custom_agency_name')
  }
}
