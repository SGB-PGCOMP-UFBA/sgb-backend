import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn
} from 'typeorm'

@Entity('embed_notification')
@Index('IDX_OWNER_ID', ['owner_id'])
@Index('IDX_OWNER_TYPE', ['owner_type'])
export class EmbedNotification {
  @PrimaryGeneratedColumn()
  id: number

  @Column({ nullable: false })
  owner_id: number

  @Column({ nullable: false })
  owner_type: string

  @Column({ nullable: false })
  title: string

  @Column({ nullable: false })
  description: string

  @Column({ nullable: false, default: false })
  consumed: boolean

  @CreateDateColumn()
  created_at: Date

  @UpdateDateColumn()
  updated_at: Date

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null
}
