import * as v from 'valibot';
import { latestEnd, overlaps, validateDayPlan } from '../domain/schedule';
import { isLocalDate } from '../domain/time';
import { templateProblem, type TemplateKey } from '../messages/templates';

export const LIMITS = { name: 50, note: 500, message: 4000 } as const;

export const idSchema = v.pipe(v.string(), v.regex(/^[\w-]{1,80}$/));
const id = idSchema;
const date = v.pipe(v.string(), v.check(isLocalDate));
const minutes = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(24 * 60));
const timestamp = v.pipe(v.number(), v.integer(), v.minValue(0));
const name = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(LIMITS.name));
const note = v.pipe(v.string(), v.maxLength(LIMITS.note));
export const phoneSchema = v.union([v.literal(''), v.pipe(v.string(), v.regex(/^\+[1-9]\d{6,14}$/))]);

const isRange = ({ start, end }: { start: number; end: number }) => start < end;
const rangeFields = { start: minutes, end: minutes };
const range = v.pipe(v.object(rangeFields), v.check((value) => isRange(value)));

const slot = v.pipe(v.object({ date, ...rangeFields }), v.check((value) => isRange(value)));
/** Defaults keep backups from before these fields existed readable. */
const optionalNull = <Schema extends v.GenericSchema>(schema: Schema) => v.optional(v.nullable(schema), null);

const template = (key: TemplateKey) =>
  v.optional(v.pipe(v.string(), v.check((text) => templateProblem(key, text) === null)));

export const DEFAULT_RETENTION_DAYS = 90;
export const RETENTION_LIMITS = { min: 30, max: 730 } as const;

/** The instructor can plan at most a year ahead. */
export const MAX_SHARED_WEEKS = 60;
/** Six days of 15-minute lessons around the clock. */
const MAX_SLOTS_PER_WEEK = 6 * 24 * 4;

export const settingsSchema = v.object({
  work: v.object({
    dayStart: minutes,
    break: range,
    endMondayToThursday: minutes,
    endFriday: minutes,
    endSaturday: minutes,
    lessonMinutes: v.pipe(v.number(), v.integer(), v.minValue(15), v.maxValue(240)),
  }),
  maxPerWeek: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(3)),
  phone: phoneSchema,
  messages: v.optional(
    v.object({
      week: template('week'),
      confirmation: template('confirmation'),
      no_slot: template('no_slot'),
      slot_free: template('slot_free'),
      exam: template('exam'),
      changed: template('changed'),
      cancelled_by_instructor: template('cancelled_by_instructor'),
    }),
    {},
  ),
  retentionDays: v.optional(
    v.pipe(v.number(), v.integer(), v.minValue(RETENTION_LIMITS.min), v.maxValue(RETENTION_LIMITS.max)),
    DEFAULT_RETENTION_DAYS,
  ),
  /** Weeks whose link was handed to a messenger. Missing in older data. */
  sharedWeeks: v.optional(v.pipe(v.array(date), v.maxLength(MAX_SHARED_WEEKS))),
  /** Free slots in the last link of each shared week, to notice when that link is outdated. Missing in older data. */
  sharedOffers: v.optional(v.pipe(
    v.array(v.object({ weekId: date, slots: v.pipe(v.array(slot), v.maxLength(MAX_SLOTS_PER_WEEK)) })),
    v.maxLength(MAX_SHARED_WEEKS),
  )),
  firstUsedAt: timestamp,
  lastBackupAt: v.nullable(timestamp),
  installHintDismissed: v.boolean(),
});

export const daySchema = v.pipe(
  v.object({ date, ...rangeFields, break: v.nullable(range) }),
  v.check((day) => validateDayPlan(day).length === 0),
);

export const blockSchema = v.pipe(
  v.object({ id, date, ...rangeFields, type: v.picklist(['exam', 'unavailable']), note }),
  v.check((value) => isRange(value)),
  v.check((block) => latestEnd(block.date) !== null),
);

export const studentSchema = v.object({ id, firstName: name, lastName: name, phone: phoneSchema, note, active: v.boolean() });

export const requestSchema = v.object({
  id,
  weekId: date,
  studentId: id,
  slots: v.pipe(v.array(slot), v.maxLength(3)),
  receivedAt: timestamp,
  status: v.picklist(['open', 'done']),
});

export const appointmentSchema = v.pipe(
  v.object({
    id,
    studentId: id,
    date,
    ...rangeFields,
    status: v.picklist(['confirmed', 'cancelled_free', 'cancelled_late', 'cancelled_by_instructor']),
    chargeable: v.boolean(),
    movedByInstructor: v.boolean(),
    /** What the student was last told, null before the first confirmation. */
    announced: optionalNull(slot),
    /** When the student's cancellation arrived. */
    cancelledAt: optionalNull(timestamp),
    /** The instructor dealt with the chargeable cancellation. */
    isSettled: v.optional(v.boolean(), false),
  }),
  v.check((value) => isRange(value)),
);

export const outboxSchema = v.object({
  id,
  type: v.picklist([
    'week', 'confirmation', 'no_slot', 'slot_free', 'exam', 'changed', 'cancelled_by_instructor',
  ]),
  /** null: message to everyone */
  studentId: v.nullable(id),
  /** Empty: written from the current plan until the message is sent. */
  text: v.pipe(v.string(), v.maxLength(LIMITS.message)),
  createdAt: timestamp,
  sentAt: v.nullable(timestamp),
  weekId: optionalNull(date),
  appointmentId: optionalNull(id),
  slot: optionalNull(slot),
});

export const appDataSchema = v.pipe(
  v.object({
    settings: settingsSchema,
    days: v.array(daySchema),
    blocks: v.array(blockSchema),
    students: v.array(studentSchema),
    requests: v.array(requestSchema),
    appointments: v.array(appointmentSchema),
    outbox: v.array(outboxSchema),
  }),
  v.check((data) => {
    const known = new Set(data.students.map((student) => student.id));
    return [...data.requests, ...data.appointments, ...data.outbox].every(
      ({ studentId }) => studentId === null || known.has(studentId),
    );
  }),
  v.check(({ appointments }) => {
    const sorted = appointments
      .filter((a) => a.status === 'confirmed')
      .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
    return sorted.every((a, index) => {
      const next = sorted[index + 1];
      return !next || next.date !== a.date || !overlaps(a, next);
    });
  }),
);

export type Settings = v.InferOutput<typeof settingsSchema>;
export type StoredBlock = v.InferOutput<typeof blockSchema>;
export type Student = v.InferOutput<typeof studentSchema>;
export type StoredRequest = v.InferOutput<typeof requestSchema>;
export type StoredAppointment = v.InferOutput<typeof appointmentSchema>;
export type OutboxMessage = v.InferOutput<typeof outboxSchema>;
export type AppData = v.InferOutput<typeof appDataSchema>;
