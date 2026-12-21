import { InstructorArea } from './instructor/InstructorArea';
import { LegalPageView } from './legal/LegalPageView';
import { UpdateBanner } from './pwa/UpdateBanner';
import { useRoute } from './routing/useRoute';
import type { Route } from './routing/route';
import { InvalidLink } from './student/InvalidLink';
import { ReplyHint } from './student/ReplyHint';
import { StudentArea } from './student/StudentArea';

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
    case 'instructor':
      return <InstructorArea view={route.view} />;
    case 'legal':
      return <LegalPageView page={route.page} />;
    case 'student':
      return <StudentArea kind={route.kind} payload={route.payload} />;
    case 'reply':
      return <ReplyHint kind={route.kind} />;
    case 'invalidLink':
      return <InvalidLink />;
  }
}
