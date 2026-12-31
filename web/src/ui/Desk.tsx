import { useApp } from '../state/app';
import { Header } from './Header';
import { Shell } from './wallet/Shell';
import { Join } from './wallet/Join';

export function Desk() {
  const { path, phase, error, clearError, doing } = useApp();
  if (path !== '/wallet' || phase !== 'join') return <Shell />;
  return (
    <>
      <Header />
      <main className="desk">
        <div className="card">
          <Join />
        </div>
        <img className="beside" src="/pictures/tags.webp" alt="" decoding="async" />
        {error && !doing && (
          <p className="toast" role="alert">
            {error}
            <button type="button" onClick={clearError} aria-label="Close">
              OK
            </button>
          </p>
        )}
      </main>
    </>
  );
}
