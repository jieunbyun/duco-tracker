<script lang="ts">
  import { untrack } from "svelte";
  import { TICKED_STATUSES, saveProject, deleteProject } from "./data";
  import type { Category, Project } from "./data";
  import { plannedOf } from "./horizon";
  import { LIVE_STATUSES } from "./plan";
  import { putOnMap, takeOffMap } from "./pathways";
  import type { Lane } from "./pathways";
  import { fmtHours } from "./data";

  type Props = {
    project: Project | null; // null = new project
    categories: { category: Category; areaLabel: string }[];
    categoryId: string;
    shared?: { id: string; title: string; taken: boolean }[]; // shared projects it can stand for (taken: by another of yours)
    onsaved: () => void;
    oncancel: () => void;
    hideDelete?: boolean; // one of its milestones is open, with its own Delete: only that one in sight
    onMap?: boolean; // it has an item of its own on Pathways
    laneOf?: (categoryId: string) => Lane; // where it goes on the map, if ticked onto it
  };
  let { project, categories, categoryId, shared = [], onsaved, oncancel, hideDelete = false, onMap = false, laneOf }: Props = $props();

  // A local draft, copied once when the editor opens: nothing reaches the
  // database until Save, and a reload behind it does not overwrite typing.
  const initial = untrack(() => project);
  let name = $state(initial?.name ?? "");
  let category_id = $state(initial?.category_id ?? untrack(() => categoryId));
  // only dormant, done or dropped is ticked (one at most); with none it is live, and its dates say
  // whether it is planned (before its start) or active. Paused, from before 0088, is dormant.
  const was = initial?.status === "paused" ? "dormant" : initial?.status;
  let ticked = $state<string>(was && !LIVE_STATUSES.has(was) ? was : "");
  const TICK_HINT: Record<string, string> = {
    dormant: "Resting, not done: listed under Dormant projects to revisit",
    done: "Finished",
    dropped: "Given up",
  };
  let start_on = $state(initial?.start_on ?? "");
  let end_on = $state(initial?.end_on ?? "");
  let planned = $state<number | null>(initial?.planned_hours ?? null);
  let is_important = $state(initial?.is_important ?? false);
  let notes = $state(initial?.notes ?? "");
  let folder = $state(initial?.folder_url ?? "");
  let groupProject = $state(initial?.group_project_id ?? "");
  const wasOnMap = untrack(() => onMap);
  let pathways = $state(wasOnMap);
  let busy = $state(false);
  let error = $state("");

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (start_on && end_on && end_on < start_on) return (error = "The end date is before the start date.");
    busy = true;
    error = "";
    try {
      if (pathways !== wasOnMap && !pathways && project
          && !confirm(`Take “${project.name}” off Pathways? It stays in Planning; only its item on the map goes, with its links and ticks there.`)) {
        busy = false;
        return;
      }
      const id = await saveProject(project?.id ?? null, {
        name: name.trim(),
        category_id,
        status: ticked || "active",
        start_on: start_on || null,
        end_on: end_on || null,
        planned_hours: planned === null || Number.isNaN(planned) ? null : planned,
        is_important,
        notes: notes.trim() || null,
        folder_url: folder.trim() || null,
        // only sent when there is something to say, so saving works before 0040 is run
        ...(groupProject || initial?.group_project_id ? { group_project_id: groupProject || null } : {}),
      });
      if (pathways && !wasOnMap && laneOf) {
        await putOnMap({ id, name: name.trim(), start_on: start_on || null, end_on: end_on || null, folder_url: folder.trim() || null }, laneOf(category_id));
      } else if (!pathways && wasOnMap) await takeOffMap(id);
      onsaved();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!project) return;
    if (!confirm(`Delete “${project.name}” and its milestones, from Planning and Pathways? Logged time stays, without the project.`)) return;
    busy = true;
    try {
      await deleteProject(project.id);
      onsaved();
    } catch (e) {
      error = (e as Error).message;
      busy = false;
    }
  }
</script>

<form class="editor" onsubmit={save}>
  <label class="wide">Name <input bind:value={name} required /></label>
  <label>
    Category
    <select bind:value={category_id}>
      {#each categories as c (c.category.id)}
        <option value={c.category.id}>{c.areaLabel} · {c.category.label}</option>
      {/each}
    </select>
  </label>
  <fieldset class="ticks">
    <legend>Status <span class="hint">— none ticked: planned until its start date, then active</span></legend>
    {#each TICKED_STATUSES as s (s)}
      <label class="check" title={TICK_HINT[s]}>
        <input type="checkbox" checked={ticked === s} onchange={(ev) => (ticked = (ev.target as HTMLInputElement).checked ? s : "")} />
        {s === "dormant" ? "☾ dormant" : s}
      </label>
    {/each}
  </fieldset>
  <label>Start <input type="date" bind:value={start_on} /></label>
  <label>End <input type="date" bind:value={end_on} min={start_on || undefined} /></label>
  <label>
    Planned hours <input type="number" min="0" step="0.5" bind:value={planned} />
    {#if project && plannedOf(project).fromMilestones}
      <span class="override">
        Using the milestones' total, {fmtHours(plannedOf(project).hours ?? 0)}{plannedOf(project).complete
          ? "; a figure here applies only if a milestone loses its hours."
          : " (only the milestones that have hours); enter a figure here to use it instead."}
      </span>
    {/if}
  </label>
  <label class="check"><input type="checkbox" bind:checked={is_important} /> Important</label>
  {#if laneOf}
    <label class="check" title={wasOnMap ? "It has an item on Pathways; untick to take it off the map (it stays here)" : "Put it on Pathways as a project item, linked to this project"}>
      <input type="checkbox" bind:checked={pathways} /> On Pathways
    </label>
  {/if}
  <label class="wide">Notes <textarea rows="3" bind:value={notes}></textarea></label>
  <label class="wide">OneDrive folder (link) <input type="url" bind:value={folder} placeholder="https://…sharepoint.com/…" /></label>
  {#if shared.length || groupProject}
    <label class="wide">
      Shared project
      <select bind:value={groupProject}>
        <option value="">— none —</option>
        {#each shared as s (s.id)}
          <option value={s.id} disabled={s.taken && s.id !== initial?.group_project_id}>{s.title}{s.taken && s.id !== initial?.group_project_id ? " (linked to another project)" : ""}</option>
        {/each}
      </select>
      <span class="hint">Its milestones come in here, and this project's go there as private ones (🔒, only you): one list,
        kept in step both ways. Planned hours are your hours there; only you see them.</span>
    </label>
  {/if}
  {#if error}<p class="error wide">{error}</p>{/if}
  <div class="actions wide">
    <button class="primary" type="submit" disabled={busy || !name.trim()}>{project ? "Save" : "Add project"}</button>
    <button type="button" onclick={oncancel} disabled={busy}>Cancel</button>
    {#if project && !hideDelete}<button type="button" class="danger" onclick={remove} disabled={busy}>Delete</button>{/if}
  </div>
</form>

<style>
  .editor {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 0.75rem 1rem;
    font-family: var(--font-ui);
  }
  label { display: grid; gap: 0.25rem; font-size: 0.82rem; color: var(--ink-soft); }
  .wide { grid-column: 1 / -1; }
  .override { font-size: 0.75rem; color: var(--accent); }
  .hint { font-size: 0.75rem; }
  .check { display: flex; align-items: center; gap: 0.45rem; align-self: end; padding-bottom: 0.5rem; color: var(--ink); }
  .check input { width: auto; }
  .ticks { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; align-items: center; border: none; margin: 0; padding: 0; grid-column: span 2; }
  .ticks legend { font-size: 0.82rem; color: var(--ink-soft); padding: 0; margin-bottom: 0.25rem; }
  .ticks .check { padding-bottom: 0; align-self: center; }
  .actions { display: flex; gap: 0.5rem; }
  .danger { margin-left: auto; color: var(--danger); }
</style>
