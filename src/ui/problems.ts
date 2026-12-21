import type { PlacementProblem } from '../data/planning';

const PROBLEM_TEXTS: Record<PlacementProblem, string> = {
  invalidRange: 'das Ende muss nach dem Beginn liegen',
  outsideWorkingHours: 'außerhalb der Arbeitszeit',
  break: 'in der Pause',
  blocked: 'gesperrt',
  overlapsAppointment: 'schon vergeben',
  past: 'schon begonnen',
  maxPerWeek: 'Höchstzahl der Termine für diese Woche erreicht',
  lengthNotAllowed: 'ein Termin dauert 15 bis 240 Minuten',
};

export const problemList = (problems: readonly PlacementProblem[]) =>
  problems.map((problem) => PROBLEM_TEXTS[problem]).join(', ');
