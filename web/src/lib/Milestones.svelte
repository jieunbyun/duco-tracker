<script lang="ts">
  import { MILESTONE_STATUSES, saveMilestone, deleteMilestone, setMilestoneStatus, saveMilestoneOrder, fmtHours } from "./data";
  import Sortable from "./Sortable.svelte";
  import type { Milestone, Project } from "./data";
  import { fmtDay } from "./dates";
  import { plannedOf } from "./horizon";
  import { milestoneDates } from "./plan";
  import type { DateSource } from "./plan";
  import { onMilestone, planningHash, NOWHERE } from "./failures";
  import type { Board } from "./failures";
  import FailureList from "./FailureList.svelte";
  import RemindButton from "./RemindButton.svelte";

  type Props = {
    project: Project; actualByMilestone: Map<string, number>; onchange: () => void;
    privateShared?: Map<string, boolean>; // shared milestone id → whether it is private (only you)
    target?: string | null; // a milestone just gone to from Week or Failures, lit up for a moment
    board?: Board | null; // Failures, to show on the milestones they are on
    onediting?: (open: boolean) => void; // a milestone's form is open (so the project's Delete can step aside)
  };
  let { project, actualByMilestone, onchange, privateShared = new Map(), target = null, board = null, onediting }: Props = $props();
  const failuresOn = (m: Milestone) => board?.items.filter((f) => onMilestone(f, m, m.group_milestone_id)) ?? [];

  // Which row is open for editing: a milestone id, "new", or nothing.
  let editing = $state<string | null>(null);
  let draft = $state(blank());
  let busy = $state(false);
  $effect(() => {
    if (editing === null) return;
    onediting?.(true);
    return () => onediting?.(false);
  });
  let error = $state("");

  function blank() {
    return { title: "", status: "active", start_on: "", due_on: "", planned: null as number | null, hard_deadline: false, notes: "", after: [] as string[] };
  }

  function open(m: Milestone | null) {
    error = "";
    editing = m?.id ?? "new";
    draft = m
      ? { title: m.title, status: m.status, start_on: m.start_on ?? "", due_on: m.due_on ?? "",
          planned: m.planned_hours, hard_deadline: m.hard_deadline, notes: m.notes ?? "", after: m.after_ids.filter((id) => project.milestone.some((x) => x.id === id)) }
      : blank();
  }

  async function save(event: SubmitEvent, m: Milestone | null) {
    event.preventDefault();
    if (draft.start_on && draft.due_on && draft.due_on < draft.start_on) return (error = "The due date is before the start date.");
    const before = project.milestone.find((x) => draft.after.includes(x.id) && x.due_on && draft.due_on && x.due_on > draft.due_on);
    if (before) return (error = `It is due before “${before.title}”, which it comes after.`);
    busy = true;
    error = "";
    try {
      await saveMilestone(m?.id ?? null, {
        project_id: project.id,
        title: draft.title.trim(),
        status: draft.status,
        start_on: draft.start_on || null,
        due_on: draft.due_on || null,
        planned_hours: draft.planned === null || Number.isNaN(draft.planned) ? null : draft.planned,
        hard_deadline: draft.hard_deadline,
        sort_order: m?.sort_order ?? (project.milestone.length + 1) * 10,
        notes: draft.notes.trim() || null,
        // only sent when there is something to say, so saving works before 0032 is run
        ...(draft.after.length || m?.after_ids.length ? { after_ids: draft.after } : {}),
      });
      editing = null;
      onchange();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  // In a project that stands for a shared project, every milestone is on the shared
  // project too: one of its public ones, or a private one of yours (one added here goes
  // over as private). Edits here reach it there; it comes after its own kind only.
  const linked = $derived(!!project.group_project_id);
  const fromShared = (m: Milestone | null) => !!m?.group_milestone_id;
  /** Private (only you) on the shared project: those added here, and your 🔒 ones there. */
  const isPrivate = (m: Milestone | null) => !m?.group_milestone_id || (privateShared.get(m.group_milestone_id) ?? true);

  async function remove(m: Milestone) {
    if (!confirm(`Delete milestone “${m.title}”? Logged time stays on the project.`)) return;
    busy = true;
    try {
      await deleteMilestone(m.id);
      editing = null;
      onchange();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  // drag the ⠿ handle to put them in order
  async function reorder(ids: string[]) {
    error = "";
    try {
      await saveMilestoneOrder(ids, new Map(project.milestone.map((m) => [m.id, m.sort_order])));
      onchange();
    } catch (e) {
      error = (e as Error).message;
    }
  }

  async function setDone(m: Milestone, done: boolean) {
    error = "";
    try {
      await setMilestoneStatus(m.id, done ? "done" : "active");
      onchange();
    } catch (e) {
      error = (e as Error).message;
    }
  }

  // the milestones this one can come after: any other, except those that (in turn) come after it
  function laterThan(id: string): Set<string> {
    const out = new Set<string>();
    const walk = (x: string) => {
      for (const n of project.milestone) if (n.after_ids.includes(x) && !out.has(n.id)) { out.add(n.id); walk(n.id); }
    };
    walk(id);
    return out;
  }
  const candidates = (m: Milestone | null) => {
    const later = m ? laterThan(m.id) : new Set<string>();
    return project.milestone.filter((x) => x.id !== m?.id && !later.has(x.id) && (x.status !== "dropped" || draft.after.includes(x.id))
      && (!linked || isPrivate(x) === isPrivate(m)));
  };
  const titleOf = (id: string) => project.milestone.find((x) => x.id === id)?.title ?? "";
  const why = (from: DateSource, m: Milestone, end: "start" | "due") =>
    from === "after"
      ? end === "start"
        ? `when ${m.after_ids.map(titleOf).filter(Boolean).join(", ")} ${m.after_ids.length > 1 ? "are" : "is"} due`
        : "when the next milestone starts"
      : from === "project" ? `the project's ${end === "start" ? "start" : "end"}` : "";

  const plannedSum = $derived(project.milestone.reduce((s, m) => s + (m.planned_hours ?? 0), 0));
</script>

{#snippet form(m: Milestone | null)}
  <form class="ms-form" onsubmit={(e) => save(e, m)}>
    {#if linked}
      <p class="wide shared-note">
        {#if isPrivate(m)}🔒 Also on the shared project, private: only you see it there.
        {:else}⇄ A public milestone of the shared project: changes here change it there, for everyone on the project.{/if}
        Planned hours are your hours on it there (only you see them); ticking it done ticks it there too.
        It comes after {isPrivate(m) ? "your private" : "public"} milestones only.</p>
    {/if}
    <label class="wide">Title <input bind:value={draft.title} required /></label>
    <label>
      Status
      <select bind:value={draft.status}>
        {#each MILESTONE_STATUSES as s (s)}<option value={s}>{s}</option>{/each}
      </select>
    </label>
    <label>Start <input type="date" bind:value={draft.start_on} /></label>
    <label>Due <input type="date" bind:value={draft.due_on} min={draft.start_on || undefined} /></label>
    <label>Planned hours <input type="number" min="0" step="0.5" bind:value={draft.planned} /></label>
    <label class="check"><input type="checkbox" bind:checked={draft.hard_deadline} /> Hard deadline</label>
    {#if candidates(m).length}
      <fieldset class="wide after">
        <legend>Comes after <span class="hint">— with no start date, it starts when the last of these is due</span></legend>
        {#each candidates(m) as x (x.id)}
          <label class="check"><input type="checkbox" value={x.id} bind:group={draft.after} /> {x.title}</label>
        {/each}
      </fieldset>
    {/if}
    <label class="wide">Notes <textarea rows="2" bind:value={draft.notes}></textarea></label>
    {#if m && board}
      <div class="wide">
        <FailureList {board} items={failuresOn(m)} here={planningHash(project.id, m.id)}
                     attach={{ ...NOWHERE, project_id: project.id, milestone_id: m.id }} />
      </div>
    {/if}
    {#if error}<p class="error wide">{error}</p>{/if}
    <div class="actions wide">
      <button class="primary" type="submit" disabled={busy || !draft.title.trim()}>{m ? "Save" : "Add milestone"}</button>
      <button type="button" onclick={() => (editing = null)} disabled={busy}>Cancel</button>
      <!-- a public shared one is deleted on the shared project; a private one, in either place -->
      {#if m && !(fromShared(m) && !isPrivate(m))}<button type="button" class="danger" onclick={() => remove(m)} disabled={busy}>Delete</button>{/if}
    </div>
  </form>
{/snippet}

<div class="milestones">
  <div class="head">
    <h3>Milestones</h3>
    {#if plannedOf(project).fromMilestones}
      <span class="muted">
        {fmtHours(plannedSum)} across the milestones — used as the project's plan{plannedOf(project).complete ? "" : " (some milestones have no hours yet)"}
      </span>
    {:else if plannedSum > 0}
      <span class="muted">
        {fmtHours(plannedSum)}{project.planned_hours !== null ? ` of ${fmtHours(project.planned_hours)}` : ""} assigned so far;
        give every milestone hours to use their total as the plan
      </span>
    {/if}
  </div>

  {#if project.milestone.length}
    {#snippet line(m: Milestone)}
          {#if editing === m.id}
            {@render form(m)}
          {:else}
            {@const actual = actualByMilestone.get(m.id) ?? 0}
            {@const d = milestoneDates(project, m)}
            {@const tried = failuresOn(m).length}
            <div class="ms-line" id={`ms-${m.id}`} class:complete={m.status === "done"} class:target={m.id === target}>
            <button class="ms-row" onclick={() => open(m)}>
              <span class="title">
                {#if linked}<span class="shared" title={isPrivate(m) ? "On the shared project, private: only you see it" : "A public milestone of the shared project"}>{isPrivate(m) ? "🔒" : "⇄"}</span>{/if}
                {m.title}
                {#if m.hard_deadline}<small class="hard">hard deadline</small>{/if}
                {#if tried}<small class="after-of">{tried} {tried === 1 ? "hypothesis" : "hypotheses"}</small>{/if}
                {#if m.after_ids.some(titleOf)}<small class="after-of">after {m.after_ids.map(titleOf).filter(Boolean).join(", ")}</small>{/if}
              </span>
              <span class="chip status-{m.status}">{m.status}</span>
              <span class="dates muted">
                <!-- dates it does not set itself are implied (in italics), and say where from -->
                <span class:implied={d.startFrom !== "own"} title={why(d.startFrom, m, "start")}>{d.start ? fmtDay(d.start) : "…"}</span>
                –
                <span class:implied={d.dueFrom !== "own"} title={why(d.dueFrom, m, "due")}>{d.due ? fmtDay(d.due) : "…"}</span>
              </span>
              <span class="hours">
                <strong>{fmtHours(actual)}</strong>
                {#if m.planned_hours !== null}<span class="muted"> of {fmtHours(m.planned_hours)}</span>{/if}
              </span>
            </button>
            <RemindButton about={{ kind: "milestone", id: m.id, label: `${project.name} › ${m.title}`, href: `#/planning?m=${m.id}` }} />
            <input type="checkbox" class="done-tick" checked={m.status === "done"}
                   title={m.status === "done" ? "Done — untick to reopen" : "Mark the milestone done"}
                   aria-label={`${m.title} done`}
                   onchange={(ev) => setDone(m, (ev.target as HTMLInputElement).checked)} />
            </div>
          {/if}
    {/snippet}
    <Sortable items={project.milestone} row={line} onreorder={reorder} disabled={editing !== null || busy} />
  {:else}
    <p class="muted empty">No milestones yet.</p>
  {/if}

  {#if editing === "new"}
    {@render form(null)}
  {:else}
    <button class="add" onclick={() => open(null)}>+ Milestone</button>
  {/if}
</div>

<style>
  .milestones { margin-top: 1.25rem; font-family: var(--font-ui); }
  .head { display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap; }
  .head .muted { font-size: 0.8rem; }
  h3 { font-size: 0.95rem; margin: 0 0 0.4rem; }
  .ms-row {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr auto 13rem 8rem;
    gap: 0.75rem;
    align-items: center;
    text-align: left;
    background: none;
    border: none;
    padding: 0.45rem 0.4rem;
    font-size: 0.88rem;
  }
  .ms-row:hover { background: var(--paper); }
  .ms-line { display: flex; align-items: center; gap: 0.5rem; border-radius: var(--radius); }
  .ms-line.target { animation: lit 3s ease-out; }
  @keyframes lit { from, 40% { background: color-mix(in srgb, var(--accent) 22%, transparent); } to { background: transparent; } }
  .ms-line .ms-row { flex: 1; min-width: 0; }
  .done-tick { width: auto; flex: none; margin-right: 0.4rem; }
  .ms-line.complete .title { text-decoration: line-through; color: var(--ink-soft); }
  .title small.hard { margin-left: 0.4rem; color: var(--danger); font-size: 0.72rem; }
  .dates { font-size: 0.8rem; }
  .implied { font-style: italic; opacity: 0.8; }
  .title small.after-of { margin-left: 0.4rem; color: var(--ink-soft); font-size: 0.72rem; }
  .after { border: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; }
  .after legend { font-size: 0.8rem; color: var(--ink-soft); padding: 0; margin-bottom: 0.2rem; }
  .after .check { padding-bottom: 0; }
  .hint { font-size: 0.75rem; }
  .shared { font-size: 0.8rem; color: var(--ink-soft); margin-right: 0.2rem; }
  .shared-note { margin: 0; font-size: 0.78rem; color: var(--ink-soft); }
  .hours { text-align: right; font-variant-numeric: tabular-nums; }
  .empty { font-size: 0.85rem; margin: 0.2rem 0 0.5rem; }
  .add { margin-top: 0.5rem; font-size: 0.85rem; }
  .ms-form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: 0.6rem 0.9rem;
    background: var(--paper);
    border: 1px solid var(--rule);
    border-radius: var(--radius);
    padding: 0.8rem;
    margin: 0.4rem 0;
  }
  label { display: grid; gap: 0.2rem; font-size: 0.8rem; color: var(--ink-soft); }
  .wide { grid-column: 1 / -1; }
  .check { display: flex; align-items: center; gap: 0.45rem; align-self: end; padding-bottom: 0.5rem; color: var(--ink); }
  .check input { width: auto; }
  .actions { display: flex; gap: 0.5rem; }
  .danger { margin-left: auto; color: var(--danger); }
  @media (max-width: 40rem) {
    .ms-row { grid-template-columns: 1fr auto; }
    .dates { grid-column: 1; }
  }
</style>
