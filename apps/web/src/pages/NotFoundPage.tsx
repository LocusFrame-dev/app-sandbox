import { Link } from '../router';

export function NotFoundPage({ pathname }: { pathname: string }) {
  return (
    <>
      <h1>Page not found</h1>
      <p>
        There is no page at <code className="path">{pathname}</code>.
      </p>
      <p>
        <Link to="/">Go to home</Link> · <Link to="/about">Go to about</Link>
      </p>
    </>
  );
}
