import { useHealth } from '../api/useHealth';

export function HomePage() {
  const { state, retry } = useHealth();

  return (
    <>
      <h1>Home</h1>
      <section aria-labelledby="health-heading" className="panel">
        <h2 id="health-heading">Server status</h2>
        {state.status === 'loading' && (
          <p role="status" data-health="loading">
            Checking the server…
          </p>
        )}
        {state.status === 'ok' && (
          <p role="status" data-health="ok">
            Server is up (status: <code>{state.data.status}</code>).
          </p>
        )}
        {state.status === 'error' && (
          <div role="alert" data-health="error">
            <p>Server is unavailable: {state.message}</p>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}
      </section>
    </>
  );
}
