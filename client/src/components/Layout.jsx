import { NavLink, Outlet } from 'react-router';

const linkClass = ({ isActive }) =>
  `rounded px-2 py-1.5 font-medium hover:text-brand ${isActive ? 'text-brand underline decoration-2 underline-offset-8' : 'text-soft'}`;

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#content" className="sr-only focus:not-sr-only focus:p-3">
        Skip to content
      </a>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2.5 text-lg font-bold text-brand">
            <img src="/icon.svg" alt="" className="size-7" />
            Collab Check
          </NavLink>
          <nav aria-label="Main" className="-ml-2 flex gap-2 sm:ml-0">
            <NavLink to="/" end className={linkClass}>
              Check a message
            </NavLink>
            <NavLink to="/community" className={linkClass}>
              Community reports
            </NavLink>
          </nav>
        </div>
      </header>
      <main id="content" className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-4xl flex-wrap justify-between gap-3 px-4 py-5 text-sm text-soft">
          <p>A research project. Results are indicators, not proof.</p>
          <NavLink to="/moderation" className="hover:text-brand">
            For moderators
          </NavLink>
        </div>
      </footer>
    </div>
  );
}
