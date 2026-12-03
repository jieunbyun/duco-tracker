<script lang="ts">
  import RemindButton from "./RemindButton.svelte";
  import FolderLink from "./FolderLink.svelte";
  import { LANES, NODE_KINDS, staged, fromMonth, saveLink, deleteLink, saveNode } from "./pathways";
  import type { PwNode, PwLink, NodeKind, Lane } from "./pathways";

  type Props = {
    shown: PwNode[]; // the items to list (respecting "show done and retired")
    all: PwNode[]; // every item, as link targets
    links: PwLink[];
    sub: (n: PwNode) => string;
    onedit: (n: PwNode) => void;
    onadd: (kind: NodeKind, lane: Lane, title: string, start: string | null, end: string | null) => Promise<void>;
    onchanged: () => Promise<void>;
  };
  let { shown, all, links, sub, onedit, onadd, onchanged }: Props = $props();

  const KIND_ORDER = NODE_KINDS.map((k) => k.key) as string[];
  const ICON: Record<string, string> = { goal: "◎", project: "▭", person: "●", grant: "✎", award: "★" };
  const kindLabel = (k: string) => NODE_KINDS.find((x) => x.key === k)?.label ?? k;
  const byId = $derived(new Map(all.map((n) => [n.id, n])));
  const titleOf = (id: string) => byId.get(id)?.title ?? "?";

  const PLURAL: Record<string, string> = {
    goal: "Goals", project: "Projects", person: "People", grant: "Grants", award: "Awards",
  };

  // Order by start or end date, read the way the map draws them: an item with
  // only an end ("by …") starts now; one with only a start runs on, so it ends
  // after everything that has an end; one with neither comes last.
  const ORDER_KEY = "pathways.listOrder";
  let order = $state<"start" | "end">((() => {
    try { return localStorage.getItem(ORDER_KEY) === "end" ? "end" : "start"; } catch { return "start"; }
  })());
  function setOrder(o: "start" | "end") {
    order = o;
    try { localStorage.setItem(ORDER_KEY, o); } catch {}
  }
  const LAST = "9999-99-99", OPEN = "9999-00-00"; // sort after any real date; open-ended before undated
  const now = new Date().toISOString().slice(0, 10);
  function dateKey(n: PwNode): string {
    if (!n.start_on && !n.end_on) return LAST;
    if (order === "start") return n.start_on ?? (n.end_on! < now ? n.end_on! : now);
    return n.end_on ?? OPEN;
  }
  const otherKey = (n: PwNode) => (order === "start" ? n.end_on ?? OPEN : n.start_on ?? "");
  const byDate = (a: PwNode, b: PwNode) =>
    dateKey(a).localeCompare(dateKey(b)) || otherKey(a).localeCompare(otherKey(b)) || a.title.localeCompare(b.title);

  const groups = $derived(
    LANES.map((l) => {
      const inLane = shown.filter((n) => n.lane === l.key);
      return {
        lane: l,
        count: inLane.length,
        kinds: KIND_ORDER
          .map((k) => ({ kind: k, items: inLane.filter((n) => n.kind === k).sort(byDate) }))
          .filter((k) => k.items.length),
      };
    }),
  );

  // ---- quick entry ------------------------------------------------------------------
  let q = $state({ kind: "project" as NodeKind, lane: "publications" as Lane, title: "", start: "", end: "" });
  let laneTouched = $state(false);
  let adding = $state(false);
  let error = $state("");
  let titleEl = $state<HTMLInputElement | null>(null);
  function onKind() {
    if (!laneTouched) q.lane = (NODE_KINDS.find((k) => k.key === q.kind)?.lane ?? "publications") as Lane;
  }
  async function add(ev: SubmitEvent) {
    ev.preventDefault();
    if (!q.title.trim()) return;
    if (q.start && q.end && q.end < q.start) return (error = "It ends before it starts.");
    adding = true;
    error = "";
    try {
      await onadd(q.kind, q.lane, q.title.trim(), fromMonth(q.start, false), fromMonth(q.end, true));
      q.title = "";
      titleEl?.focus(); // ready for the next one
    } catch (e) {
      error = (e as Error).message;
    } finally {
      adding = false;
    }
  }

  // ---- links on each row ----------------------------------------------------------
  let linking = $state<{ from: string; to: string } | null>(null);
  function startLink(n: PwNode) {
    linking = { from: n.id, to: "" };
  }
  async function act(f: () => Promise<void>) {
    try { await f(); await onchanged(); } catch (e) { error = (e as Error).message; }
  }
  async function link() {
    const l = linking;
    if (!l?.to) return;
    await act(() => saveLink(l.from, l.to));
    linking = null;
  }
</script>

<form class="quick" onsubmit={add}>
  <select bind:value={q.kind} onchange={onKind} aria-label="Kind">
    {#each NODE_KINDS as k (k.key)}<option value={k.key}>{k.label}</option>{/each}
  </select>
  <input class="q-title" bind:this={titleEl} bind:value={q.title} placeholder={`New ${kindLabel(q.kind).toLowerCase()}…`} aria-label="Title" />
  <select bind:value={q.lane} onchange={() => (laneTouched = true)} aria-label="Lane">
    {#each LANES as l (l.key)}<option value={l.key}>{l.label}</option>{/each}
  </select>
  <label class="q-date">{staged(q.kind) ? "writing from" : "from"} <input type="month" bind:value={q.start} /></label>
  <label class="q-date">{staged(q.kind) ? "deadline" : q.kind === "goal" ? "by" : "to"} <input type="month" bind:value={q.end} min={q.start || undefined} /></label>
  <button class="primary" type="submit" disabled={adding || !q.title.trim()}>{adding ? "Adding…" : "Add"}</button>
</form>
<p class="muted q-hint">
  Type a title and press Enter; it stays ready for the next one. Dates are optional —
  {q.kind === "goal" ? "a goal without them sits in the goals column" : "without them it starts this month"}.
  Click an item to edit its details.
</p>
{#if error}<p class="error">{error}</p>{/if}

<div class="order" role="group" aria-label="Order">
  <span class="muted">Order by</span>
  <button class:on={order === "start"} aria-pressed={order === "start"} onclick={() => setOrder("start")}>start date</button>
  <button class:on={order === "end"} aria-pressed={order === "end"} onclick={() => setOrder("end")}>end date</button>
  <span class="muted note">
    {order === "start"
      ? "Items with only an end date count as starting now; undated items come last."
      : "Open-ended items come after those with an end date; undated items come last."}
  </span>
</div>

{#each groups as g (g.lane.key)}
  <section class="grp lane-{g.lane.key}">
    <h2>{g.lane.label} <span class="muted">{g.count}</span></h2>
    {#each g.kinds as k (k.kind)}
      <h3>{PLURAL[k.kind] ?? kindLabel(k.kind)} <span class="muted">{k.items.length}</span></h3>
      {#each k.items as n (n.id)}{@render row(n)}{/each}
    {:else}
      <p class="muted empty">Nothing here yet.</p>
    {/each}
  </section>
{/each}

{#snippet row(n: PwNode)}
      {@const out = links.filter((l) => l.from_id === n.id)}
      {@const inc = links.filter((l) => l.to_id === n.id)}
      <div class="row" class:inactive={n.status !== "active"}>
        <span class="icon kind-{n.kind}" title={kindLabel(n.kind)}>{ICON[n.kind] ?? "·"}</span>
        <div class="main">
          <span class="head">
            <button class="name" onclick={() => onedit(n)}>{n.title}</button><FolderLink url={n.folder_url} label="folder" />
            <RemindButton about={{ kind: "pw_node", id: n.id, label: n.title, href: `#/pathways?g=${n.id}` }} />
            {#if n.kind === "project"}
              <button class="hands" class:on={n.hands_on} aria-pressed={n.hands_on}
                      title={n.hands_on ? "Hands-on: your own research time goes into it — click to unmark" : "Mark as hands-on: your own research time goes into it"}
                      onclick={() => act(async () => { await saveNode(n.id, { hands_on: !n.hands_on }); })}>✋ hands-on</button>
            {/if}
          </span>
          <span class="sub muted">{n.status !== "active" ? `${n.status} · ` : ""}{sub(n)}</span>
          <div class="chips">
            {#each out as l (l.id)}
              <span class="chip out" title={`this → ${titleOf(l.to_id)}`}>
                → <span class="to">{titleOf(l.to_id)}</span>
                <button class="x" aria-label="Remove link" onclick={() => act(() => deleteLink(l.id))}>✕</button>
              </span>
            {/each}
            {#each inc as l (l.id)}
              <span class="chip in" title={`${titleOf(l.from_id)} → this`}>
                ← <span class="to">{titleOf(l.from_id)}</span>
                <button class="x" aria-label="Remove link" onclick={() => act(() => deleteLink(l.id))}>✕</button>
              </span>
            {/each}
            {#if linking?.from === n.id}
              <span class="adder">
                <span class="muted">→</span>
                <select bind:value={linking.to} aria-label="Link to">
                  <option value="">choose an item…</option>
                  {#each LANES as lane (lane.key)}
                    <optgroup label={lane.label}>
                      {#each all.filter((x) => x.lane === lane.key && x.id !== n.id) as x (x.id)}<option value={x.id}>{x.title}</option>{/each}
                    </optgroup>
                  {/each}
                </select>
                <button class="mini primary" disabled={!linking.to} onclick={link}>Link</button>
                <button class="mini" onclick={() => (linking = null)}>Cancel</button>
              </span>
            {:else}
              <button class="mini add-link" onclick={() => startLink(n)}>+ link</button>
            {/if}
          </div>
        </div>
      </div>
{/snippet}

<style>
  .quick {
    display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.8rem 0 0.2rem; font-family: var(--font-ui);
    padding: 0.55rem 0.6rem; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--panel);
  }
  .quick select, .quick input, .quick button { font-size: 0.85rem; width: auto; padding: 0.35rem 0.5rem; }
  .quick .q-title { flex: 1 1 16rem; min-width: 12rem; }
  .q-date { display: flex; gap: 0.3rem; align-items: center; font-size: 0.78rem; color: var(--ink-soft); }
  .q-hint { font-size: 0.78rem; margin: 0.2rem 0 0.8rem; font-family: var(--font-ui); }

  .grp { margin: 0 0 1rem; font-family: var(--font-ui); border-left: 4px solid var(--lane-goals); padding-left: 0.7rem; }
  .grp.lane-awards { border-left-color: var(--lane-awards); }
  .grp.lane-teaching { border-left-color: var(--lane-teaching); }
  .grp.lane-outreach { border-left-color: var(--lane-outreach); }
  .grp.lane-publications { border-left-color: var(--lane-publications); }
  .grp.lane-grants { border-left-color: var(--lane-grants); }
  .grp h2 { font-size: 1rem; margin: 0 0 0.3rem; }
  .grp h2 .muted { font-size: 0.8rem; font-weight: 400; }
  .empty { font-size: 0.82rem; margin: 0.2rem 0 0.4rem; }
  .grp h3 {
    font-size: 0.74rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--ink-soft);
    margin: 0.7rem 0 0.1rem;
  }
  .grp h3 .muted { font-weight: 400; }
  .order { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; margin: 0 0 0.9rem; font-family: var(--font-ui); font-size: 0.82rem; }
  .order button { font-size: 0.8rem; padding: 0.2rem 0.6rem; }
  .order button.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
  .order .note { font-size: 0.76rem; }

  .row { display: flex; gap: 0.55rem; padding: 0.4rem 0; border-top: 1px solid var(--rule); }
  .row.inactive { opacity: 0.55; }
  .icon { width: 1.2rem; text-align: center; color: var(--ink-soft); font-size: 0.9rem; line-height: 1.5; }
  .icon.kind-goal { color: var(--accent); }
  .icon.kind-grant { color: var(--lane-grants); }
  .main { display: grid; gap: 0.15rem; min-width: 0; flex: 1; }
  .name { background: none; border: none; padding: 0; text-align: left; font-size: 0.92rem; font-weight: 600; color: var(--ink); cursor: pointer; }
  .name:hover { text-decoration: underline; }
  .head { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
  .hands {
    font-size: 0.7rem; padding: 0.05rem 0.45rem; border-radius: 999px; color: var(--ink-soft);
    background: transparent; border: 1px dashed var(--rule); opacity: 0.75;
  }
  .hands:hover { opacity: 1; }
  .hands.on { opacity: 1; color: var(--accent-ink); background: var(--accent); border: 1px solid var(--accent); font-weight: 600; }
  .sub { font-size: 0.75rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: center; }
  .chip {
    display: inline-flex; gap: 0.3rem; align-items: center; font-size: 0.75rem; padding: 0.05rem 0.35rem;
    border: 1px solid var(--rule); border-radius: 4px; background: var(--paper);
  }
  .chip select { width: auto; font-size: 0.72rem; padding: 0 0.1rem; border: none; background: transparent; color: var(--ink-soft); }
  .chip.in { border-style: dashed; border-left-style: solid; color: var(--ink-soft); }
  .to { font-weight: 500; max-width: 22rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .x { background: none; border: none; padding: 0 0.1rem; color: var(--ink-soft); font-size: 0.7rem; cursor: pointer; }
  .x:hover { color: var(--danger); }
  .mini { font-size: 0.72rem; padding: 0.05rem 0.45rem; }
  .add-link { color: var(--accent); }
  .adder { display: inline-flex; flex-wrap: wrap; gap: 0.3rem; align-items: center; }
  .adder select { width: auto; max-width: 22rem; font-size: 0.75rem; padding: 0.15rem 0.3rem; }
</style>
