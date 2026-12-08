import {
  Check,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'
import type { CalendarDay } from '@/common/utils/calendar-day.util'
import { User } from '@/user/entities/user.entity'
import { Scholarship } from '@/scholarship/entities/scholarship.entity'

@Entity('enrollment')
@Index('UQ_ENROLLMENT_NUMBER', ['enrollment_number'], {
  unique: true,
  where: `"deleted_at" IS NULL`
})
@Check(
  'CHK_ENROLLMENT_PROGRAM',
  `"enrollment_program" IN ('MESTRADO', 'DOUTORADO')`
)
export class Enrollment {
  @PrimaryGeneratedColumn()
  id: number

  @Column({ nullable: false })
  student_id: number

  @Column({ nullable: false })
  advisor_id: number

  @Column({ type: 'date', nullable: false })
  enrollment_date: CalendarDay

  @Column({ type: 'char', length: 15, nullable: false })
  enrollment_number: string

  @Column({ type: 'varchar', length: 20, nullable: false })
  enrollment_program: string

  @Column({ type: 'date', nullable: true })
  defense_prediction_date: CalendarDay | null

  @CreateDateColumn()
  created_at: Date

  @UpdateDateColumn()
  updated_at: Date

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null

  @OneToMany(() => Scholarship, (scholarship) => scholarship.enrollment)
  scholarships: Scholarship[]

  @ManyToOne(() => User, (student) => student.enrollments, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  })
  @JoinColumn({
    name: 'student_id',
    foreignKeyConstraintName: 'fk_enrollment_student'
  })
  student: User

  @ManyToOne(() => User, (advisor) => advisor.advised_enrollments, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  })
  @JoinColumn({
    name: 'advisor_id',
    foreignKeyConstraintName: 'fk_enrollment_advisor'
  })
  advisor: User
}
