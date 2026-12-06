import { Link } from 'react-router-dom';
import { useAuth } from '../store';

// The title in the green header is the way home. On a phone the page pills are gone
// (they live in the bottom bar), so a guest has no other one-tap way back to the start.
export default function HomeTitle({ children }) {
  const { user } = useAuth();
  return <Link className="brand" to={user ? '/home' : '/'}>{children}</Link>;
}
