<script lang="ts">
  // Keep in mind, in Week under Reminders: a free note for the week shown — what to have in mind this
  // week. Click it to write; saved as you type (a moment after you stop, at once on leaving the tab or
  // the window or another week) and kept on this device meanwhile, so a reload loses nothing; one
  // writing is one Undo. A week without one offers the latest earlier week's, to bring forward.
  // Week mounts it afresh for each week ({#key}).
  import { onDestroy, tick } from "svelte";
  import { loadWeekNote, saveWeekNote } from "./weekNote";
  import type { WeekNote } from "./weekNote";
  import { undoable, wasUndone } from "./undo.svelte";
  import { linkParts, linkLabel } from "./links";
  import { fmtDay } from "./dates";

  let { week }: { week: string } = $props();

  let note = $state<WeekNote | null>(null);
  let earlier = $state<WeekNote | null>(null);
  let ready = $state(false);
  let absent = $state(false); // 0092 not run yet
  let error = $state("");

  type Draft = { week: string; group: string; id: string | null; body: string; sent: string };
  const DRAFT_KEY = "week.noteDraft";
  const WAIT_MS = 1200;
  let draft = $state<Draft | null>(null);
  let status = $state<{ at?: string; failed?: string } | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve(); // one save at a time, so a new note is added once
  let box = $state<HTMLTextAreaElement | null>(null);

  // svelte-ignore state_referenced_locally
  const myWeek = week;
  loadWeekNote(myWeek).then((r) => {
    if (!r) { absent = true; return; }
    note = r.note;
    earlier = r.earlier;
    // back after a reload: the note as you were writing it
    try {
      const kept = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
      if (kept?.week === myWeek && !wasUndone(kept.group)) draft = kept;
    } catch { /* none kept */ }
  }).catch((e) => (error = (e as Error).message)).finally(() => (ready = true));

  async function edit(body = note?.body ?? "") {
    draft = { week: myWeek, group: crypto.randomUUID(), id: note?.id ?? null, body, sent: note?.body ?? "" };
    status = null;
    await tick();
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }

  function autosave(d: Draft | null = draft): Promise<void> {
    clearTimeout(timer);
    if (!d) return chain;
    chain = chain.then(async () => {
      if (wasUndone(d.group) || d.body === d.sent) return;
      const was = d.id;
      try {
        await undoable(!d.body.trim() ? "Cleared the note for the week" : was ? "Changed the note for the week" : "Added a note for the week",
          async () => {
            note = await saveWeekNote(d.id, d.week, d.body);
            d.id = note?.id ?? null;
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
  /** The day the note was first written: "8 Dec", with the year when it is not this year's. */
  function written(at: string): string {
    const d = new Date(at);
    return d.toLocaleDateString("en-GB", d.getFullYear() === new Date().getFullYear()
      ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  }
  const rows = $derived(Math.max(3, Math.min(14, (draft?.body.split("\n").length ?? 0) + 1)));
</script>

{#if ready}
  <section class="keep" aria-label="Keep in mind this week">
    <h2>Keep in mind</h2>
    {#if absent}
      <p class="muted small">Run <code>web/db/0092_week_note.sql</code> to keep a note for each week here.</p>
    {:else if error}
      <p class="error small">{error}</p>
    {:else if draft}
      <textarea bind:this={box} bind:value={draft.body} {rows} onkeydown={keys}
                placeholder="What to have in mind this week: a deadline coming, who is away, what matters most…"></textarea>
      <div class="foot">
        <button class="mini" onclick={close}>Done</button>
        <span class="muted small">
          {#if status?.failed}<span class="error">Not saved — {status.failed}</span>
          {:else if status?.at}Saved {status.at}{:else}Saved as you type{/if} · Esc or Ctrl+Enter closes
        </span>
      </div>
    {:else if note}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="note" title="Click to change" onclick={(e) => { if (!(e.target as HTMLElement).closest("a")) edit(); }}>
        <span class="when muted" title="Written {written(note.created_at)}">{written(note.created_at)}</span>
        <p class="body">{#each linkParts(note.body) as p, i (i)}{#if p.url}<a href={p.url} target="_blank" rel="noopener">{linkLabel(p.url)}</a>{:else}{p.text}{/if}{/each}</p>
      </div>
    {:else}
      <div class="empty">
        <button class="link" onclick={() => edit()}>+ Note for this week</button>
        {#if earlier}
          <button class="link" onclick={() => edit(earlier!.body)}
                  title={earlier.body}>Bring forward the week of {fmtDay(earlier.week_on)}'s</button>
        {/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  .keep { margin: 0 0 1rem; padding: 0.5rem 0.75rem; border: 1px solid var(--rule); border-left: 3px solid var(--accent);
    border-radius: var(--radius); background: var(--panel); font-family: var(--font-ui); font-size: 0.86rem; }
  h2 { font-size: 1.05rem; margin: 0 0 0.3rem; font-family: var(--font); }
  /* the date in a column of its own at the left; on a phone, at the start of the first line, so the
     text keeps the whole width */
  .note { display: flex; align-items: baseline; gap: 0.6rem; cursor: text; line-height: 1.45; }
  .note:hover { background: var(--bg-soft, rgba(127, 127, 127, 0.06)); }
  .when { flex: none; font-size: 0.78rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .body { flex: 1 1 auto; min-width: 0; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  @media (max-width: 48rem) {
    .note { display: block; }
    .when { display: inline; margin-right: 0.45rem; }
    .body { display: inline; }
  }
  textarea { width: 100%; box-sizing: border-box; font: inherit; line-height: 1.45; resize: vertical; }
  .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-top: 0.3rem; }
  .empty { display: flex; flex-wrap: wrap; gap: 1rem; }
  .link { background: none; border: none; padding: 0; color: var(--accent); cursor: pointer; font-size: 0.85rem; }
  .link:hover { text-decoration: underline; }
  .small { font-size: 0.8rem; }
</style>
