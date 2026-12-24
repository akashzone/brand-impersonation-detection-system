import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">This page does not exist</h1>
      <Link to="/" className="button">
        Check a message
      </Link>
    </div>
  );
}
