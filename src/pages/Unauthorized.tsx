import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '../components/ui';

export default function Unauthorized() {
  const navigate = useNavigate();

  return (
    <div className="stage grain flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="Not your screen"
        body="This account can’t open that page. Sign in with the right role: admin, presenter or a team."
        action={<Button variant="primary" onClick={() => navigate('/login')}>Back to sign in</Button>}
      />
    </div>
  );
}
