import { useRegisterSW } from 'virtual:pwa-register/react';

/** Asks before reloading so that an update never interrupts planning. */
export function UpdateBanner() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="banner" role="status">
      <span>Eine neue Version ist da.</span>
      <button type="button" className="primary" onClick={() => void updateServiceWorker(true)}>Neu laden</button>
      <button type="button" onClick={() => setNeedRefresh(false)}>Später</button>
    </div>
  );
}
