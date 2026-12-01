import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ErrorResponse, HealthResponse } from '@app-template/contracts';
import { App } from './App';
import { Link } from './router';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function stubFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const healthy: HealthResponse = { status: 'ok' };

function renderAt(path: string) {
  window.history.replaceState(null, '', path);
  return render(<App />);
}

describe('layout', () => {
  it('renders the navigation and the main content', async () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
    expect(within(nav).getByRole('link', { name: 'About' }).getAttribute('href')).toBe('/about');
    expect(screen.getByRole('main')).toBeTruthy();
    await screen.findByText(/Server is up/);
  });
});

describe('routing', () => {
  it('shows the home screen at /', async () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
    await screen.findByText(/Server is up/);
  });

  it('shows the 404 screen for an unknown path and does not call the API', () => {
    const fetchMock = stubFetch(async () => jsonResponse(healthy));
    renderAt('/no/such/page');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    expect(screen.getByText('/no/such/page')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the about screen at /about without calling the API', () => {
    const fetchMock = stubFetch(async () => jsonResponse(healthy));
    renderAt('/about');
    expect(screen.getByRole('heading', { level: 1, name: 'About' })).toBeTruthy();
    expect(screen.getByText('app-sandbox — 자동 머지 시험용')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: 'Page not found' })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['/about/extra', '/About', '/aboutx'])('still shows the 404 screen for %s', (path) => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
    expect(screen.queryByText('app-sandbox — 자동 머지 시험용')).toBeNull();
  });

  it('navigates from the 404 screen to home without a page reload', async () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/missing');
    fireEvent.click(screen.getByRole('link', { name: 'Go to home' }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    await screen.findByText(/Server is up/);
  });

  it('navigates to /about from the nav About link without a page reload', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(healthy));
    renderAt('/');
    await screen.findByText(/Server is up/);
    const pushState = vi.spyOn(window.history, 'pushState');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const notPrevented = fireEvent.click(within(nav).getByRole('link', { name: 'About' }));
    // Default prevented: the app router handled it (no full page load).
    expect(notPrevented).toBe(false);
    expect(pushState).toHaveBeenCalledWith(null, '', '/about');
    expect(window.location.pathname).toBe('/about');
    expect(screen.getByRole('heading', { level: 1, name: 'About' })).toBeTruthy();
    expect(screen.getByText('app-sandbox — 자동 머지 시험용')).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'About' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows home and about links on the 404 screen', () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/missing');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: 'Go to home' }).getAttribute('href')).toBe('/');
    expect(within(main).getByRole('link', { name: 'Go to about' }).getAttribute('href')).toBe(
      '/about',
    );
  });

  it('navigates from the 404 screen to about without a page reload', () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/missing');
    const notPrevented = fireEvent.click(screen.getByRole('link', { name: 'Go to about' }));
    expect(notPrevented).toBe(false);
    expect(window.location.pathname).toBe('/about');
    expect(screen.getByRole('heading', { level: 1, name: 'About' })).toBeTruthy();
    expect(screen.getByText('app-sandbox — 자동 머지 시험용')).toBeTruthy();
  });

  it('follows browser back/forward (popstate)', async () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/');
    await screen.findByText(/Server is up/);
    act(() => {
      window.history.pushState(null, '', '/elsewhere');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
  });

  it('leaves modified clicks (new tab) to the browser', () => {
    stubFetch(async () => jsonResponse(healthy));
    renderAt('/missing');
    const pushState = vi.spyOn(window.history, 'pushState');
    const link = screen.getByRole('link', { name: 'Go to home' });
    // Default not prevented: the browser (not the app router) handles it.
    const notPrevented = fireEvent.click(link, { ctrlKey: true });
    expect(notPrevented).toBe(true);
    expect(pushState).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
  });

  it.each([
    ['a download link', { to: '/report.csv', download: 'report.csv' }],
    ['an other-origin URL', { to: 'https://example.com/elsewhere' }],
  ])('leaves %s to the browser', (_label, props) => {
    window.history.replaceState(null, '', '/');
    const pushState = vi.spyOn(window.history, 'pushState');
    let preventedByLink: boolean | undefined;
    render(
      // Records whether <Link> took over, then stops the test DOM from navigating.
      <div
        onClick={(event) => {
          preventedByLink = event.defaultPrevented;
          event.preventDefault();
        }}
      >
        <Link {...props}>Target</Link>
      </div>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Target' }));
    expect(preventedByLink).toBe(false);
    expect(pushState).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
  });
});

describe('home health status', () => {
  it('shows loading, then the /health result', async () => {
    let resolve: (response: Response) => void = () => {};
    const fetchMock = stubFetch(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
    renderAt('/');
    expect(screen.getByRole('status').textContent).toMatch(/Checking the server/);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );

    await act(async () => resolve(jsonResponse(healthy)));
    const status = await screen.findByText(/Server is up/);
    expect(status.textContent).toContain('ok');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows an error when the server cannot be reached', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Server is unavailable: Could not reach the server/);
  });

  it('shows an error for a non-2xx response (proxy error, API error body)', async () => {
    const body: ErrorResponse = { error: { code: 'internal_error', message: 'Internal error.' } };
    stubFetch(async () => jsonResponse(body, 500));
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Internal error\./);
  });

  it('shows an error for a 502 with no JSON body', async () => {
    stubFetch(async () => new Response('Bad Gateway', { status: 502 }));
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Server responded with 502/);
  });

  it('shows an error for a non-JSON 200 response (e.g. HTML fallback)', async () => {
    stubFetch(async () => new Response('<!doctype html><html></html>', { status: 200 }));
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/invalid response/);
  });

  it('shows an error for an unexpected health body', async () => {
    stubFetch(async () => jsonResponse({ status: 'degraded' }));
    renderAt('/');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/unexpected health status/);
  });

  it('retries after an error', async () => {
    const fetchMock = stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    renderAt('/');
    await screen.findByRole('alert');

    fetchMock.mockImplementation(async () => jsonResponse(healthy));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/Server is up/);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
