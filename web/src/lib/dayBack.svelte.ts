// Going from the Day tab to an entry, to change it there, and back again. The Day tab opens
// the entry's own tab with a "?…" that says which entry (#/reading?r=<reading>&n=<note>);
// while you are in that tab, a "Back to Day" button (App.svelte) takes you back to that day.
// Pathways does the same for an ambition opened in Experiments ("Back to Pathways").

export const dayBack = $state({ tab: "", href: "", text: "" });

/** Open `hash` in its own tab, with a button there back to `href`. */
export function openWithBack(hash: string, href: string, text: string) {
  dayBack.tab = hash.match(/^#\/(\w+)/)?.[1] ?? "";
  dayBack.href = href;
  dayBack.text = text;
  location.hash = hash;
}

/** Open an entry in its own tab, from the Day tab showing `day`. */
export function openFromDay(day: string, hash: string) {
  openWithBack(hash, `#/day?d=${day}`, "Back to Day");
}

/** The "?…" a tab was opened with, taken off the address, so a reload starts afresh. */
export function arrivedAt(tab: string): URLSearchParams {
  const p = new URLSearchParams(location.hash.split("?")[1] ?? "");
  if (p.size) history.replaceState(null, "", `#/${tab}`);
  return p;
}
