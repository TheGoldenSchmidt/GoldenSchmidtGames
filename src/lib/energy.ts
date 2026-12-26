const KEY = "gsg-energy";

/**
 * Power saving on this phone, off unless chosen in the profile: the 3D views draw 30 instead of 60 pictures a second at
 * up to 1.25 times the CSS resolution. Only the drawing changes; rules, input and clocks run as always.
 * Unity gets it in its address (`sparen=1`), so a change counts from the next game.
 */
export function energySaving() { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } }
export function saveEnergySaving(on: boolean) { try { if (on) localStorage.setItem(KEY, "on"); else localStorage.removeItem(KEY); } catch { /* private mode: stays off */ } }

/** Highest render resolution of the 3D views (device pixels per CSS pixel). */
export const renderScale = () => Math.min(window.devicePixelRatio || 1, energySaving() ? 1.25 : 1.5);
