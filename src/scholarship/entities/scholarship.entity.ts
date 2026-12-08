import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'
import type { CalendarDay } from '@/common/utils/calendar-day.util'
import { Agency } from '@/agency/entities/agency.entity'
import { Enrollment } from '@/enrollment/entities/enrollment.entity'
import { Allocation } from '@/allocation/entities/allocation.entity'

@Entity('scholarship')
export class Scholarship {
  @PrimaryGeneratedColumn()
  id: number

  @Column({ nullable: false })
  enrollment_id: number

  @Column({ nullable: false })
  agency_id: number

  @Column({ type: 'varchar', length: 30, nullable: true })
  custom_agency_name: string | null

  @Column({ nullable: true, default: null })
  allocation_id: number

  @Column({ type: 'date', nullable: false })
  scholarship_starts_at: CalendarDay

  @Column({ type: 'date', nullable: false })
  scholarship_ends_at: CalendarDay

  @Column({ type: 'date', nullable: true })
  extension_ends_at: CalendarDay | null

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  salary: number

  @CreateDateColumn()
  created_at: Date

  @UpdateDateColumn()
  updated_at: Date

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null

  @ManyToOne(() => Enrollment, (enrollment) => enrollment.scholarships, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  })
  @JoinColumn({
    name: 'enrollment_id',
    foreignKeyConstraintName: 'fk_scholarship_enrollment'
  })
  enrollment: Enrollment

  @ManyToOne(() => Agency, (agency) => agency.scholarships, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  })
  @JoinColumn({
    name: 'agency_id',
    foreignKeyConstraintName: 'fk_scholarship_agency'
  })
  agency: Agency

  @ManyToOne(() => Allocation, (allocation) => allocation.scholarships, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  })
  @JoinColumn({
    name: 'allocation_id',
    foreignKeyConstraintName: 'fk_scholarship_allocation'
  })
  allocation: Allocation
}
