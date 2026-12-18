// Seasonal events. The host decides (by its own clock) and tells clients.
//
// Christmas runs from December 1 through January 6 (Twelfth Night).
// Override on the host with FESTIVE=1 or FESTIVE=0.

let festive = false;

export function isChristmasDate(d = new Date()) {
  const m = d.getMonth();
  const day = d.getDate();
  return m === 11 || (m === 0 && day <= 6);
}

export function setFestive(on) {
  festive = !!on;
}

export function festiveOn() {
  return festive;
}
