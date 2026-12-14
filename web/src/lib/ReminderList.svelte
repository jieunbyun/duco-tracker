<script lang="ts">
  // Reminders, in Week above the Outlook line: every open one, whichever week is shown, grouped by
  // date — overdue (red), today, the next seven days, later — newest added first in each group. A line at the top adds one on its own; the ⏰
  // beside an item anywhere adds one on that item, and it shows here with ↗ to open the item.
  // Ticking a repeating one moves it to its next date. Folded or open as you last left it.
  import {
    reminders, loadReminders, loadDone, addReminder, saveReminder, doneReminder, reopenReminder, snoozeReminder,
    deleteReminder, describeEvery, shortDate, PRESETS, KIND_LABEL, dayOf,
  } from "./reminders.svelte";
  import type { Reminder, ReminderFields } from "./reminders.svelte";
  import ReminderForm from "./ReminderForm.svelte";
  import { undoable } from "./undo.svelte";
  import { openWithBack } from "./dayBack.svelte";
  import { today, addDays, parse } from "./dates";

  /** Open a small task or to-do in Week, on the day it is on now. */
  let { onweek }: { onweek: (day: string, kind: "tidy" | "todo", id: string) => void } = $props();

  const OPEN_KEY = "week.remindersOpen";
  let open = $state((() => { try { return localStorage.getItem(OPEN_KEY) !== "0"; } catch { return true; } })());
  function toggled(e: Event) {
    open = (e.currentTarget as HTMLDetailsElement).open;
    try { localStorage.setItem(OPEN_KEY, open ? "1" : "0"); } catch {}
  }

  loadReminders();
  const t = today();
  const inAWeek = addDays(t, 7);
  const groups = $derived.by(() => {
    const g = [
      { key: "late", label: "Overdue", items: [] as Reminder[] },
      { key: "today", label: "Today", items: [] as Reminder[] },
      { key: "week", label: "Next 7 days", items: [] as Reminder[] },
      { key: "later", label: "Later", items: [] as Reminder[] },
    ];
    for (const r of reminders.open) {
      g[r.remind_on < t ? 0 : r.remind_on === t ? 1 : r.remind_on <= inAWeek ? 2 : 3].items.push(r);
    }
    // within each group, the most recently added first
    for (const x of g) x.items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return g.filter((x) => x.items.length);
  });
  const due = $derived(reminders.open.filter((r) => r.remind_on <= t).length);

  // ---- adding one on its own -----------------------------------------------------------
  let newTitle = $state("");
  let newDate = $state(addDays(t, 1));
  let newRepeat = $state("");
  let error = $state("");
  const q = (s: string) => `“${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`;

  async function quickAdd(e: Event) {
    e.preventDefault();
    if (!newTitle.trim() || !newDate) return;
    const p = PRESETS.find((x) => x.key === newRepeat) ?? PRESETS[0];
    const f: ReminderFields = { title: newTitle, detail: null, remind_on: newDate, every: p.every, step: p.step, until: null };
    if (await run(`Added reminder ${q(newTitle)}`, () => addReminder(f))) {
      newTitle = "";
      newRepeat = "";
    }
  }

  async function run(label: string, f: () => Promise<unknown>): Promise<boolean> {
    error = "";
    try {
      await undoable(label, f);
      return true;
    } catch (e) {
      error = (e as Error).message;
      return false;
    }
  }

  // ---- changing one --------------------------------------------------------------------------
  let editing = $state<string | null>(null);
  async function save(r: Reminder, f: ReminderFields) {
    await undoable(`Changed reminder ${q(f.title)}`, () => saveReminder(r, f));
    editing = null;
  }
  function snooze(r: Reminder, to: string) {
    if (to) run(`Put off ${q(r.title)} to ${shortDate(to)}`, () => snoozeReminder(r, to));
  }
  function nextMonday() {
    const d = parse(t).getDay();
    return addDays(t, ((1 - d + 7) % 7) || 7);
  }
  let picking = $state<string | null>(null); // the reminder whose "Pick a date" is open

  // ---- opening what it is on ----------------------------------------------------------------
  async function go(r: Reminder) {
    if (r.about_kind === "tidy" || r.about_kind === "todo") {
      const day = await dayOf(r.about_kind, r.about_id!);
      if (day) return onweek(day, r.about_kind, r.about_id!);
      error = `That ${KIND_LABEL[r.about_kind]} is not there any more.`;
      return;
    }
    if (r.about_href) openWithBack(r.about_href, "#/week", "Back to Week");
  }

  // ---- done ones -------------------------------------------------------------------------------
  let showDone = $state(false);
  let done = $state<Reminder[] | null>(null);
  async function toggleDone() {
    showDone = !showDone;
    if (showDone) done = await loadDone().catch((e) => { error = e.message; return []; });
  }
  async function reopen(r: Reminder) {
    if (await run(`Brought back ${q(r.title)}`, () => reopenReminder(r))) done = done?.filter((x) => x.id !== r.id) ?? null;
  }
  async function removeDone(r: Reminder) {
    if (await run(`Deleted reminder ${q(r.title)}`, () => deleteReminder(r.id))) done = done?.filter((x) => x.id !== r.id) ?? null;
  }
</script>

<details class="reminders" {open} ontoggle={toggled}>
  <summary>
    <h2>Reminders</h2>
    <span class="muted count">
      {#if reminders.missing}(not set up yet){:else}{#if due}<strong class="due">{due} due</strong> · {/if}{reminders.open.length} open{/if}
    </span>
  </summary>

  {#if reminders.missing}
    <p class="muted small">Run <code>web/db/0089_reminder.sql</code> in the Supabase SQL editor to start using reminders.</p>
  {:else}
    <form class="add" onsubmit={quickAdd}>
      <input bind:value={newTitle} placeholder="+ Remind me to…" aria-label="New reminder" class="grow" />
      <input type="date" bind:value={newDate} aria-label="On" required />
      <select bind:value={newRepeat} aria-label="Repeat">
        {#each PRESETS as p (p.key)}<option value={p.key}>{p.label}</option>{/each}
      </select>
      <button type="submit" disabled={!newTitle.trim()}>Add</button>
    </form>
    {#if error}<p class="error small">{error}</p>{/if}

    {#if !reminders.open.length}
      <p class="muted small">Nothing to be reminded of. Add one above, or use the ⏰ beside a small task, a note, a project,
        a milestone or anything else.</p>
    {/if}
    {#each groups as g (g.key)}
      <h3 class:late={g.key === "late"}>{g.label}</h3>
      <ul>
        {#each g.items as r (r.id)}
          {#if editing === r.id}
            <li class="editing">
              <ReminderForm reminder={r} onsave={(f) => save(r, f)} oncancel={() => (editing = null)}
                            ondelete={() => run(`Deleted reminder ${q(r.title)}`, () => deleteReminder(r.id)).then(() => (editing = null))} />
            </li>
          {:else}
            <li>
              <button class="tick" title={r.every ? "Done — on to its next date" : "Done"} aria-label={`Done: ${r.title}`}
                      onclick={() => run(`Done: ${q(r.title)}`, () => doneReminder(r))}>✓</button>
              <span class="date" class:late={r.remind_on < t} class:today={r.remind_on === t}>{shortDate(r.remind_on)}</span>
              <span class="body">
                <span class="t">{r.title}</span>
                {#if r.every}<span class="muted meta">↻ {describeEvery(r)}{r.until ? ` until ${shortDate(r.until)}` : ""}</span>{/if}
                {#if r.about_kind}
                  <button class="about" onclick={() => go(r)} title={`Open this ${KIND_LABEL[r.about_kind]}`}>
                    ↗ {r.about_label ?? KIND_LABEL[r.about_kind]} <span class="muted">· {KIND_LABEL[r.about_kind]}</span>
                  </button>
                {/if}
                {#if r.detail}<span class="detail muted">{r.detail}</span>{/if}
              </span>
              <span class="acts">
                <select class="snooze" value="" aria-label="Put off" title="Put off to another day"
                        onchange={(e) => {
                          const v = e.currentTarget.value;
                          e.currentTarget.value = "";
                          if (v === "pick") picking = r.id;
                          else snooze(r, v);
                        }}>
                  <option value="">⏱</option>
                  <option value={addDays(t, 1)}>Tomorrow</option>
                  <option value={nextMonday()}>Next Monday</option>
                  <option value={addDays(r.remind_on > t ? r.remind_on : t, 7)}>A week later</option>
                  <option value="pick">Pick a date…</option>
                </select>
                <button class="icon" title="Change" aria-label={`Change: ${r.title}`} onclick={() => (editing = r.id)}>✎</button>
                <button class="icon" title="Delete" aria-label={`Delete: ${r.title}`}
                        onclick={() => run(`Deleted reminder ${q(r.title)}`, () => deleteReminder(r.id))}>✕</button>
              </span>
              {#if picking === r.id}
                <span class="pick">
                  Put off to <input type="date" value={r.remind_on} aria-label="Put off to"
                                    onchange={(e) => { snooze(r, e.currentTarget.value); picking = null; }} />
                  <button class="icon" aria-label="Cancel" onclick={() => (picking = null)}>✕</button>
                </span>
              {/if}
            </li>
          {/if}
        {/each}
      </ul>
    {/each}

    <button class="link" onclick={toggleDone}>{showDone ? "Hide done" : "Show done"}</button>
    {#if showDone && done}
      {#if !done.length}<p class="muted small">None done yet.</p>{/if}
      <ul class="done">
        {#each done as r (r.id)}
          <li>
            <span class="date">{r.done_on ? shortDate(r.done_on) : ""}</span>
            <span class="body"><span class="t">{r.title}</span>
              {#if r.about_label}<span class="muted meta">· {r.about_label}</span>{/if}</span>
            <span class="acts">
              <button class="icon" title="Bring it back" aria-label={`Bring back: ${r.title}`} onclick={() => reopen(r)}>↺</button>
              <button class="icon" title="Delete" aria-label={`Delete: ${r.title}`} onclick={() => removeDone(r)}>✕</button>
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</details>

<style>
  .reminders { margin: 0 0 1rem; padding: 0.55rem 0.75rem; border: 1px solid var(--rule); border-radius: var(--radius);
    background: var(--panel); font-family: var(--font-ui); font-size: 0.86rem; }
  summary { cursor: pointer; display: flex; align-items: baseline; gap: 0.5rem; list-style-position: inside; }
  summary h2 { display: inline; font-size: 1.05rem; margin: 0; font-family: var(--font); }
  .count { font-size: 0.82rem; }
  .due { color: var(--danger); }
  .add { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.6rem 0 0.4rem; }
  .add input, .add select, .add button { font-size: 0.85rem; }
  .add .grow { flex: 1 1 14rem; min-width: 0; }
  h3 { margin: 0.6rem 0 0.2rem; font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-soft); font-family: var(--font-ui); }
  h3.late { color: var(--danger); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.45rem; padding: 0.22rem 0; border-bottom: 1px solid var(--rule); }
  li:last-child { border-bottom: none; }
  li.editing { display: block; padding: 0.5rem 0; }
  .tick { flex: none; width: 1.5rem; height: 1.5rem; padding: 0; border-radius: 50%; font-size: 0.75rem; line-height: 1; }
  .tick:hover { border-color: var(--accent); color: var(--accent); }
  .date { flex: none; min-width: 3.8rem; font-variant-numeric: tabular-nums; }
  .date.late { color: var(--danger); }
  .date.today { font-weight: 600; }
  .body { flex: 1 1 14rem; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.1rem 0.5rem; }
  .meta { font-size: 0.78rem; }
  .detail { flex-basis: 100%; font-size: 0.8rem; white-space: pre-wrap; }
  .about { background: none; border: none; padding: 0; cursor: pointer; color: var(--accent); font-size: 0.8rem; text-align: left; }
  .about:hover { text-decoration: underline; }
  .acts { flex: none; display: flex; align-items: center; gap: 0.15rem; }
  .snooze { font-size: 0.78rem; padding: 0.05rem 0.2rem; width: auto; }
  .icon { background: none; border: none; padding: 0 0.25rem; cursor: pointer; color: var(--ink-soft); font-size: 0.85rem; }
  .icon:hover { color: var(--ink); }
  .pick { flex-basis: 100%; display: flex; align-items: center; gap: 0.4rem; padding-left: 2rem; font-size: 0.8rem; }
  .link { background: none; border: none; padding: 0; margin-top: 0.5rem; color: var(--accent); cursor: pointer; font-size: 0.8rem; }
  .done li { opacity: 0.75; }
  .small { font-size: 0.8rem; }
</style>
