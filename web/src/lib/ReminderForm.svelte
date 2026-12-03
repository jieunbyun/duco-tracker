<script lang="ts">
  // A reminder's few words, date and repeat: for a new one or to change one. Used by the ⏰ beside
  // an item (RemindButton) and by the list in Week (ReminderList).
  import { PRESETS, presetKey, quickDates, describeEvery, nextDate, shortDate } from "./reminders.svelte";
  import type { Reminder, ReminderFields, Every } from "./reminders.svelte";
  import { hasLunar } from "./repeat";
  import { today, addDays } from "./dates";
  import { untrack } from "svelte";

  type Props = {
    reminder?: Reminder | null; // to change; none for a new one
    title?: string; // a new one's words to start with (the item's name)
    onsave: (f: ReminderFields) => Promise<void>;
    oncancel: () => void;
    ondelete?: () => void;
  };
  let { reminder = null, title: startTitle = "", onsave, oncancel, ondelete }: Props = $props();

  const r0 = untrack(() => reminder); // the form starts from it, and is yours from then on
  let title = $state(r0?.title ?? untrack(() => startTitle));
  let date = $state(r0?.remind_on ?? addDays(today(), 1));
  let every = $state<Every | null>(r0?.every ?? null);
  let step = $state(r0?.step ?? 1);
  let until = $state(r0?.until ?? "");
  let detail = $state(r0?.detail ?? "");
  let showDetail = $state(!!r0?.detail);
  let preset = $state(presetKey(r0?.every ?? null, r0?.step ?? 1));
  let saving = $state(false);
  let error = $state("");

  function pickPreset(key: string) {
    preset = key;
    if (key === "custom") {
      if (!every || every === "lunar_year") every = "month";
      return;
    }
    const p = PRESETS.find((x) => x.key === key);
    every = p?.every ?? null;
    step = p?.step ?? 1;
  }
  // the dates after the first, to see what the repeat does
  const then = $derived(every && date
    ? (() => {
        const s = { every, step, start_on: date, until: until || null };
        const a = nextDate(s, date);
        const b = a ? nextDate(s, a) : null;
        return [a, b].filter(Boolean).map((d) => shortDate(d!));
      })()
    : []);

  let titleEl = $state<HTMLInputElement | null>(null);
  $effect(() => {
    titleEl?.focus();
    titleEl?.select();
  });

  async function save(e?: Event) {
    e?.preventDefault();
    if (!title.trim()) return void (error = "Say what to remember.");
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) return void (error = "Pick a date.");
    if (every && until && until < date) return void (error = "It stops before it starts.");
    saving = true;
    error = "";
    try {
      await onsave({ title, detail: showDetail ? detail : null, remind_on: date, every, step, until: until || null });
    } catch (err) {
      error = (err as Error).message;
    } finally {
      saving = false;
    }
  }
  function keys(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      oncancel();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form class="rf" onsubmit={save} onkeydown={keys}>
  <input class="title" bind:this={titleEl} bind:value={title} placeholder="What to remember" aria-label="What to remember" />
  <div class="row">
    <input type="date" bind:value={date} aria-label="Remind me on" required />
    <select value={preset} onchange={(e) => pickPreset(e.currentTarget.value)} aria-label="Repeat">
      {#each PRESETS as p (p.key)}<option value={p.key}>{p.label}</option>{/each}
      <option value="custom">Custom…</option>
    </select>
  </div>
  <div class="quick">
    {#each quickDates() as q (q.label)}
      <button type="button" class="chipbtn" class:on={date === q.date} onclick={() => (date = q.date)}>{q.label}</button>
    {/each}
  </div>
  {#if preset === "custom"}
    <div class="row">
      <span>Every</span>
      <input type="number" min="1" max="99" bind:value={step} aria-label="How many" class="n" />
      <select bind:value={every} aria-label="Unit">
        <option value="day">day(s)</option>
        <option value="week">week(s)</option>
        <option value="month">month(s)</option>
        <option value="year">year(s)</option>
        {#if hasLunar}<option value="lunar_year">year, by the lunar date</option>{/if}
      </select>
    </div>
  {/if}
  {#if every}
    <div class="row muted small">
      <span>{describeEvery({ every, step, start_on: date })}{then.length ? `: then ${then.join(", ")}…` : ""}</span>
      <label>until <input type="date" bind:value={until} aria-label="Stop after" /></label>
    </div>
  {/if}
  {#if showDetail}
    <textarea bind:value={detail} rows="2" placeholder="More detail (optional)" aria-label="More detail"></textarea>
  {:else}
    <button type="button" class="link" onclick={() => (showDetail = true)}>+ detail</button>
  {/if}
  {#if error}<p class="error small">{error}</p>{/if}
  <div class="row end">
    {#if ondelete}<button type="button" class="danger-link" onclick={ondelete}>Delete</button>{/if}
    <span class="grow"></span>
    <button type="button" onclick={oncancel}>Cancel</button>
    <button type="submit" class="primary" disabled={saving}>{reminder ? "Save" : "Remind me"}</button>
  </div>
</form>

<style>
  .rf { display: grid; gap: 0.45rem; font-family: var(--font-ui); font-size: 0.85rem; }
  .rf input, .rf select, .rf textarea, .rf button { font-size: 0.85rem; }
  .title { width: 100%; box-sizing: border-box; }
  textarea { width: 100%; box-sizing: border-box; resize: vertical; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
  .row.end { margin-top: 0.15rem; }
  .grow { flex: 1; }
  .n { width: 4rem; }
  .small { font-size: 0.78rem; }
  .quick { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .chipbtn { font-size: 0.75rem !important; padding: 0.1rem 0.5rem; border-radius: 999px; }
  .chipbtn.on { border-color: var(--accent); color: var(--accent); }
  .link, .danger-link { background: none; border: none; padding: 0; cursor: pointer; justify-self: start; }
  .link { color: var(--accent); }
  .danger-link { color: var(--danger); }
</style>
