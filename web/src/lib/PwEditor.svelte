<script lang="ts">
  import { untrack } from "svelte";
  import {
    LANES, NODE_KINDS, GRANT_STAGES, staged, setContributors, fromMonth, saveNode, deleteNode, saveLink, deleteLink, loadRevisions, addRevision,
    setAmbitions,
  } from "./pathways";
  import type { PwNode, PwNodeFields, PwLink, PwRevision, NodeKind, Lane, GrantStage } from "./pathways";
  import type { Project } from "./data";
  import { setProjectDates, saveProject, setMilestoneDates, setProjectName, setMilestoneTitle, deleteProject } from "./data";
  import type { Taxonomy } from "./data";
  import type { GroupProject, Member } from "./group";
  import { LIVE_STATUSES } from "./plan";
  import { fmtDay } from "./dates";
  import GoalThoughts from "./GoalThoughts.svelte";

  type Props = {
    node: PwNode | null; // null = new
    draft?: Partial<PwNodeFields>; // defaults for a new item
    nodes: PwNode[];
    links: PwLink[];
    projects: Project[];
    groupProjects?: GroupProject[]; // members' shared projects (Members tab)
    members?: Member[]; // the group, to name contributors
    contributors?: string[]; // this item's contributors now
    tax?: Taxonomy | null; // Planning's categories, to create the project there too
    ambitions?: { id: string; title: string }[]; // the big goals an item can serve
    served?: string[]; // the ambitions it is ticked for (a new one: those it starts with)
    via?: string[]; // with none ticked: the ambitions its links lead to (what leaving them empty means)
    ambReady?: boolean; // ticks can be saved (0080 is run)
    goalsServe?: boolean; // the ambitions are in Experiments (0081): a goal is ticked for them like the rest
    onsaved: () => void;
    oncancel: () => void;
  };
  let {
    node, draft, nodes, links, projects, groupProjects = [], members = [], contributors = [], tax = null,
    ambitions = [], served = [], via = [], ambReady = false, goalsServe = false, onsaved, oncancel,
  }: Props = $props();

  // "+ Create it in Planning too": a new Planning project from this item, linked to it
  const NEW_PLANNING = "__new__";
  const planningCats = $derived(
    (tax?.areas ?? []).map((a) => ({ area: a, cats: (tax?.categories ?? []).filter((c) => c.area_id === a.id) })) // any category
      .filter((g) => g.cats.length),
  );
  /** A sensible category for the lane: proposals for grants, the lane's own area otherwise. */
  function defaultCategory(kind: string, lane: string): string {
    const cats = tax?.categories ?? [];
    if (kind === "grant") return cats.find((c) => c.code === "RES_PROP")?.id ?? "";
    const areaCode = lane === "teaching" ? "TEA" : lane === "outreach" ? "OUT" : "RES";
    const area = tax?.areas.find((a) => a.code === areaCode);
    return cats.find((c) => c.area_id === area?.id && c.kind === "project" && c.code !== "RES_SUP" && c.code !== "RES_PROP")?.id
      ?? cats.find((c) => c.kind === "project")?.id ?? "";
  }
  let newCategory = $state("");
  const had = untrack(() => contributors);
  let contrib = $state<string[]>([...untrack(() => contributors)]);
  const eligible = $derived(members.filter((m) => m.active || contrib.includes(m.user_id)));

  const n0 = untrack(() => node);
  const d0 = untrack(() => draft) ?? {};
  let f = $state({
    kind: (n0?.kind ?? d0.kind ?? "project") as NodeKind,
    lane: (n0?.lane ?? d0.lane ?? "publications") as Lane,
    title: n0?.title ?? "",
    detail: n0?.detail ?? "",
    status: n0?.status ?? "active",
    potential: n0?.potential ?? d0.potential ?? false,
    project_id: n0?.project_id ?? "",
    start_on: (n0?.start_on ?? d0.start_on ?? "").slice(0, 7), // months, as "YYYY-MM"
    end_on: (n0?.end_on ?? d0.end_on ?? "").slice(0, 7),
    effort_pm: n0?.effort_pm ?? (null as number | null),
    cost: n0?.cost ?? (null as number | null),
    fte: n0?.fte ?? (null as number | null),
    grant_stage: (n0?.grant_stage ?? d0.grant_stage ?? "drafting") as GrantStage,
    hands_on: n0?.hands_on ?? false,
    show_milestones: n0?.show_milestones ?? false,
    group_project_id: n0?.group_project_id ?? "",
    folder_url: n0?.folder_url ?? "",
    ambition_id: n0?.ambition_id ?? d0.ambition_id ?? "",
  });
  const ambitionChoices = $derived(ambitions.filter((a) => a.id !== n0?.id));
  // the ambitions it serves, ticked (a goal is an ambition itself, or, from before, a step towards one)
  const hadAmbs = untrack(() => served);
  let serves = $state<string[]>([...untrack(() => served)]);
  const ambsChanged = $derived(serves.length !== hadAmbs.length || serves.some((a) => !hadAmbs.includes(a)));
  // what can be ticked for its ambitions: everything, once they are in Experiments; before, all but goals
  const tickable = $derived(goalsServe || f.kind !== "goal");
  // projects and grants can each be a Planning project (a grant: one under Proposals)
  const plannable = $derived(f.kind === "project" || f.kind === "grant");
  // an item for one milestone of a Planning project (0077): named and dated by the milestone (as given)
  const ms0 = n0?.milestone_id
    ? untrack(() => projects).find((x) => x.id === n0.project_id)?.milestone.find((m) => m.id === n0.milestone_id)
    : undefined;
  // a linked Planning project lends its current name and dates (a milestone's item, the milestone's name)
  if (ms0) f.title = ms0.title;
  {
    const p = n0?.project_id ? untrack(() => projects).find((x) => x.id === n0.project_id) : undefined;
    if (p && !ms0) {
      f.title = p.name;
      f.start_on = p.start_on?.slice(0, 7) ?? f.start_on;
      f.end_on = p.end_on?.slice(0, 7) ?? f.end_on;
    }
  }
  // the exact dates behind the months shown, kept when a month is left as it is
  const wasStart = ms0 ? (n0?.start_on ?? null) : untrack(() => projects).find((x) => x.id === n0?.project_id)?.start_on ?? n0?.start_on ?? null;
  const wasEnd = ms0 ? (n0?.end_on ?? null) : untrack(() => projects).find((x) => x.id === n0?.project_id)?.end_on ?? n0?.end_on ?? null;
  const linkedProject = $derived(plannable && f.project_id ? projects.find((x) => x.id === f.project_id) ?? null : null);
  let reason = $state("");
  let busy = $state(false);
  let error = $state("");
  let revisions = $state<PwRevision[]>([]);
  if (n0?.kind === "goal") loadRevisions(n0.id).then((r) => (revisions = r)).catch(() => {});

  const dated = true; // goals too: without dates a goal sits in the goals column
  const reworded = $derived(!!n0 && n0.kind === "goal" && (f.title.trim() !== n0.title || (f.detail.trim() || null) !== n0.detail));
  const projectOptions = $derived(
    projects.filter((p) => LIVE_STATUSES.has(p.status) || p.id === n0?.project_id), // in Planning's order
  );
  const title = (id: string) => nodes.find((x) => x.id === id)?.title ?? "?";
  const mine = $derived(n0 ? links.filter((l) => l.from_id === n0.id || l.to_id === n0.id) : []);

  // a linked Planning project lends its dates when they are empty
  // linking a Planning project takes its name and dates (and keeps them in step from then on)
  function onProject() {
    if (f.project_id === NEW_PLANNING) {
      if (!newCategory) newCategory = defaultCategory(f.kind, f.lane);
      return;
    }
    const p = projects.find((x) => x.id === f.project_id);
    if (!p) return;
    f.title = p.name;
    if (p.start_on) f.start_on = p.start_on.slice(0, 7);
    if (p.end_on) f.end_on = p.end_on.slice(0, 7);
    f.potential = false;
  }

  const n = (v: number | null) => (v === null || Number.isNaN(v) ? null : v);
  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!f.title.trim()) return (error = "Give it a title.");
    if (f.start_on && f.end_on && f.end_on < f.start_on) return (error = "It ends before it starts.");
    if (tickable && ambsChanged && !ambReady) {
      return (error = "Ticking its ambitions needs web/db/0080_pw_node_ambition.sql run first, in the Supabase SQL editor.");
    }
    busy = true;
    error = "";
    const p = linkedProject;
    const startOn = fromMonth(f.start_on, false, p && !ms0 ? p.start_on : wasStart);
    const endOn = fromMonth(f.end_on, true, p && !ms0 ? p.end_on : wasEnd);
    try {
      // create the Planning project first, so the item can link to it
      if (f.project_id === NEW_PLANNING) {
        if (!newCategory) throw new Error("Choose the Planning category for the new project.");
        f.project_id = await saveProject(null, {
          name: f.title.trim(), category_id: newCategory, status: "active", // planned or active from its dates
          start_on: startOn, end_on: endOn, planned_hours: null, is_important: false,
          notes: f.detail.trim() || null, folder_url: f.folder_url.trim() || null,
        });
        f.potential = false;
      }
      const fields: Partial<PwNodeFields> = {
        kind: f.kind, lane: f.lane, title: f.title.trim(), detail: f.detail.trim() || null, status: f.status as PwNode["status"],
        potential: f.kind === "project" ? f.potential : false,
        project_id: plannable ? f.project_id || null : null,
        reading_id: null,
        start_on: dated ? startOn : null, end_on: dated ? endOn : null,
        effort_pm: f.kind === "project" ? n(f.effort_pm) : null,
        cost: plannable ? n(f.cost) : null,
        fte: f.kind === "person" ? n(f.fte) : null,
        grant_stage: staged(f.kind) ? f.grant_stage : null,
        hands_on: f.kind === "project" ? f.hands_on : false,
        show_milestones: plannable && !!f.project_id ? f.show_milestones : false,
        folder_url: f.folder_url.trim() || null,
        ...(groupProjects.length || n0?.group_project_id ? { group_project_id: f.kind === "project" ? f.group_project_id || null : null } : {}),
      };
      if (!n0) Object.assign(fields, { lane_row: d0.lane_row ?? 0 });
      // a goal's step towards an ambition, sent only when it changes (so the rest saves before 0075 is run)
      if (!goalsServe && f.kind === "goal" && (f.ambition_id || null) !== (n0?.ambition_id ?? null)) fields.ambition_id = f.ambition_id || null;
      if (reworded && n0) await addRevision(n0.id, n0.title, n0.detail, reason.trim() || null);
      // a linked project keeps the Planning project's dates in step
      if (p && !ms0 && (startOn !== p.start_on || endOn !== p.end_on)) {
        await setProjectDates(p.id, startOn, endOn);
      }
      // renamed here, renamed in Planning too
      if (p && !ms0 && f.title.trim() !== p.name) await setProjectName(p.id, f.title.trim());
      if (ms0 && f.title.trim() !== ms0.title) await setMilestoneTitle(ms0.id, f.title.trim());
      // and a milestone's item, the milestone's
      if (ms0 && (startOn !== wasStart || endOn !== wasEnd)) await setMilestoneDates(ms0.id, { start_on: startOn, due_on: endOn });
      const id = await saveNode(n0?.id ?? null, fields);
      if (tickable && ambsChanged) await setAmbitions(id, serves, hadAmbs);
      if (members.length) await setContributors(id, contrib, had);
      onsaved();
    } catch (e) {
      const msg = (e as Error).message;
      error = /pw_node_ambition/.test(msg) ? "Ticking its ambitions needs web/db/0080_pw_node_ambition.sql run first, in the Supabase SQL editor."
        : /ambition_id/.test(msg) ? "Ambitions need web/db/0075_pw_ambition.sql run first, in the Supabase SQL editor." : msg;
    } finally {
      busy = false;
    }
  }

  async function remove() {
    // a Planning project's item: the project goes from everywhere (Planning, the map, its milestones);
    // a milestone's item only leaves the map; any other item is deleted with its links
    const wholeProject = !!n0?.project_id && !n0?.milestone_id;
    const ask = wholeProject
      ? `Delete the project “${n0?.title}” and its milestones, from Pathways and Planning? Logged time stays, without the project.`
      : n0?.project_id
        ? `Take “${n0?.title}” off the map? The milestone stays in Planning, as it is; only this item and its links on the map go.`
        : `Delete “${n0?.title}” and its links?`;
    if (!n0 || !confirm(ask)) return;
    busy = true;
    try {
      if (wholeProject) await deleteProject(n0.project_id!);
      else await deleteNode(n0.id);
      onsaved();
    } catch (e) {
      error = (e as Error).message;
      busy = false;
    }
  }

  // ---- links ----------------------------------------------------------------------
  let linkTo = $state("");
  async function addLink() {
    if (!n0 || !linkTo) return;
    try {
      await saveLink(n0.id, linkTo);
      linkTo = "";
      onsaved();
    } catch (e) {
      error = (e as Error).message;
    }
  }
  async function unlink(l: PwLink) {
    try { await deleteLink(l.id); onsaved(); } catch (e) { error = (e as Error).message; }
  }
</script>

{#snippet newInPlanning()}
  <label class="wide new-planning">Planning category for the new project
    <select bind:value={newCategory}>
      <option value="">choose…</option>
      {#each planningCats as g (g.area.id)}
        <optgroup label={g.area.label}>{#each g.cats as c (c.id)}<option value={c.id}>{c.label}</option>{/each}</optgroup>
      {/each}
    </select>
    <span class="hint">Created on saving, with this item's name, dates, description and folder, and linked to it.</span>
  </label>
{/snippet}

<form class="pw-form" onsubmit={save}>
  <label>Kind
    <select bind:value={f.kind} disabled={!!n0}>
      {#each NODE_KINDS as k (k.key)}<option value={k.key}>{k.label}</option>{/each}
    </select>
  </label>
  <label>Lane
    <select bind:value={f.lane}>{#each LANES as l (l.key)}<option value={l.key}>{l.label}</option>{/each}</select>
  </label>
  <label>Status
    <select bind:value={f.status}>
      <option value="active">active</option><option value="done">done</option><option value="retired">retired</option>
    </select>
  </label>

  <label class="wide">{f.kind === "person" ? "Name and role" : "Title"}
    <input bind:value={f.title} required />
    {#if linkedProject}<span class="synced">{ms0 ? "The milestone's" : "The Planning project's"} name: renaming it here renames it in Planning too, and its dates stay in step.</span>{/if}
  </label>
  {#if f.kind === "goal" && !goalsServe}
    {#if n0?.ambition_id && ambitionChoices.length}
      <!-- from before: a goal that steps towards an ambition; clear it to make it an ambition of its own -->
      <label class="wide">Ambition
        <select bind:value={f.ambition_id}>
          <option value="">— none: it is an ambition itself —</option>
          {#each ambitionChoices as a (a.id)}<option value={a.id}>A step towards “{a.title}”</option>{/each}
        </select>
      </label>
    {:else}
      <p class="hint wide">An ambition: one of your few big ones. Tick what serves it in the <em>Ambitions</em> view; the description can say what achieving it looks like.</p>
    {/if}
  {:else if ambitions.length}
    <fieldset class="wide contrib">
      <legend>Serves the ambitions{!serves.length && via.length ? ` — none ticked: through its links, “${via.join("”, “")}”` : ""}</legend>
      {#each ambitionChoices as a (a.id)}
        <label class="check"><input type="checkbox" value={a.id} bind:group={serves} /> {a.title}</label>
      {/each}
    </fieldset>
  {/if}
  <label class="wide">OneDrive folder (link)
    <input type="url" bind:value={f.folder_url} placeholder={linkedProject?.folder_url ? "the Planning project's folder" : "https://…sharepoint.com/…"} />
  </label>
  <label class="wide">{f.kind === "person" ? "Original strengths, and the legacy they will leave" : "Description"}
    <textarea rows="3" bind:value={f.detail}></textarea>
  </label>

  {#if reworded}
    <label class="wide reason">Why the change? (kept in the goal's history)
      <input bind:value={reason} placeholder="e.g. narrowed after the funding call" />
    </label>
  {/if}

  {#if ms0}
    <p class="synced wide">◆ A milestone of “{linkedProject?.name}” in Planning: its name and dates come from there, and renaming or moving it here changes it there.</p>
  {/if}
  {#if f.kind === "project" && !ms0}
    <label class="wide">Planning project (if it exists)
      <select bind:value={f.project_id} onchange={onProject}>
        <option value="">— none: a potential project —</option>
        <option value={NEW_PLANNING}>+ Create it in Planning too</option>
        {#each projectOptions as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>
    {#if f.project_id === NEW_PLANNING}{@render newInPlanning()}{/if}
  {/if}
  {#if f.kind === "project"}
    <label class="check wide"><input type="checkbox" bind:checked={f.hands_on} /> Hands-on — my own research time goes into it substantially</label>
    {#if f.project_id && f.project_id !== NEW_PLANNING && !ms0}
      <label class="check wide"><input type="checkbox" bind:checked={f.show_milestones} />
        Show its milestones on the map ({linkedProject?.milestone.length ?? 0}, from Planning)</label>
    {/if}
    {#if groupProjects.length}
      <label class="wide">A member's project (Members tab)
        <select bind:value={f.group_project_id}>
          <option value="">— none —</option>
          {#each groupProjects as g (g.id)}<option value={g.id}>{g.title}</option>{/each}
        </select>
      </label>
    {/if}
    {#if !f.project_id || f.project_id === NEW_PLANNING}
      <label class="check"><input type="checkbox" bind:checked={f.potential} /> Potential (not started){f.project_id === NEW_PLANNING ? " — “planned” in Planning" : ""}</label>
    {/if}
    <label>Effort (person-months) <input type="number" min="0" step="0.5" bind:value={f.effort_pm} /></label>
    <label>Cost <input type="number" min="0" step="100" bind:value={f.cost} /></label>
  {/if}
  {#if f.kind === "grant" && !ms0}
    <label class="wide">Planning project (if you track the writing there)
      <select bind:value={f.project_id} onchange={onProject}>
        <option value="">— none —</option>
        <option value={NEW_PLANNING}>+ Create it in Planning too</option>
        {#each projectOptions as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
      </select>
    </label>
    {#if f.project_id === NEW_PLANNING}{@render newInPlanning()}{/if}
    <label>Stage
      <select bind:value={f.grant_stage}>{#each GRANT_STAGES as s (s)}<option value={s}>{s}</option>{/each}</select>
    </label>
    <label>Amount sought (optional) <input type="number" min="0" step="1000" bind:value={f.cost} /></label>
    <p class="hint wide">Link it to what it would fund — projects, people, goals. They read “funding pending” until it is awarded.</p>
  {/if}
  {#if f.kind === "award"}
    <label>Stage
      <select bind:value={f.grant_stage}>{#each GRANT_STAGES as s (s)}<option value={s}>{s}</option>{/each}</select>
    </label>
  {/if}
  {#if f.kind === "person"}
    <label>Share of time (0–1) <input type="number" min="0" max="1" step="0.05" bind:value={f.fte} /></label>
  {/if}
  {#if dated}
    <label>{staged(f.kind) ? "Writing from" : f.kind === "goal" ? "From (optional)" : "From"} <input type="month" bind:value={f.start_on} /></label>
    <label>{staged(f.kind) ? "Deadline" : f.kind === "goal" ? "By (optional)" : "To"} <input type="month" bind:value={f.end_on} min={f.start_on || undefined} /></label>
    {#if f.kind === "goal"}
      <p class="hint wide">Without dates the goal sits in the goals column at the horizon; with them it sits on the timeline. You can also drag it between the two.</p>
    {/if}
  {/if}

  {#if eligible.length && f.kind !== "goal"}
    <fieldset class="wide contrib">
      <legend>Contributors — they see this item, and the goals it leads to, on their own chart</legend>
      {#each eligible as m (m.user_id)}
        <label class="check"><input type="checkbox" value={m.user_id} bind:group={contrib} /> {m.role === "supervisor" ? `${m.display_name} (you)` : m.display_name}</label>
      {/each}
    </fieldset>
  {/if}

  {#if n0}
    <div class="wide links">
      <h3>Links</h3>
      {#each mine as l (l.id)}
        <div class="link-row">
          {#if l.from_id === n0.id}
            <span class="muted">this →</span> <strong>{title(l.to_id)}</strong>
          {:else}
            <strong>{title(l.from_id)}</strong> <span class="muted">→ this</span>
          {/if}
          <button type="button" class="mini danger" aria-label="Remove link" onclick={() => unlink(l)}>✕</button>
        </div>
      {:else}
        <p class="muted small">No links yet — drag from an item's ○ to another, or add one here.</p>
      {/each}
      <div class="link-add">
        <span class="muted">this →</span>
        <select bind:value={linkTo} aria-label="Link to">
          <option value="">choose an item…</option>
          {#each LANES as lane (lane.key)}
            <optgroup label={lane.label}>
              {#each nodes.filter((x) => x.lane === lane.key && x.id !== n0.id) as x (x.id)}<option value={x.id}>{x.title}</option>{/each}
            </optgroup>
          {/each}
        </select>
        <button type="button" class="mini" disabled={!linkTo} onclick={addLink}>Link</button>
      </div>
    </div>
  {/if}

  {#if n0?.kind === "goal"}
    <div class="wide"><GoalThoughts nodeId={n0.id} /></div>
  {/if}

  {#if revisions.length}
    <details class="wide history">
      <summary class="muted">Earlier wording ({revisions.length})</summary>
      {#each revisions as r (r.id)}
        <div class="rev">
          <span class="muted small">until {fmtDay(r.changed_at.slice(0, 10))}{r.reason ? ` — ${r.reason}` : ""}</span>
          <p>{r.old_title}{r.old_detail ? ` — ${r.old_detail}` : ""}</p>
        </div>
      {/each}
    </details>
  {/if}

  {#if error}<p class="error wide">{error}</p>{/if}
  <div class="actions wide">
    <button class="primary" type="submit" disabled={busy}>{n0 ? "Save" : "Add"}</button>
    <button type="button" onclick={oncancel} disabled={busy}>Cancel</button>
    {#if n0}<button type="button" class="danger push" onclick={remove} disabled={busy}
                    title={n0.milestone_id ? "Off the map only: the milestone stays in Planning" : n0.project_id ? "Delete the project, from Pathways and Planning" : "Delete this item from the map"}>{n0.milestone_id ? "Take off the map" : n0.project_id ? "Delete project" : "Delete"}</button>{/if}
  </div>
</form>

<style>
  .pw-form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.65rem 1rem; font-family: var(--font-ui); }
  label { display: grid; gap: 0.25rem; font-size: 0.82rem; color: var(--ink-soft); }
  .wide { grid-column: 1 / -1; }
  .check { display: flex; align-items: center; gap: 0.45rem; align-self: end; padding-bottom: 0.5rem; color: var(--ink); }
  .check input { width: auto; }
  .reason { color: var(--accent); }
  .synced { font-size: 0.75rem; color: var(--accent); }
  .contrib { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; border: 1px solid var(--rule); border-radius: var(--radius); padding: 0.4rem 0.7rem; }
  .contrib legend { font-size: 0.8rem; color: var(--ink-soft); padding: 0 0.3rem; }
  .new-planning select { width: auto; }
  .hint { font-size: 0.78rem; color: var(--ink-soft); margin: -0.3rem 0 0; }
  .links h3 { font-size: 0.9rem; margin: 0 0 0.3rem; }
  .link-row, .link-add { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; font-size: 0.85rem; padding: 0.15rem 0; }
  .link-add select { width: auto; font-size: 0.8rem; padding: 0.2rem 0.3rem; }
  .link-add { margin-top: 0.3rem; }
  .mini { font-size: 0.75rem; padding: 0.15rem 0.5rem; }
  .small { font-size: 0.8rem; margin: 0; }
  .history summary { cursor: pointer; font-size: 0.85rem; }
  .rev p { margin: 0.1rem 0 0.4rem; font-size: 0.88rem; }
  .actions { display: flex; gap: 0.5rem; }
  .danger { color: var(--danger); }
  .push { margin-left: auto; }
  @media (max-width: 40rem) { .pw-form { grid-template-columns: 1fr; } }
</style>
