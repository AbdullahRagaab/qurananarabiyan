// One place that knows whether any overlay (a sheet or a dialog) is open. The page chrome -
// the mushaf toolbar, the player, the banners - steps aside while one is, so nothing from the
// page can ever show over or through an overlay. Keyed by name so two overlays cannot fight.
const open = new Set();

export function setOverlay(name, on) {
  if (on) open.add(name); else open.delete(name);
  document.body.classList.toggle('qa-overlay-open', open.size > 0);
}
