<script lang="ts">
  // Pathways' Activities view: every activity in one list, in your order of priority (drag a row's ⠿,
  // or the arrow keys on it). A coloured tag says which type of work each is. It is the same order as
  // the Ambitions view's rows (cov_order, 0085): there each type shows its activities in this order,
  // and reordering a type there moves them only among their own places here.
  import { LANES, NODE_KINDS, staged, fmtMonth, covSort } from "./pathways";
  import type { PwNode, Lane } from "./pathways";

  type Props = {
    items: PwNode[]; // every item but the ambitions, as shown
    serves: (id: string) => { names: string[]; via: boolean }; // the ambitions it serves
    projectName: (id: string) => string;
    readonly?: boolean;
    onopen: (id: string) => void;
    onorder: (ids: string[]) => void; // the activities shown, in a new order
  };
  let { items, serves, projectName, readonly = false, onopen, onorder }: Props = $props();

  // the types of work, as tags
  const CATS: { lane: Lane; label: string }[] = [
    { lane: "publications", label: "Publications" },
    { lane: "grants", label: "Grants" },
    { lane: "awards", label: "Awards" },
    { lane: "teaching", label: "Teaching" },
    { lane: "outreach", label: "Outreach" },
    { lane: "goals", label: "Objectives & gaps" },
  ];
  const catLabel = (l: Lane) => CATS.find((c) => c.lane === l)?.label ?? LANES.find((x) => x.key === l)?.label ?? l;

  // ---- the filters, remembered on this computer ----
  const KEY = "pathways.activities";
  type Show = "active" | "all";
  function saved(): { show: Show; off: Lane[] } {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      return { show: v.show === "all" ? "all" : "active", off: Array.isArray(v.off) ? v.off.filter((x: unknown) => typeof x === "string") : [] };
    } catch {
      return { show: "active", off: [] };
    }
  }
  const s0 = saved();
  let show = $state<Show>(s0.show);
  let off = $state<Lane[]>(s0.off); // the types of work left out
  $effect(() => {
    const v = JSON.stringify({ show, off });
    try { localStorage.setItem(KEY, v); } catch {}
  });
  const toggleCat = (l: Lane) => (off = off.includes(l) ? off.filter((x) => x !== l) : [...off, l]);

  const isActive = (n: PwNode) => n.status === "active" && n.grant_stage !== "declined";
  const pool = $derived(items.filter((n) => show === "all" || isActive(n)));
  const rows = $derived(pool.filter((n) => !off.includes(n.lane)).sort(covSort));
  const countOf = (l: Lane) => pool.filter((n) => n.lane === l).length;

  function when(n: PwNode): string {
    const s = n.start_on, e = n.end_on;
    if (staged(n.kind) && e) return `deadline ${fmtMonth(e)}`;
    if (s && e) return s.slice(0, 7) === e.slice(0, 7) ? fmtMonth(s) : `${fmtMonth(s)} → ${fmtMonth(e)}`;
    if (s) return `from ${fmtMonth(s)}`;
    if (e) return `by ${fmtMonth(e)}`;
    return "no dates";
  }
  function stage(n: PwNode): string {
    if (n.status !== "active") return n.status;
    if (staged(n.kind)) return n.grant_stage ?? "drafting";
    return n.potential ? "potential" : "";
  }
  function note(n: PwNode): string {
    if (n.milestone_id && n.project_id) return `milestone of ${projectName(n.project_id)}`;
    if (n.kind === "person" || n.kind === "gap" || n.kind === "objective" || n.kind === "goal") {
      return NODE_KINDS.find((k) => k.key === n.kind)?.label.toLowerCase() ?? "";
    }
    return n.kind === "project" && n.hands_on ? "hands-on" : "";
  }

  // ---- your order: drag a row's ⠿ (or ↑ ↓, Home, End on it) ----
  let listEl = $state<HTMLOListElement | null>(null);
  let drag = $state<{ id: string; y: number; mids: Map<string, number> } | null>(null);
  const dropAt = $derived.by(() => {
    if (!drag) return null;
    const d = drag;
    const others = rows.filter((n) => n.id !== d.id);
    const k = others.filter((n) => (d.mids.get(n.id) ?? 0) < d.y).length;
    return { k, before: others[k]?.id ?? null, last: others[others.length - 1]?.id ?? null };
  });
  function start(ev: PointerEvent, n: PwNode) {
    if (ev.button !== 0 || readonly) return;
    ev.preventDefault();
    const mids = new Map<string, number>();
    for (const el of listEl?.querySelectorAll<HTMLElement>("[data-row]") ?? []) {
      const r = el.getBoundingClientRect();
      mids.set(el.dataset.row!, r.top + r.height / 2);
    }
    drag = { id: n.id, y: ev.clientY, mids };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  function move(ev: PointerEvent) {
    if (drag) drag = { ...drag, y: ev.clientY };
  }
  function up(ev: PointerEvent) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    const d = drag, at = dropAt;
    drag = null;
    if (!d || !at || ev.type === "pointercancel") return;
    const was = rows.map((n) => n.id);
    const ids = was.filter((id) => id !== d.id);
    ids.splice(at.k, 0, d.id);
    if (ids.join() !== was.join()) onorder(ids);
  }
  function key(ev: KeyboardEvent, n: PwNode) {
    const ids = rows.map((x) => x.id);
    const i = ids.indexOf(n.id);
    const j = ev.key === "ArrowUp" ? i - 1 : ev.key === "ArrowDown" ? i + 1 : ev.key === "Home" ? 0 : ev.key === "End" ? ids.length - 1 : null;
    if (j === null) return;
    ev.preventDefault();
    if (j < 0 || j >= ids.length || j === i) return;
    ids.splice(i, 1);
    ids.splice(j, 0, n.id);
    onorder(ids);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-act-grip="${n.id}"]`)?.focus());
  }
  /** Straight to the top of the list. */
  function toTop(n: PwNode) {
    const ids = rows.map((x) => x.id).filter((id) => id !== n.id);
    onorder([n.id, ...ids]);
  }
</script>

<div class="acts">
  <div class="acts-bar">
    <div class="seg" role="group" aria-label="Which activities">
      <button class:on={show === "active"} aria-pressed={show === "active"} onclick={() => (show = "active")}>Active</button>
      <button class:on={show === "all"} aria-pressed={show === "all"} onclick={() => (show = "all")}>All</button>
    </div>
    <div class="cats" role="group" aria-label="Types of work shown">
      {#each CATS as c (c.lane)}
        {#if countOf(c.lane) || !off.includes(c.lane)}
          <button class="cat lane-{c.lane}" class:off={off.includes(c.lane)} aria-pressed={!off.includes(c.lane)}
                  title={off.includes(c.lane) ? `Show ${c.label.toLowerCase()}` : `Leave out ${c.label.toLowerCase()}`}
                  onclick={() => toggleCat(c.lane)}><span class="dot"></span>{c.label} <span class="muted">{countOf(c.lane)}</span></button>
        {/if}
      {/each}
    </div>
  </div>

  {#if !rows.length}
    <p class="muted">No {show === "active" ? "active " : ""}activities{off.length ? " of these types" : ""} yet.</p>
  {:else}
    <ol class="list" bind:this={listEl} class:dragging={!!drag}>
      {#each rows as n, i (n.id)}
        {@const sv = serves(n.id)}
        <li class="row lane-{n.lane}" class:off={!isActive(n)} data-row={n.id} class:lifting={drag?.id === n.id}
            class:drop-above={!!drag && dropAt?.before === n.id}
            class:drop-below={!!drag && dropAt?.before === null && dropAt?.last === n.id}>
          {#if !readonly && rows.length > 1}
            <span class="grip" role="button" tabindex="0" data-act-grip={n.id} aria-label={`Move “${n.title}” (drag, or the arrow keys)`}
                  title="Drag to put the activities in your order (↑ ↓, Home, End on it work too)"
                  onpointerdown={(ev) => start(ev, n)} onkeydown={(ev) => key(ev, n)}>⠿</span>
          {:else}<span class="grip-gap"></span>{/if}
          <span class="rank">{i + 1}</span>
          <span class="tag">{catLabel(n.lane)}</span>
          <span class="main">
            <button class="act" onclick={() => onopen(n.id)} title="Open it at the side">{n.milestone_id ? "◆ " : ""}{n.title}</button>
            {#if note(n) || sv.names.length}
              <span class="sub">
                {#if note(n)}<span>{note(n)}</span>{/if}
                {#if sv.names.length}<span class="serves" class:via={sv.via} title={sv.via ? "The ambitions its links lead to" : "The ambitions it is ticked for"}>→ {sv.names.join(" · ")}</span>{/if}
              </span>
            {/if}
          </span>
          <span class="when" class:undated={!n.start_on && !n.end_on}>{when(n)}</span>
          <span class="stage">{stage(n)}</span>
          {#if !readonly && i > 0}
            <button class="top" onclick={() => toTop(n)} title="Move it to the top" aria-label={`Move “${n.title}” to the top`}>⤒</button>
          {:else}<span class="top-gap"></span>{/if}
        </li>
      {/each}
    </ol>
    <p class="hint muted">
      Drag an activity's ⠿ (or ↑ ↓ on it) to put them in your order of priority; ⤒ sends one to the top · the Ambitions view lists each type's
      activities in this same order, and reordering there moves them only among their own places here · click a tag above to leave a type out ·
      click a name to open it.
    </p>
  {/if}
</div>

<style>
  .acts { font-family: var(--font-ui); }
  .acts-bar { display: flex; flex-wrap: wrap; gap: 0.5rem 0.9rem; align-items: center; margin: 0.8rem 0 0.6rem; font-size: 0.82rem; }
  .seg { display: flex; gap: 0.2rem; }
  .seg button { font-size: 0.8rem; padding: 0.25rem 0.6rem; }
  .seg button.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
  .cats { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .cat { font-size: 0.78rem; padding: 0.2rem 0.55rem; display: inline-flex; align-items: center; gap: 0.35rem; border-color: var(--lane); }
  .cat .dot { width: 0.6rem; height: 0.6rem; background: var(--lane); display: inline-block; }
  .cat.off { border-color: var(--rule); opacity: 0.55; }
  .cat.off .dot { background: none; border: 1px solid var(--lane); }

  .lane-goals { --lane: var(--lane-goals); }
  .lane-publications { --lane: var(--lane-publications); }
  .lane-grants { --lane: var(--lane-grants); }
  .lane-awards { --lane: var(--lane-awards); }
  .lane-teaching { --lane: var(--lane-teaching); }
  .lane-outreach { --lane: var(--lane-outreach); }

  .list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--rule); background: var(--paper); font-size: 0.86rem; }
  .list.dragging { cursor: grabbing; user-select: none; }
  .row {
    display: grid; grid-template-columns: 1.1rem 1.8rem 8.5rem minmax(0, 1fr) auto 5.5rem 1.6rem; gap: 0 0.6rem; align-items: center;
    padding: 0.4rem 0.6rem 0.4rem 0.4rem; border-bottom: 1px solid var(--rule); border-left: 5px solid var(--lane);
  }
  .row:last-child { border-bottom: none; }
  .row:hover { background: color-mix(in srgb, var(--panel) 50%, var(--paper)); }
  .grip { cursor: grab; color: var(--ink-soft); user-select: none; touch-action: none; opacity: 0.4; text-align: center; }
  .row:hover .grip, .grip:focus-visible, .list.dragging .grip { opacity: 1; }
  .grip:focus-visible { outline: 2px solid var(--accent); }
  .rank { color: var(--ink-soft); font-variant-numeric: tabular-nums; text-align: right; font-size: 0.8rem; }
  .tag {
    justify-self: start; font-size: 0.7rem; font-weight: 600; padding: 0.1rem 0.45rem; white-space: nowrap;
    color: var(--lane); background: color-mix(in srgb, var(--lane) 13%, var(--paper)); border: 1px solid color-mix(in srgb, var(--lane) 45%, transparent);
  }
  .main { min-width: 0; }
  .act { background: none; border: none; padding: 0; font: inherit; color: var(--ink); text-align: left; cursor: pointer; }
  .act:hover { text-decoration: underline; }
  .sub { display: flex; flex-wrap: wrap; gap: 0 0.6rem; font-size: 0.72rem; color: var(--ink-soft); }
  .serves.via { font-style: italic; }
  .when { white-space: nowrap; color: var(--ink-soft); font-size: 0.8rem; }
  .when.undated { font-style: italic; }
  .stage { white-space: nowrap; color: var(--ink-soft); font-size: 0.8rem; }
  .top { font-size: 0.8rem; line-height: 1; padding: 0.1rem 0.3rem; opacity: 0; }
  .row:hover .top, .top:focus-visible { opacity: 1; }
  .row.off .act, .row.off .when, .row.off .stage { opacity: 0.5; }
  .row.lifting { opacity: 0.45; }
  .row.drop-above { box-shadow: inset 0 3px 0 var(--accent); }
  .row.drop-below { box-shadow: inset 0 -3px 0 var(--accent); }
  .hint { font-size: 0.76rem; margin: 0.5rem 0 0; }

  @media (max-width: 640px) {
    .row { grid-template-columns: 1.1rem 1.6rem minmax(0, 1fr) 1.6rem; }
    .tag { grid-column: 3; }
    .main { grid-column: 3; }
    .when, .stage { grid-column: 3; }
    .stage:empty { display: none; }
    .top, .top-gap { grid-column: 4; grid-row: 1; }
  }
</style>
