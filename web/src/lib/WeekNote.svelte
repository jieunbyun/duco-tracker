<script lang="ts">
  // Keep in mind, in Week under Reminders: notes on what to have in mind — each shown from the week it was
  // written in through every later week, until archived; archived, greyed in the week it was archived in
  // (Restore brings it back), gone after. Click one to change it: saved as you type (a moment after you
  // stop, at once on leaving the tab or the window or another week) and kept on this device meanwhile, so
  // a reload loses nothing; one writing is one Undo. Emptied, a note is deleted.
  // Week mounts it afresh for each week ({#key}).
  import { onDestroy, tick } from "svelte";
  import { loadWeekNotes, saveWeekNote, archiveWeekNote, deleteWeekNote } from "./weekNote";
  import type { WeekNote } from "./weekNote";
  import { undoable, wasUndone } from "./undo.svelte";
  import { linkParts, linkLabel } from "./links";
  import { today, addDays } from "./dates";

  let { week }: { week: string } = $props();

  let notes = $state<WeekNote[]>([]);
  let ready = $state(false);
  let absent = $state<"" | "0092" | "0093">(""); // SQL not run yet
  let error = $state("");

  // isNew: written here as a new note, so its editor stays at the foot of the list once saved
  type Draft = { week: string; group: string; id: string | null; isNew: boolean; body: string; sent: string };
  const DRAFT_KEY = "week.noteDraft";
  const WAIT_MS = 1200;
  let draft = $state<Draft | null>(null);
  let status = $state<{ at?: string; failed?: string } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve(); // one save at a time, so a new note is added once
  let box = $state<HTMLTextAreaElement | null>(null);

  // svelte-ignore state_referenced_locally
  const myWeek = week;
  const shownNotes = $derived(draft?.isNew ? notes.filter((n) => n.id !== draft!.id) : notes);

  loadWeekNotes(myWeek).then((r) => {
    if (r === null) { absent = "0092"; return; }
    if (r === "old") { absent = "0093"; return; }
    notes = r;
    // back after a reload: the note as you were writing it
    try {
      const kept = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
      if (kept?.week === myWeek && !wasUndone(kept.group) && (kept.isNew || notes.some((n) => n.id === kept.id))) draft = kept;
    } catch { /* none kept */ }
  }).catch((e) => (error = (e as Error).message)).finally(() => (ready = true));

  async function edit(n: WeekNote | null) {
    if (draft) await close();
    if (draft) return; // not saved: stay where it is
    draft = { week: myWeek, group: crypto.randomUUID(), id: n?.id ?? null, isNew: !n, body: n?.body ?? "", sent: n?.body ?? "" };
    status = null;
    await tick();
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }

  function put(n: WeekNote) {
    notes = notes.some((x) => x.id === n.id) ? notes.map((x) => (x.id === n.id ? n : x)) : [...notes, n];
  }

  function autosave(d: Draft | null = draft): Promise<void> {
    clearTimeout(timer);
    if (!d) return chain;
    chain = chain.then(async () => {
      if (wasUndone(d.group) || d.body === d.sent) return;
      const was = d.id;
      try {
        await undoable(!d.body.trim() ? "Deleted a note to keep in mind" : was ? "Changed a note to keep in mind" : "Added a note to keep in mind",
          async () => {
            const n = await saveWeekNote(d.id, d.week, d.body);
            if (n) put(n);
            else notes = notes.filter((x) => x.id !== was);
            d.id = n?.id ?? null;
          }, d.group);
        d.sent = d.body;
        status = { at: new Date().toTimeString().slice(0, 5) };
      } catch (e) {
        status = { failed: (e as Error).message };
      }
    });
    return chain;
  }
  /** Done: what is written is saved, and the note shows as it reads. */
  async function close() {
    const d = draft;
    if (!d) return;
    await autosave(d);
    if (draft === d && !status?.failed) draft = null;
  }

  async function run(label: string, f: () => Promise<unknown>) {
    error = "";
    try {
      await undoable(label, f);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const q = (s: string) => `“${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`;
  /** Archived in this week: today, if it falls in it, else the week's first day. */
  const archiveDay = () => (today() >= myWeek && today() <= addDays(myWeek, 6) ? today() : myWeek);
  const archive = (n: WeekNote, on: boolean) =>
    run(`${on ? "Archived" : "Restored"} ${q(n.body)}`, async () => put(await archiveWeekNote(n.id, on ? archiveDay() : null)));
  const remove = (n: WeekNote) =>
    run(`Deleted ${q(n.body)}`, async () => { await deleteWeekNote(n.id); notes = notes.filter((x) => x.id !== n.id); });

  $effect(() => {
    if (!draft) {
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
      return;
    }
    const all = JSON.stringify($state.snapshot(draft));
    try { localStorage.setItem(DRAFT_KEY, all); } catch { /* the database copy still comes */ }
    clearTimeout(timer);
    timer = setTimeout(() => autosave(), WAIT_MS);
  });
  $effect(() => {
    const now = () => { if (document.visibilityState === "hidden") autosave(); };
    document.addEventListener("visibilitychange", now);
    return () => document.removeEventListener("visibilitychange", now);
  });
  // another week, or another tab: saved first, and not kept on this device once saved
  onDestroy(() => {
    const d = draft;
    if (!d) return;
    autosave(d).then(() => {
      if (d.body === d.sent) try { localStorage.removeItem(DRAFT_KEY); } catch {}
    });
  });

  function keys(e: KeyboardEvent) {
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      close();
    }
  }
  /** A day as "8 Dec", with the year when it is not this year's. */
  function short(at: string): string {
    const d = /^\d{4}-\d\d-\d\d$/.test(at) ? new Date(`${at}T12:00`) : new Date(at);
    return d.toLocaleDateString("en-GB", d.getFullYear() === new Date().getFullYear()
      ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  }
  const rows = $derived(Math.max(2, Math.min(14, (draft?.body.split("\n").length ?? 0) + 1)));
</script>

{#snippet editor()}
  <textarea bind:this={box} bind:value={draft!.body} {rows} onkeydown={keys}
            placeholder="What to have in mind: a deadline coming, who is away, what matters most…"></textarea>
  <div class="foot">
    <button class="mini" onclick={close}>Done</button>
    <span class="muted small">
      {#if status?.failed}<span class="error">Not saved — {status.failed}</span>
      {:else if status?.at}Saved {status.at}{:else}Saved as you type{/if} · Esc or Ctrl+Enter closes
    </span>
  </div>
{/snippet}

{#if ready}
  <section class="keep" aria-label="Keep in mind">
    <h2>Keep in mind</h2>
    {#if absent}
      <p class="muted small">Run <code>web/db/{absent === "0092" ? "0092_week_note.sql and 0093_week_note_list.sql" : "0093_week_note_list.sql"}</code>
        to keep notes here.</p>
    {:else}
      {#if error}<p class="error small">{error}</p>{/if}
      {#if shownNotes.length}
        <ul>
          {#each shownNotes as n (n.id)}
            <li class:archived={!!n.archived_on}>
              {#if draft?.id === n.id}
                {@render editor()}
              {:else}
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <div class="note" title={n.archived_on ? `Archived ${short(n.archived_on)}` : "Click to change"}
                     onclick={(e) => { if (!n.archived_on && !(e.target as HTMLElement).closest("a, button")) edit(n); }}>
                  <span class="when muted" title="Written {short(n.created_at)}">{short(n.created_at)}</span>
                  <p class="body">{#each linkParts(n.body) as p, i (i)}{#if p.url}<a href={p.url} target="_blank" rel="noopener">{linkLabel(p.url)}</a>{:else}{p.text}{/if}{/each}</p>
                  <span class="acts">
                    {#if n.archived_on}
                      <span class="muted small">archived {short(n.archived_on)}</span>
                      <button class="act" onclick={() => archive(n, false)} title="Show it again, in this week and later ones">Restore</button>
                    {:else}
                      <button class="act" onclick={() => archive(n, true)} title="Greyed in this week, gone from later ones">Archive</button>
                    {/if}
                    <button class="icon" onclick={() => remove(n)} title="Delete" aria-label="Delete">✕</button>
                  </span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if draft?.isNew}
        <div class="new">{@render editor()}</div>
      {:else}
        <button class="link" onclick={() => edit(null)}>+ Note</button>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .keep { margin: 0 0 1rem; padding: 0.5rem 0.75rem; border: 1px solid var(--rule); border-left: 3px solid var(--accent);
    border-radius: var(--radius); background: var(--panel); font-family: var(--font-ui); font-size: 0.86rem; }
  h2 { font-size: 1.05rem; margin: 0 0 0.3rem; font-family: var(--font); }
  ul { list-style: none; margin: 0 0 0.3rem; padding: 0; }
  li { padding: 0.22rem 0; border-bottom: 1px solid var(--rule); }
  li:last-child { border-bottom: none; }
  li.archived .when, li.archived .body { opacity: 0.5; }
  li.archived .note { cursor: default; }
  /* the date in a column of its own at the left and the buttons at the right; on a phone, the date at the
     start of the first line and the buttons under the text, so the text keeps the whole width */
  .note { display: flex; align-items: baseline; gap: 0.6rem; cursor: text; line-height: 1.45; }
  li:not(.archived) .note:hover { background: var(--bg-soft, rgba(127, 127, 127, 0.06)); }
  .when { flex: none; min-width: 3.6rem; font-size: 0.78rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .body { flex: 1 1 auto; min-width: 0; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .acts { flex: none; display: flex; align-items: baseline; gap: 0.3rem; }
  .act { background: none; border: none; padding: 0 0.2rem; cursor: pointer; color: var(--accent); font-size: 0.78rem; }
  .act:hover { text-decoration: underline; }
  .icon { background: none; border: none; padding: 0 0.25rem; cursor: pointer; color: var(--ink-soft); font-size: 0.8rem; }
  .icon:hover { color: var(--ink); }
  @media (max-width: 48rem) {
    .note { display: block; }
    .when { display: inline; min-width: 0; margin-right: 0.45rem; }
    .body { display: inline; }
    .acts { justify-content: flex-end; margin-top: 0.1rem; }
    .act, .icon { padding: 0.15rem 0.4rem; } /* room for a finger */
  }
  textarea { width: 100%; box-sizing: border-box; font: inherit; line-height: 1.45; resize: vertical; }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-top: 0.3rem; }
  .new { margin-top: 0.3rem; }
  .link { background: none; border: none; padding: 0; color: var(--accent); cursor: pointer; font-size: 0.85rem; }
  .link:hover { text-decoration: underline; }
  .small { font-size: 0.8rem; }
</style>
