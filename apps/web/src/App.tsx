import { Link, usePathname } from './router';
import { AboutPage } from './pages/AboutPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Route table: `/` is home, `/about` is about, everything else is the 404 screen. */
function renderRoute(pathname: string) {
  if (pathname === '/') return <HomePage />;
  if (pathname === '/about') return <AboutPage />;
  return <NotFoundPage pathname={pathname} />;
}

export function App() {
  const pathname = usePathname();

  return (
    <div className="app">
      <header className="app-header">
        <nav aria-label="Main" className="container nav">
          <Link to="/" className="nav-brand">
            app-template
          </Link>
          <ul className="nav-links">
            <li>
              <Link to="/" aria-current={pathname === '/' ? 'page' : undefined}>
                Home
              </Link>
            </li>
            <li>
              <Link to="/about" aria-current={pathname === '/about' ? 'page' : undefined}>
                About
              </Link>
            </li>
          </ul>
        </nav>
      </header>
      <main className="container app-main">{renderRoute(pathname)}</main>
    </div>
  );
}
