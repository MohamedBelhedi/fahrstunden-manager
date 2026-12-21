import type { StoredAppointment, Student } from './schema';

/** Invented people only. Never put real student data into the repository. */
export const testStudent = (id: string, changes: Partial<Student> = {}): Student => ({
  id, firstName: 'Test', lastName: `Person ${id}`, phone: '', note: '', active: true, ...changes,
});

export const testAppointment = (
  id: string, studentId: string, date: string, startHour: number, changes: Partial<StoredAppointment> = {},
): StoredAppointment => ({
  id, studentId, date, start: startHour * 60, end: (startHour + 1) * 60,
  status: 'confirmed', chargeable: false, movedByInstructor: false,
  announced: null, cancelledAt: null, isSettled: false, ...changes,
});
