export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false;
// iPads report themselves as Macs, but only they have a touch screen.
export const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** On iOS a tapped link opens the browser, which does not share its storage with the installed app. */
export const mayMissAppData = () => isAppleMobile() && !isInstalled();
