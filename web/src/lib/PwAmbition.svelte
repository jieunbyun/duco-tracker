<script lang="ts">
  // An ambition at the side of Pathways (0081): a subtopic of your ambitions theme in Experiments.
  // Its title, whether it still stands (☾ dormant, resting for now; ⊘ outdated, done or let go), and its notes,
  // added here or in Experiments (›). A new one: just its title, put last among them.
  import { untrack } from "svelte";
  import { addTopic, saveTopic, deleteTopic, addNote, saveNote, deleteNote, TAG_LABEL, levelOf, levelFields, noteCount, LEVELS, placesOf } from "./experiments";
  import type { Topic, Note, Tag, Level } from "./experiments";
  import { undoable } from "./undo.svelte";
  import { fmtDay } from "./dates";
  import Linked from "./Linked.svelte";
  import Sortable from "./Sortable.svelte";
  import { openWithBack } from "./dayBack.svelte";

  type Props = {
    topic: Topic | null; // null: a new ambition
    theme: Topic;
    ambitions: Topic[]; // all of them, in your order
    notes: Note[]; // every note in Experiments
    serving: number; // how many activities serve it, ticked or through their links
    readonly?: boolean;
    onchange: () => void | Promise<void>;
    onclose: () => void;
  };
  let { topic, theme, ambitions, notes, serving, readonly = false, onchange, onclose }: Props = $props();

  const t0 = untrack(() => topic);
  let title = $state(t0?.title ?? "");
  let level = $state<Level>(t0 ? levelOf(t0) : "active");
  const LEVEL_SAYS: Record<Level, string> = {
    active: "Active: in play",
    dormant: "☾ Dormant: resting for now, it may come back",
    outdated: "⊘ Outdated: done, or let go",
  };
  let busy = $state(false);
  let error = $state("");
  const mine = $derived(topic ? notes.filter((n) => n.topic_id === topic.id) : []);
  // a note here takes the ambition's tags, else the theme's (Innovation, to begin with)
  const noteTags = $derived<Tag[]>(topic?.tags.length ? topic.tags : theme.tags.length ? theme.tags : ["innovation"]);
  let noteText = $state("");

  async function change(label: string, run: () => Promise<unknown>): Promise<boolean> {
    busy = true;
    error = "";
    try {
      await undoable(label, run);
      await onchange();
      return true;
    } catch (e) {
      error = (e as Error).message;
      return false;
    } finally {
      busy = false;
    }
  }

  async function save(ev: SubmitEvent) {
    ev.preventDefault();
    const text = title.trim();
    if (!text) return (error = "Give it a title.");
    if (!t0) {
      const last = ambitions.length ? Math.max(...ambitions.map((a) => a.sort_order)) + 10 : 10;
      if (await change(`Added the ambition “${text}”`, () => addTopic(text, theme.id, [], last))) onclose();
      return;
    }
    if (text === t0.title && level === levelOf(t0)) return onclose();
    const label = text !== t0.title ? `Renamed the ambition “${t0.title}” to “${text}”`
      : `Marked the ambition “${text}” ${level}`;
    if (await change(label, () => saveTopic(t0.id, { title: text, ...levelFields(level) }))) onclose();
  }

  async function addTo() {
    const body = noteText.trim();
    if (!topic || !body) return;
    const first = mine.length ? Math.min(...mine.map((n) => n.sort_order)) - 10 : 0;
    if (await change(`Added a note to “${topic.title}”`, () => addNote({ topic_id: topic.id, body, tags: noteTags, sort_order: first }))) {
      noteText = "";
    }
  }
  // ---- click a note's text to edit it (or Tab to it and press Enter), as in Experiments ----
  let editId = $state<string | null>(null);
  let editText = $state("");
  function startEdit(n: Note) {
    if (readonly || busy) return;
    editId = n.id;
    editText = n.body;
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".pw-amb .edit-note textarea")?.focus());
  }
  /** Clicking the text edits it, unless the click is on a link in it or ends a text selection. */
  function clickNote(ev: MouseEvent, n: Note) {
    if (editId || (ev.target as HTMLElement).closest("a") || window.getSelection()?.toString()) return;
    startEdit(n);
  }
  async function saveEdit(ev?: Event) {
    ev?.preventDefault();
    const n = mine.find((x) => x.id === editId);
    const body = editText.trim();
    if (!n || !body) return;
    if (body === n.body) return void (editId = null);
    if (await change("Changed a note", () => saveNote(n.id, { body }))) editId = null;
  }
  async function removeNote(n: Note) {
    if (!confirm("Delete this note? (Undo brings it back.)")) return;
    if (await change("Deleted a note", () => deleteNote(n.id))) editId = null;
  }
  function editKeys(ev: KeyboardEvent) {
    if (ev.key === "Escape") { ev.preventDefault(); editId = null; }
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) saveEdit(ev);
  }

  /** ☾ or ⊘ on a note: clicking the one it has makes it active again. */
  function flip(n: Note, to: "dormant" | "outdated") {
    const l = levelOf(n) === to ? "active" : to;
    change(`Marked a note ${l}`, () => saveNote(n.id, levelFields(l)));
  }

  /** Drag ⠿ (or the arrow keys on it): the notes in your order, as in Experiments. */
  async function reorder(ids: string[]) {
    const moves = placesOf(mine, ids);
    if (moves.length) await change(`Reordered notes in “${topic?.title ?? ""}”`, async () => { for (const m of moves) await saveNote(m.id, { sort_order: m.sort_order }); });
  }

  async function remove() {
    if (!topic) return;
    const k = mine.length;
    if (!confirm(`Delete the ambition “${topic.title}”${k ? ` and its ${k} ${k === 1 ? "note" : "notes"}` : ""}? `
      + `What serves it loses its tick for it. (Undo brings it back.) To keep it as it was, mark it ☾ dormant or ⊘ outdated instead.`)) return;
    if (await change(`Deleted the ambition “${topic.title}”`, () => deleteTopic(topic.id))) onclose();
  }
</script>

<div class="pw-amb">
  <form class="amb-form" onsubmit={save}>
    <label class="wide">{t0 ? "The ambition" : "A new ambition"}
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={title} required readonly={readonly} autofocus={!t0}
             placeholder="e.g. A model of the whole plant that people use" />
    </label>
    {#if t0}
      <div class="levels" role="radiogroup" aria-label="Active, dormant or outdated">
        {#each LEVELS as l (l)}
          <label class="check"><input type="radio" name="amb-level" value={l} bind:group={level} disabled={readonly} /> {LEVEL_SAYS[l]}</label>
        {/each}
        <span class="hint">Dormant or outdated, it stays, greyed, under <em>All</em>.</span>
      </div>
    {:else}
      <p class="hint">A subtopic of “{theme.title}” in Experiments: it becomes a column in the Ambitions view, to tick what serves it, and its notes are kept there.</p>
    {/if}
    {#if error}<p class="error">{error}</p>{/if}
    {#if !readonly}
      <div class="row">
        {#if t0}<button type="button" class="danger" disabled={busy} onclick={remove}>Delete</button>{/if}
        <span class="spacer"></span>
        <button type="button" onclick={onclose}>Cancel</button>
        <button class="primary" disabled={busy || !title.trim()}>{t0 ? "Save" : "Add it"}</button>
      </div>
    {/if}
  </form>

  {#if topic}
    <div class="notes">
      <div class="notes-head">
        <h3>Notes</h3>
        <span class="muted small">{noteCount(mine)} · {serving} {serving === 1 ? "activity serves" : "activities serve"} it</span>
        <span class="spacer"></span>
        <a class="mini-link" href={`#/experiments?t=${topic.id}`} title="Open it in Experiments, to retag or move its notes"
           onclick={(ev) => { ev.preventDefault(); openWithBack(`#/experiments?t=${topic.id}`, `#/pathways?g=${topic.id}`, "Back to Pathways"); }}>Experiments ›</a>
      </div>
      {#if !readonly}
        <textarea rows="2" bind:value={noteText} disabled={busy}
                  placeholder={`A note on it — what achieving it looks like, a thought, a change of mind. Enter adds it (tagged ${noteTags.map((x) => TAG_LABEL[x]).join(", ")})`}
                  onkeydown={(ev) => { if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); addTo(); } }}></textarea>
      {/if}
      {#if mine.length}
        <div class="nlist"><Sortable items={mine} row={noteRow} onreorder={reorder} disabled={busy || readonly || !!editId} /></div>
      {:else}
        <p class="muted small">No notes yet.</p>
      {/if}
    </div>
  {/if}
</div>

{#snippet noteRow(n: Note)}
  {#if editId === n.id}
    <form class="edit-note" onsubmit={saveEdit}>
      <textarea rows="3" bind:value={editText} disabled={busy} aria-label="The note" onkeydown={editKeys}></textarea>
      <div class="row">
        <button type="button" class="danger" disabled={busy} onclick={() => removeNote(n)}>Delete</button>
        <span class="spacer"></span>
        <button type="button" onclick={() => (editId = null)}>Cancel</button>
        <button class="primary" disabled={busy || !editText.trim()}>Save</button>
      </div>
    </form>
  {:else}
            <div class="nrow" class:outdated={n.outdated} class:dormant={levelOf(n) === "dormant"}>
              <span class="when">{fmtDay(n.noted_on)}</span>
              {#if readonly}
                <span class="body"><Linked text={n.body} /></span>
              {:else}
                <!-- click the text (or Tab to it and press Enter) to edit or delete it -->
                <span class="body" class:editable={!editId && !busy} title={editId ? undefined : "Click to edit"}
                      role="button" tabindex={editId ? -1 : 0} onclick={(ev) => clickNote(ev, n)}
                      onkeydown={(ev) => {
                        if ((ev.key === "Enter" || ev.key === " ") && ev.target === ev.currentTarget && !editId) {
                          ev.preventDefault();
                          startEdit(n);
                        }
                      }}><Linked text={n.body} /></span>
              {/if}
              {#if !readonly}
                <span class="marks">
                <button type="button" class="out dorm" class:on={levelOf(n) === "dormant"} disabled={busy} aria-pressed={levelOf(n) === "dormant"}
                        title={levelOf(n) === "dormant" ? "Dormant — click to make it active again" : "Mark it dormant: resting, not in play now, but it may come back"}
                        aria-label={levelOf(n) === "dormant" ? "Dormant: make it active" : "Mark it dormant"} onclick={() => flip(n, "dormant")}>☾</button>
                <button type="button" class="out" class:on={n.outdated} disabled={busy} aria-pressed={n.outdated}
                        title={n.outdated ? "Outdated — click to make it active again" : "Mark it outdated"}
                        aria-label={n.outdated ? "Outdated: make it active" : "Mark it outdated"} onclick={() => flip(n, "outdated")}>⊘</button>
                </span>
              {/if}
            </div>
  {/if}
{/snippet}

<style>
  .pw-amb { font-family: var(--font-ui); display: grid; gap: 1rem; }
  .amb-form { display: grid; gap: 0.6rem; }
  .amb-form label.wide { display: grid; gap: 0.25rem; font-size: 0.82rem; color: var(--ink-soft); }
  .check { display: flex; gap: 0.4rem; align-items: center; font-size: 0.84rem; }
  .check input { width: auto; }
  .levels { display: grid; gap: 0.2rem; }
  .hint { font-size: 0.8rem; color: var(--ink-soft); margin: 0; }
  .row { display: flex; gap: 0.4rem; align-items: center; }
  .spacer { flex: 1; }
  .danger { color: var(--danger); }
  .error { color: var(--danger); font-size: 0.82rem; margin: 0; }
  .notes { display: grid; gap: 0.45rem; border-top: 1px solid var(--rule); padding-top: 0.7rem; }
  .notes-head { display: flex; flex-wrap: wrap; gap: 0.3rem 0.6rem; align-items: baseline; }
  .notes-head h3 { margin: 0; font-size: 0.95rem; }
  .small { font-size: 0.78rem; margin: 0; }
  .mini-link { font-size: 0.76rem; white-space: nowrap; }
  .nlist :global(ul.sortable > li) { padding: 0.18rem 0; }
  .nrow { display: grid; grid-template-columns: auto 1fr auto; gap: 0 0.6rem; font-size: 0.85rem; align-items: start; }
  .nrow .when { font-size: 0.72rem; color: var(--ink-soft); font-variant-numeric: tabular-nums; padding-top: 0.12rem; white-space: nowrap; }
  .nrow .body { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ink); }
  .nrow .body.editable { cursor: text; }
  .nrow .body:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 2px; }
  .edit-note { display: grid; gap: 0.35rem; margin: 0.2rem 0; }
  .edit-note textarea { font-size: 0.85rem; }
  .nrow.outdated .body { color: var(--ink-soft); opacity: 0.75; }
  .nrow.dormant .body { color: var(--ink-soft); }
  .marks { display: flex; }
  .out { padding: 0 0.3rem; border: none; background: none; color: var(--ink-soft); opacity: 0.4; font-size: 0.95rem; line-height: 1.3; }
  .nrow:hover .out, .out:focus-visible { opacity: 0.8; }
  .out.on { opacity: 1; color: var(--danger); }
  .out.dorm.on { color: var(--accent); }
</style>
