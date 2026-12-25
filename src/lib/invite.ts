/** Invitation to an internet room: the app's address with the room code. It never carries a session key. */
const PARAM = "raum";

export function inviteLink(code: string) {
  return `${window.location.origin}/?${PARAM}=${code}`;
}

/** The room code of the link this page was opened with. */
export function invitedRoom() {
  const code = new URLSearchParams(window.location.search).get(PARAM)?.trim().toUpperCase();
  return code && /^[A-Z0-9]{5}$/.test(code) ? code : undefined;
}

/** Takes the invitation out of the address, so that a later reload does not open it again. */
export function clearInviteAddress() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(PARAM)) return;
  url.searchParams.delete(PARAM);
  window.history.replaceState(window.history.state, "", url);
}

/** Opens the phone's share menu, otherwise copies the link. "failed": the link could not be passed on. */
export async function shareInvite(code: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const url = inviteLink(code);
  if (navigator.share) {
    try {
      await navigator.share({ title: "GoldenSchmidtGames", text: `Spiel mit! Raum ${code}`, url });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  return await copyText(url) ? "copied" : "failed";
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return false; } // No permission or no secure address.
}
