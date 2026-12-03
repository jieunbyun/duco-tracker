<script lang="ts">
  // ⏰ beside an item, anywhere in the app: set a reminder on it where you are, without going to
  // Week. Shows the date of its next reminder (red once due). Clicking opens a small box with the
  // item's reminders (done, change, delete) and a form for a new one, its words taken from the item.
  // The box is put at the end of the page (or of the dialog it is in), so a click in it never
  // reaches the row it came from.
  import {
    reminders, loadReminders, remindersOn, addReminder, saveReminder, doneReminder, deleteReminder,
    describeEvery, shortDate,
  } from "./reminders.svelte";
  import type { About, Reminder, ReminderFields } from "./reminders.svelte";
  import ReminderForm from "./ReminderForm.svelte";
  import { undoable } from "./undo.svelte";
  import { today } from "./dates";

  let { about, title = "" }: { about: About; title?: string } = $props();

  if (reminders.enabled) loadReminders();
  const mine = $derived(remindersOn(about.kind, about.id));
  const next = $derived(mine[0] ?? null);
  const due = $derived(!!next && next.remind_on <= today());

  let open = $state(false);
  let editing = $state<Reminder | "new" | null>(null);
  let error = $state("");
  let btn = $state<HTMLButtonElement | null>(null);
  let box = $state<HTMLDivElement | null>(null);
  let pos = $state({ top: 0, left: 0 });

  function place() {
    if (!btn || !box) return;
    const r = btn.getBoundingClientRect();
    const w = box.offsetWidth, h = box.offsetHeight;
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    const below = r.bottom + 4;
    const top = below + h > innerHeight - 8 && r.top - h - 4 > 8 ? r.top - h - 4 : Math.min(below, Math.max(8, innerHeight - h - 8));
    pos = { top, left };
  }
  function toggle(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    open = !open;
    error = "";
    editing = open && !mine.length ? "new" : null;
  }
  function close() {
    open = false;
    editing = null;
  }
  $effect(() => {
    if (!open) return;
    void editing; void mine.length; // the box changes size
    requestAnimationFrame(place);
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box?.contains(t) && !btn?.contains(t)) close();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", esc);
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("keydown", esc);
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  });

  /** The box lives at the end of the page while it is open — or of the dialog the ⏰ is in, which
   *  is above the page and the only part of it that takes clicks while it is open. */
  function toBody(node: HTMLElement) {
    (btn?.closest("dialog[open]") ?? document.body).appendChild(node);
    return { destroy: () => node.remove() };
  }

  const q = (s: string) => `“${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`;
  async function save(f: ReminderFields) {
    if (editing === "new") {
      await undoable(`Added reminder ${q(f.title)}`, () => addReminder(f, about));
      close();
    } else if (editing) {
      const was = editing;
      await undoable(`Changed reminder ${q(f.title)}`, () => saveReminder(was, f, about));
      editing = null;
    }
  }
  async function run(label: string, f: () => Promise<unknown>) {
    error = "";
    try {
      await undoable(label, f);
    } catch (e) {
      error = (e as Error).message;
    }
  }
</script>

{#if reminders.enabled}
<button bind:this={btn} type="button" class="remind" class:has={!!next} class:due
        title={next ? `Reminder: ${next.title} — ${shortDate(next.remind_on)}${mine.length > 1 ? ` (+${mine.length - 1} more)` : ""}` : `Remind me about ${title || about.label}`}
        aria-label={next ? `Reminders on ${about.label}` : `Set a reminder on ${about.label}`} aria-expanded={open}
        onclick={toggle} onpointerdown={(e) => e.stopPropagation()}>⏰{#if next}<span class="when">{shortDate(next.remind_on)}</span>{/if}</button>
{/if}

{#if open}
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div class="rb-box" use:toBody bind:this={box} style:top={`${pos.top}px`} style:left={`${pos.left}px`}
       role="dialog" aria-label={`Reminders on ${about.label}`} tabindex="-1"
       onclick={(e) => e.stopPropagation()} onpointerdown={(e) => e.stopPropagation()}>
    <p class="about">⏰ <strong>{about.label}</strong></p>
    {#if reminders.missing}
      <p class="error small">Reminders need web/db/0089_reminder.sql run first, in the Supabase SQL editor.</p>
    {:else}
      {#if mine.length}
        <ul>
          {#each mine as r (r.id)}
            {#if editing !== null && editing !== "new" && editing.id === r.id}
              <li class="editing">
                <ReminderForm reminder={r} onsave={save} oncancel={() => (editing = null)}
                              ondelete={() => run(`Deleted reminder ${q(r.title)}`, () => deleteReminder(r.id)).then(() => (editing = null))} />
              </li>
            {:else}
              <li>
                <span class="date" class:late={r.remind_on < today()} class:today={r.remind_on === today()}>{shortDate(r.remind_on)}</span>
                <span class="t">{r.title}{#if r.every}<span class="muted"> · ↻ {describeEvery(r)}</span>{/if}</span>
                <button class="icon" title={r.every ? "Done — on to its next date" : "Done"} aria-label="Done"
                        onclick={() => run(`Done: ${q(r.title)}`, () => doneReminder(r))}>✓</button>
                <button class="icon" title="Change" aria-label="Change" onclick={() => (editing = r)}>✎</button>
              </li>
            {/if}
          {/each}
        </ul>
      {/if}
      {#if editing === "new"}
        <ReminderForm title={title || about.label} onsave={save} oncancel={() => (mine.length ? (editing = null) : close())} />
      {:else if editing === null}
        <button class="add" onclick={() => (editing = "new")}>+ Another reminder</button>
      {/if}
      {#if error}<p class="error small">{error}</p>{/if}
    {/if}
  </div>
{/if}

<style>
  .remind {
    display: inline-flex; align-items: center; gap: 0.2rem; flex: none;
    background: none; border: 1px solid transparent; border-radius: 999px; padding: 0 0.25rem;
    font-family: var(--font-ui); font-size: 0.72rem; line-height: 1.5; color: var(--ink-soft); cursor: pointer;
    opacity: 0.45; filter: grayscale(1);
  }
  .remind:hover, .remind:focus-visible, .remind[aria-expanded="true"] { opacity: 1; filter: none; border-color: var(--rule); }
  .remind.has { opacity: 1; filter: none; color: var(--accent); }
  .remind.due { color: var(--danger); border-color: var(--danger); }
  .when { white-space: nowrap; }

  .rb-box {
    position: fixed; z-index: 70; width: min(22rem, calc(100vw - 16px)); box-sizing: border-box;
    padding: 0.7rem 0.8rem; background: var(--paper); color: var(--ink);
    border: 1px solid var(--rule); border-radius: var(--radius); box-shadow: 0 6px 22px rgb(0 0 0 / 0.18);
    font-family: var(--font-ui); font-size: 0.85rem;
  }
  .about { margin: 0 0 0.5rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  ul { list-style: none; margin: 0 0 0.5rem; padding: 0; display: grid; gap: 0.3rem; }
  li { display: flex; align-items: baseline; gap: 0.4rem; }
  li.editing { display: block; padding: 0.4rem 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
  .date { flex: none; min-width: 3.8rem; font-variant-numeric: tabular-nums; }
  .date.late { color: var(--danger); }
  .date.today { font-weight: 600; }
  .t { flex: 1; min-width: 0; }
  .icon { background: none; border: none; padding: 0 0.2rem; cursor: pointer; color: var(--ink-soft); font-size: 0.85rem; }
  .icon:hover { color: var(--ink); }
  .add { background: none; border: none; padding: 0; color: var(--accent); cursor: pointer; font-size: 0.85rem; }
  .small { font-size: 0.78rem; }
</style>
