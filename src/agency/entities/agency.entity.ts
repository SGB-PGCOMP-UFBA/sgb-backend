import { Scholarship } from '@/scholarship/entities/scholarship.entity'
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'

@Entity('agency')
export class Agency {
  @PrimaryGeneratedColumn()
  id: number

  @Column({ type: 'varchar', length: 80, nullable: false })
  name: string

  @Column({ type: 'varchar', length: 255, nullable: false })
  description: string

  @Column({ nullable: false, default: 0 })
  masters_degree_awarded_scholarships: number

  @Column({ nullable: false, default: 0 })
  doctorate_degree_awarded_scholarships: number

  @CreateDateColumn()
  created_at: Date

  @UpdateDateColumn()
  updated_at: Date

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null

  @OneToMany(() => Scholarship, (scholarship) => scholarship.agency)
  scholarships: Scholarship[]
}
