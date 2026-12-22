import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

vi.mock('./pwa/UpdateBanner', () => ({ UpdateBanner: () => null }));

function open(hash: string) {
  window.location.hash = hash;
  render(<App />);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('App', () => {
  it('asks who is there when started without a link', () => {
    open('');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Wer bist du?');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it.each([
    ['#/uebersicht', 'Start'],
    ['#/woche', 'Start'],
    ['#/meine-termine', 'Deine Fahrstunden'],
  ])('remembers the choice %s for the next start', (hash, title) => {
    open(hash);
    cleanup();
    open('');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
  });

  it('marks the current instructor view', () => {
    open('#/woche');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Woche');
    expect(screen.getByRole('link', { name: 'Woche' }).getAttribute('aria-current')).toBe('page');
  });

  it('follows hash changes', () => {
    open('#/woche');
    act(() => {
      window.location.hash = '#/schueler';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Schüler');
  });

  it('marks "Mehr" as current on its sub pages', () => {
    open('#/einstellungen');
    expect(screen.getByRole('link', { name: 'Mehr' }).getAttribute('aria-current')).toBe('true');
  });

  it('shows no instructor navigation to students', () => {
    open('#w=abc');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('only shows a hint for reply links', () => {
    open('#r=abc');
    expect(screen.getByRole('button', { name: 'Link kopieren' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('explains broken links', () => {
    open('#w=');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Link nicht lesbar');
  });
});
