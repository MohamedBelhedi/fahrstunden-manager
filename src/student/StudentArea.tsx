import { useEffect, useMemo } from 'react';
import { LegalFooter } from '../legal/LegalFooter';
import { decodeAppointments } from '../links/appointmentsLink';
import { decodeWeek } from '../links/weekLink';
import { Page } from '../Page';
import { saveStudentLink } from '../start/startMemory';
import { Appointments } from './Appointments';
import { InvalidLink } from './InvalidLink';
import { WeekRequest } from './WeekRequest';

export function StudentArea({ kind, payload }: { kind: 'week' | 'appointments'; payload: string }) {
  return kind === 'week' ? <WeekPage key={payload} payload={payload} /> : <AppointmentsPage key={payload} payload={payload} />;
}

function WeekPage({ payload }: { payload: string }) {
  const result = useMemo(() => decodeWeek(payload), [payload]);
  useEffect(() => {
    if (result.ok) saveStudentLink('week', payload);
  }, [result, payload]);
  if (!result.ok) return <InvalidLink reason={result.reason} />;
  return (
    <>
      <Page title="Wunschtermine wählen">
        <WeekRequest offer={result.value} />
      </Page>
      <LegalFooter />
    </>
  );
}

function AppointmentsPage({ payload }: { payload: string }) {
  const result = useMemo(() => decodeAppointments(payload), [payload]);
  useEffect(() => {
    if (result.ok) saveStudentLink('appointments', payload);
  }, [result, payload]);
  if (!result.ok) return <InvalidLink reason={result.reason} />;
  return (
    <>
      <Page title="Deine festen Termine">
        <Appointments student={result.value} />
      </Page>
      <LegalFooter />
    </>
  );
}
