import { addDays, formatTime, instantToBerlin, weekdayOf, type Minutes } from '../domain/time';

/** Weekly calendar reminder on Friday in the Berlin time zone (RFC 5545). */
export function fridayReminder(time: Minutes, now: number): string {
  const today = instantToBerlin(now).date;
  const friday = addDays(today, (5 - weekdayOf(today) + 7) % 7).replaceAll('-', '');
  const clock = `${formatTime(time).replace(':', '')}00`;
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fahrstunden-Planer//DE',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Berlin',
    'BEGIN:DAYLIGHT',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    // Fixed, so that importing the file again updates the entry.
    'UID:woche-teilen@terminefs-fahrstunden-planer',
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Europe/Berlin:${friday}T${clock}`,
    'DURATION:PT15M',
    'RRULE:FREQ=WEEKLY;BYDAY=FR',
    'SUMMARY:Fahrstunden: Woche teilen',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Fahrstunden: Woche teilen',
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
