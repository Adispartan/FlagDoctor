import { Link } from 'react-router-dom';
import { EmptyState, PageHeader } from '../components/app/ui.js';

export function NotFoundPage() {
  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE / NOT FOUND"
        title="Route unavailable"
        description="This address does not match a FlagDoctor core page."
      />
      <EmptyState
        title="Nothing here"
        description="Return to the dashboard or the public landing page."
        actions={
          <>
            <Link className="button button-primary" to="/dashboard">
              Dashboard
            </Link>
            <Link className="button button-ghost" to="/">
              Landing page
            </Link>
          </>
        }
      />
    </>
  );
}
