import { useEffect, type ReactNode } from 'react';

export function Page({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} – Fahrstunden-Planer`;
    window.scrollTo(0, 0);
  }, [title]);

  return (
    <main className="page">
      <h1>{title}</h1>
      {children}
    </main>
  );
}
