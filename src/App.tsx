import { AcceptPage } from './instructor/AcceptPage';
import { InstructorArea } from './instructor/InstructorArea';
import { LegalPageView } from './legal/LegalPageView';
import { UpdateBanner } from './pwa/UpdateBanner';
import { useRoute } from './routing/useRoute';
import type { Route } from './routing/route';
import { loadRole } from './start/startMemory';
import { StartChoice } from './start/StartChoice';
import { InvalidLink } from './student/InvalidLink';
import { ReplyPage } from './student/ReplyPage';
import { StudentArea } from './student/StudentArea';
import { StudentHome } from './student/StudentHome';

export function App() {
  const route = useRoute();
  return (
    <>
      <UpdateBanner />
      <Area route={route} />
    </>
  );
}

function Area({ route }: { route: Route }) {
  switch (route.area) {
    case 'start': {
      const role = loadRole();
      if (role === 'instructor') return <InstructorArea view="uebersicht" />;
      return role === 'student' ? <StudentHome /> : <StartChoice />;
    }
    case 'choice':
      return <StartChoice />;
    case 'studentHome':
      return <StudentHome />;
    case 'instructor':
      return <InstructorArea view={route.view} />;
    case 'legal':
      return <LegalPageView page={route.page} />;
    case 'student':
      return <StudentArea kind={route.kind} payload={route.payload} />;
    case 'reply':
      return <ReplyPage key={route.payload} kind={route.kind} payload={route.payload} />;
    case 'accept':
      return <AcceptPage key={route.payload} kind={route.kind} payload={route.payload} />;
    case 'invalidLink':
      return <InvalidLink />;
  }
}
