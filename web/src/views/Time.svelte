<script lang="ts">
  import { loadTaxonomy, loadEntryHours, targetOn, fmtHours, loadCoreTarget, loadInputTarget, INPUT_TARGET_DEFAULT } from "../lib/data";
  import type { Taxonomy, EntryHours } from "../lib/data";
  import { PRESETS, presetRange, addDays, today, daysIn, fmtDay, weekStart } from "../lib/dates";
  import type { Preset, Range } from "../lib/dates";
  import { shareEmail } from "../lib/email";

  // ---- period ------------------------------------------------------------
  const PRESET_KEY = "time.preset";
  function savedPreset(): Preset {
    try {
      const p = localStorage.getItem(PRESET_KEY);
      if (p && PRESETS.some((x) => x.key === p)) return p as Preset;
    } catch {}
    return "this-month";
  }
  let preset = $state<Preset>(savedPreset());
  // A custom period starts on 17 October 2026 unless changed, and runs to today.
  const CUSTOM_FROM = "2026-10-17";
  let custom = $state<Range>({ from: CUSTOM_FROM <= today() ? CUSTOM_FROM : addDays(today(), -29), to: today() });
  const range = $derived(presetRange(preset, custom));

  function choose(p: Preset) {
    preset = p;
    try { localStorage.setItem(PRESET_KEY, p); } catch {}
  }

  // ---- data --------------------------------------------------------------
  let tax = $state<Taxonomy | null>(null);
  let entries = $state<EntryHours[]>([]);
  let loading = $state(true);
  let error = $state("");
  let request = 0;

  loadTaxonomy().then((t) => (tax = t)).catch((e) => (error = e.message));
  let coreWeekly = $state<number | null>(null); // your weekly target for core hours
  loadCoreTarget().then((v) => (coreWeekly = v ?? null));
  let inputTarget = $state(INPUT_TARGET_DEFAULT); // your target for the input share, in percent (Planning › Edit targets and settings)
  loadInputTarget().then((v) => (inputTarget = v ?? INPUT_TARGET_DEFAULT));

  $effect(() => {
    const { from, to } = range;
    if (!from || !to || from > to) return;
    const id = ++request;
    loading = true;
    loadEntryHours(from, to)
      .then((rows) => { if (id === request) { entries = rows; error = ""; } })
      .catch((e) => { if (id === request) error = e.message; })
      .finally(() => { if (id === request) loading = false; });
  });

  // Email counts in equal shares to every area with an Email category.
  const shared = $derived(tax ? shareEmail(entries, tax) : entries);

  // Colour follows the area (its place in the area order), never its rank.
  const areaIndex = $derived(new Map((tax?.areas ?? []).map((a, i) => [a.id, i])));
  function areaColor(areaId: string): string {
    const i = areaIndex.get(areaId) ?? 99;
    return i < 4 ? `var(--series-${i + 1})` : "var(--ink-soft)";
  }

  // ---- plan vs actual ----------------------------------------------------
  // Targets accrue day by day: each day takes weeks_per_year / 365 of the
  // week's planned hours (the area's weekly time plus email, as set in
  // Planning), so a year's target is the weekly hours × working weeks, as in
  // Planning, with the weeks off spread evenly over the year rather than marked.
  // Each day takes the target in force on it, so a change applies from its own
  // date. A period that runs into the future is judged on the days already lived.
  const perDay = $derived((tax?.weeksPerYear ?? 52) / 365); // the share of a weekly target that falls on each day
  const elapsed = $derived.by(() => {
    const end = range.to < today() ? range.to : today();
    return end < range.from ? 0 : daysIn({ from: range.from, to: end });
  });
  const targetEnd = $derived(range.to < today() ? range.to : today());

  // Targets measured so far (the days lived) or for the whole period
  const BASIS_KEY = "time.basis";
  let basis = $state<"sofar" | "full">((() => { try { return localStorage.getItem(BASIS_KEY) === "full" ? "full" : "sofar"; } catch { return "sofar"; } })());
  function chooseBasis(b: "sofar" | "full") {
    basis = b;
    try { localStorage.setItem(BASIS_KEY, b); } catch {}
  }
  const targetDays = $derived(basis === "full" ? daysIn(range) : elapsed);
  const targetUntil = $derived(basis === "full" ? range.to : targetEnd); // the last day a target counts
  const basisWord = $derived(basis === "full" ? "for the period" : "to date");

  const plan = $derived.by(() => {
    if (!tax) return [];
    return tax.areas.map((a) => {
      let target = 0, emailTarget = 0;
      for (let d = range.from; d <= targetUntil; d = addDays(d, 1)) {
        const t = targetOn(tax!.targets, a.id, d);
        if (!t) continue;
        target += (t.weekly_hours + t.email_weekly_hours) * perDay;
        emailTarget += t.email_weekly_hours * perDay;
      }
      const rows = shared.filter((e) => e.area_id === a.id);
      const actual = rows.reduce((s, e) => s + e.hours, 0);
      const email = rows.filter((e) => e.category_kind === "email").reduce((s, e) => s + e.hours, 0);
      return { area: a, actual, target, email, emailTarget };
    });
  });
  // Teaching and Admin also shown together: a combined row of the two, stacked.
  const COMBINED = ["TEA", "ADM"];
  const combo = $derived.by(() => {
    const parts = COMBINED.map((code) => plan.find((p) => p.area.code === code)).filter((p) => !!p);
    if (parts.length < 2) return null;
    return {
      parts,
      label: parts.map((p) => p!.area.label).join(" + "),
      actual: parts.reduce((s, p) => s + p!.actual, 0),
      target: parts.reduce((s, p) => s + p!.target, 0),
    };
  });
  const planMax = $derived(Math.max(1, ...plan.map((p) => Math.max(p.actual, p.target)), combo?.actual ?? 0, combo?.target ?? 0));

  const totals = $derived.by(() => {
    const logged = entries.reduce((s, e) => s + e.hours, 0);
    const core = entries.filter((e) => e.is_core).reduce((s, e) => s + e.hours, 0);
    const target = plan.reduce((s, p) => s + p.target, 0);
    // Averages are per working week, so they compare straight with a weekly target.
    const weeks = elapsed * perDay;
    return { logged, core, target, perWeek: weeks ? logged / weeks : 0, corePerWeek: weeks ? core / weeks : 0 };
  });

  // ---- core hours: against a weekly target, spread over every day like the area targets ----
  const coreTarget = $derived(coreWeekly ? coreWeekly * perDay * targetDays : 0);
  /** Each week of the period: core hours, and the target for its days (so far, or all of them). */
  const coreWeeks = $derived.by(() => {
    const out: { start: string; label: string; hours: number; target: number; partial: boolean; input: number; marked: number }[] = [];
    if (elapsed <= 0) return out;
    for (let ws = weekStart(range.from); ws <= targetUntil; ws = addDays(ws, 7)) {
      const from = ws < range.from ? range.from : ws;
      const we = addDays(ws, 6);
      const to = we > targetUntil ? targetUntil : we;
      const days = daysIn({ from, to });
      const hours = entries.filter((e) => e.is_core && e.entry_date >= from && e.entry_date <= to).reduce((s, e) => s + e.hours, 0);
      let input = 0, marked = 0; // hours marked input, and marked either way
      for (const e of entries) {
        if (!e.flow || e.entry_date < from || e.entry_date > to) continue;
        marked += e.hours;
        if (e.flow === "input") input += e.hours;
      }
      out.push({ start: ws, label: fmtDay(ws), hours, target: coreWeekly ? coreWeekly * perDay * days : 0, partial: days < 7, input, marked });
    }
    return out;
  });
  const coreMax = $derived(Math.max(1, coreWeekly ?? 0, ...coreWeeks.map((w) => w.hours)));

  // ---- input vs output: the input share of the hours marked either way, against a target ----
  const flowSplit = $derived.by(() => {
    let input = 0, output = 0;
    for (const e of entries) {
      if (e.flow === "input") input += e.hours;
      else if (e.flow === "output") output += e.hours;
    }
    const both = input + output;
    return { input, output, both, unset: totals.logged - both, inPct: both ? (100 * input) / both : 0 };
  });
  const inPctOf = (w: { input: number; marked: number }) => (w.marked ? (100 * w.input) / w.marked : 0);
  // Core and Input drawn to one scale, each against its own target, so their target ticks line up:
  // `at` is where every target sits (as a % of the track), and a bar runs to (its value / its target) × at.
  // Without a core target, Core keeps hours to scale and Input its share.
  const rowScale = $derived.by(() => {
    if (!(coreTarget > 0)) return null;
    const at = 100 / Math.max(1, totals.core / coreTarget, flowSplit.inPct / Math.max(1, inputTarget));
    return { at, core: (at * totals.core) / coreTarget, input: (at * flowSplit.inPct) / Math.max(1, inputTarget) };
  });
  const weekScale = $derived.by(() => {
    if (!coreWeekly) return null;
    const ratios = coreWeeks.flatMap((w) => [w.target > 0 ? w.hours / w.target : 0, w.marked ? inPctOf(w) / Math.max(1, inputTarget) : 0]);
    return 100 / Math.max(1, ...ratios);
  });
  const coreHeight = (w: { hours: number; target: number }) =>
    weekScale !== null && w.target > 0 ? (weekScale * w.hours) / w.target : (100 * w.hours) / coreMax;
  const inputHeight = (w: { input: number; marked: number }) =>
    weekScale !== null ? (weekScale * inPctOf(w)) / Math.max(1, inputTarget) : inPctOf(w);
  const inputTickAt = $derived(weekScale ?? inputTarget);
  const points = (x: number) => `${x >= 0 ? "+" : "−"}${Math.abs(Math.round(x))} pts`;

  // ---- composition drill-down -------------------------------------------
  // all work > area > category > project > milestone
  type Node = {
    key: string;
    label: string;
    sub: string;
    hours: number;
    count: number;
    items: EntryHours[]; // the entries behind it, for the ≡ list
    areaId: string;
    none: boolean; // the "No project" / "No milestone" remainder
    children: Map<string, Node>;
  };

  function node(key: string, label: string, sub: string, areaId: string, none = false): Node {
    return { key, label, sub, hours: 0, count: 0, items: [], areaId, none, children: new Map() };
  }

  const tree = $derived.by(() => {
    const root = node("all", "All work", "", "");
    if (!tax) return root;
    const cats = new Map(tax.allCategories.map((c) => [c.id, c]));
    for (const a of tax.areas) root.children.set(a.id, node(a.id, a.label, "", a.id));
    for (const e of shared) {
      const area = root.children.get(e.area_id);
      if (!area) continue;
      const c = cats.get(e.category_id);
      const cat = getOr(area, e.category_id, () => node(e.category_id, c?.label ?? "Category", c?.kind ?? "", e.area_id));
      const pKey = e.project_id ?? "none";
      const proj = getOr(cat, pKey, () =>
        node(pKey, e.project_name ?? "No project", e.project_id ? "project" : "", e.area_id, !e.project_id));
      const path = [root, area, cat, proj];
      if (e.project_id) {
        const mKey = e.milestone_id ?? "none";
        path.push(getOr(proj, mKey, () =>
          node(mKey, e.milestone_title ?? "No milestone", e.milestone_id ? "milestone" : "", e.area_id, !e.milestone_id)));
      }
      for (const n of path) { n.hours += e.hours; n.count += 1; n.items.push(e); }
    }
    return root;
  });

  function getOr(parent: Node, key: string, make: () => Node): Node {
    let n = parent.children.get(key);
    if (!n) parent.children.set(key, (n = make()));
    return n;
  }

  let path = $state<string[]>([]);

  // Walk as far down the chosen path as this period's data allows.
  const trail = $derived.by(() => {
    const out = [tree];
    for (const k of path) {
      const next = out[out.length - 1].children.get(k);
      if (!next) break;
      out.push(next);
    }
    return out;
  });
  const current = $derived(trail[trail.length - 1]);
  const rows = $derived(
    [...current.children.values()].sort((p, q) => q.hours - p.hours || p.label.localeCompare(q.label)),
  );
  const rowMax = $derived(Math.max(1e-9, ...rows.map((r) => r.hours)));

  function drillable(n: Node): boolean {
    const kids = [...n.children.values()];
    return kids.length > 0 && !(kids.length === 1 && kids[0].none);
  }
  function drill(n: Node) {
    if (drillable(n)) path = [...trail.slice(1).map((t) => t.key), n.key];
  }
  function upTo(i: number) {
    path = trail.slice(1, i + 1).map((t) => t.key);
  }

  // ---- the entries behind a row, in a scrollable window ----------------------------
  let listing = $state<Node | null>(null);
  let listDialog = $state<HTMLDialogElement | null>(null);
  $effect(() => {
    if (!listDialog) return;
    if (listing && !listDialog.open) listDialog.showModal();
    if (!listing && listDialog.open) listDialog.close();
  });
  const listed = $derived(
    listing ? [...listing.items].sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.hours - a.hours) : [],
  );
  const catLabel = $derived(new Map((tax?.allCategories ?? []).map((c) => [c.id, c.label])));
  /** Where an entry went: project › milestone, or its category when it has no project. */
  function whereOf(e: EntryHours): string {
    if (e.project_name) return e.milestone_title ? `${e.project_name} › ${e.milestone_title}` : e.project_name;
    return catLabel.get(e.category_id) ?? "";
  }

  function pct(part: number, whole: number): string {
    return whole > 0 ? `${Math.round((100 * part) / whole)}%` : "—";
  }
  /** How far hours are over (+) or under (−) a target, e.g. "+3.5 h" or "−2 h"; "" with no target. */
  function diff(actual: number, target: number): string {
    if (!(target > 0)) return "";
    const d = Math.round((actual - target) * 100) / 100;
    return d === 0 ? "±0 h" : `${d > 0 ? "+" : "−"}${fmtHours(Math.abs(d))}`;
  }
</script>

<section class="time">
  <span class="eyebrow">Time</span>
  <h1>Where the time goes</h1>

  <div class="filters" role="group" aria-label="Period">
    {#each PRESETS as p (p.key)}
      <button class:on={preset === p.key} aria-pressed={preset === p.key} onclick={() => choose(p.key)}>{p.label}</button>
    {/each}
  </div>
  {#if preset === "custom"}
    <div class="custom">
      <label>From <input type="date" bind:value={custom.from} max={custom.to} /></label>
      <label>To <input type="date" bind:value={custom.to} min={custom.from} /></label>
    </div>
  {/if}
  <p class="muted period">
    {fmtDay(range.from)} – {fmtDay(range.to)}
    {#if loading}<span class="loading">· loading…</span>{/if}
  </p>

  {#if error}
    <p class="error">{error}</p>
  {:else if tax}
    <!-- KPI row -->
    <div class="kpis">
      <div class="kpi">
        <span class="kpi-label">Logged</span>
        <span class="kpi-value">{fmtHours(totals.logged)}</span>
        <span class="kpi-sub">{pct(totals.logged, totals.target)} of target {basisWord}{totals.target > 0 ? ` · ${diff(totals.logged, totals.target)}` : ""}</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Target {basisWord}</span>
        <span class="kpi-value">{fmtHours(totals.target)}</span>
        <span class="kpi-sub">{elapsed} of {daysIn(range)} days elapsed</span>
        <div class="basis" role="group" aria-label="Targets measured">
          <button class:on={basis === "sofar"} aria-pressed={basis === "sofar"} onclick={() => chooseBasis("sofar")}>So far</button>
          <button class:on={basis === "full"} aria-pressed={basis === "full"} onclick={() => chooseBasis("full")}>Full period</button>
        </div>
      </div>
      <div class="kpi">
        <span class="kpi-label">Weekly average</span>
        <span class="kpi-value">{fmtHours(totals.perWeek)}</span>
        <span class="kpi-sub">per working week ({tax.weeksPerYear} a year), over days elapsed</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Writing</span>
        <span class="kpi-value">{fmtHours(totals.core)}</span>
        <span class="kpi-sub">
          {coreWeekly ? `${pct(totals.core, coreTarget)} of writing target ${basisWord}${coreTarget > 0 ? ` (${diff(totals.core, coreTarget)})` : ""} · ` : ""}{pct(totals.core, totals.logged)} of logged
        </span>
      </div>
    </div>

    <!-- Writing hours, and the input share beside it -->
    <h2>Writing hours</h2>
    {#if coreWeekly}
      <p class="muted note">Hours flagged writing, against {fmtHours(coreWeekly)} a working week, {tax.weeksPerYear} a year, spread over every day; and the share of input among the hours marked 📥 Input or 📤 Output, against {inputTarget}%. Each pair of bars is a week; the tick is its target{basis === "full" ? "" : " (a part week's writing, for the days so far)"}.</p>
    {:else}
      <p class="muted note">{fmtHours(totals.core)} flagged writing in this period, {fmtHours(totals.corePerWeek)} a working week. Set a weekly writing target under Planning › Edit targets and settings to track it here. Input is the share of input among the hours marked 📥 Input or 📤 Output, against {inputTarget}%.</p>
    {/if}
    <div class="plan">
      {#if coreWeekly}
        <div class="plan-row" title={`Writing: ${fmtHours(totals.core)} logged, target ${fmtHours(coreTarget)}`}>
          <span class="name">Writing</span>
          <div class="track" aria-hidden="true">
            <div class="bar core-bar" style:width={`${rowScale ? rowScale.core : (100 * totals.core) / Math.max(1, totals.core, coreTarget)}%`}></div>
            {#if coreTarget > 0}<div class="tick" style:left={`${rowScale ? rowScale.at : (100 * coreTarget) / Math.max(1, totals.core, coreTarget)}%`}></div>{/if}
          </div>
          <span class="value">
            <strong>{fmtHours(totals.core)}</strong> of {fmtHours(coreTarget)}
            <span class="muted">· {pct(totals.core, coreTarget)}{coreTarget > 0 ? ` · ${diff(totals.core, coreTarget)}` : ""}</span>
          </span>
          <span class="email muted">{fmtHours(totals.corePerWeek)} a working week on average</span>
        </div>
      {/if}
      <div class="plan-row" title={`Input: ${fmtHours(flowSplit.input)} of ${fmtHours(flowSplit.both)} marked, target ${inputTarget}%`}>
        <span class="name">Input</span>
        <div class="track" aria-hidden="true">
          {#if flowSplit.both > 0}<div class="bar input-bar" style:width={`${rowScale ? rowScale.input : flowSplit.inPct}%`}></div>{/if}
          <div class="tick" style:left={`${rowScale ? rowScale.at : inputTarget}%`}></div>
        </div>
        <span class="value">
          {#if flowSplit.both > 0}
            <strong>{Math.round(flowSplit.inPct)}%</strong> of {inputTarget}%
            <span class="muted">· {points(flowSplit.inPct - inputTarget)}</span>
          {:else}
            <span class="muted">nothing marked</span>
          {/if}
        </span>
        <span class="email muted">
          {#if flowSplit.both > 0}📥 {fmtHours(flowSplit.input)} input · 📤 {fmtHours(flowSplit.output)} output{flowSplit.unset > 0.005 ? ` · ${fmtHours(flowSplit.unset)} not marked, left out` : ""}{:else}Mark entries 📥 Input or 📤 Output in their form to see the share here{/if}
        </span>
      </div>
    </div>
    {#if coreWeeks.length > 1}
      <div class="weeks" role="img" aria-label="Writing hours and input share per week">
        {#each coreWeeks as w (w.start)}
          <div class="wk" title={`Week of ${w.label}: ${fmtHours(w.hours)} writing${w.target ? ` of ${fmtHours(w.target)} (${diff(w.hours, w.target)})` : ""}; input ${w.marked ? `${Math.round(inPctOf(w))}% of ${fmtHours(w.marked)} marked` : "— nothing marked"}${w.partial ? " (part week)" : ""}`}>
            <div class="wk-pair">
              <div class="wk-col">
                <div class="wk-bar" class:met={w.target > 0 && w.hours >= w.target} style:height={`${coreHeight(w)}%`}></div>
                {#if w.target > 0}<div class="wk-tick" style:bottom={`${weekScale ?? (100 * w.target) / coreMax}%`}></div>{/if}
              </div>
              <div class="wk-col">
                {#if w.marked}<div class="wk-bar input" class:met={inPctOf(w) >= inputTarget} style:height={`${inputHeight(w)}%`}></div>{/if}
                <div class="wk-tick" style:bottom={`${inputTickAt}%`}></div>
              </div>
            </div>
            <span class="wk-h"><span>{w.hours ? Math.round(w.hours) : ""}</span><span class="in">{w.marked ? `${Math.round(inPctOf(w))}%` : ""}</span></span>
            <span class="wk-label">{w.label.replace(/ \d{4}$/, "")}</span>
          </div>
        {/each}
      </div>
      <p class="legend muted"><span class="key core"></span> writing hours <span class="key input"></span> input share{weekScale !== null ? " — each against its own target, so the ticks line up" : " (0–100%)"}</p>
    {/if}

    <!-- Plan vs actual -->
    <h2>Plan vs actual</h2>
    <p class="muted note">Bars are hours logged; the tick is the target {basis === "full" ? "for the whole period" : "for the days elapsed"}.</p>
    <div class="plan">
      {#each plan as p (p.area.id)}
        <div class="plan-row" title={`${p.area.label}: ${fmtHours(p.actual)} logged, target ${fmtHours(p.target)}`}>
          <span class="name">{p.area.label}</span>
          <div class="track" aria-hidden="true">
            <div class="bar" style:width={`${(100 * p.actual) / planMax}%`} style:background={areaColor(p.area.id)}></div>
            {#if p.target > 0}<div class="tick" style:left={`${(100 * p.target) / planMax}%`}></div>{/if}
          </div>
          <span class="value">
            <strong>{fmtHours(p.actual)}</strong> of {fmtHours(p.target)}
            <span class="muted">· {pct(p.actual, p.target)}{p.target > 0 ? ` · ${diff(p.actual, p.target)}` : ""}</span>
          </span>
          {#if p.emailTarget > 0 || p.email > 0}
            <span class="email muted">email {fmtHours(p.email)} of {fmtHours(p.emailTarget)}</span>
          {/if}
        </div>
      {/each}
      {#if combo}
        <div class="plan-row combo" title={`${combo.label}: ${fmtHours(combo.actual)} logged, target ${fmtHours(combo.target)}`}>
          <span class="name"><em>{combo.label}</em> <small class="tag">combined</small></span>
          <div class="track thin" aria-hidden="true">
            <div class="stack">
              {#each combo.parts as part (part!.area.id)}
                <span class="seg" style:width={`${(100 * part!.actual) / planMax}%`} style:background={areaColor(part!.area.id)}></span>
              {/each}
            </div>
            {#if combo.target > 0}<div class="tick" style:left={`${(100 * combo.target) / planMax}%`}></div>{/if}
          </div>
          <span class="value">
            <strong>{fmtHours(combo.actual)}</strong> of {fmtHours(combo.target)}
            <span class="muted">· {pct(combo.actual, combo.target)}{combo.target > 0 ? ` · ${diff(combo.actual, combo.target)}` : ""}</span>
          </span>
          <span class="email muted">
            {combo.parts.map((part) => `${part!.area.label} ${fmtHours(part!.actual)}`).join(" + ")}
          </span>
        </div>
      {/if}
    </div>

    <!-- Composition -->
    <h2>Composition</h2>
    <nav class="crumbs" aria-label="Drill-down level">
      {#each trail as t, i (t.key + i)}
        {#if i > 0}<span class="sep" aria-hidden="true">›</span>{/if}
        {#if i < trail.length - 1}
          <button class="crumb" onclick={() => upTo(i)}>{t.label}</button>
        {:else}
          <span class="crumb here" aria-current="location">{t.label}</span>
        {/if}
      {/each}
      <span class="muted crumb-total">{fmtHours(current.hours)}</span>
    </nav>

    {#if !rows.length || current.hours === 0}
      <p class="muted">Nothing logged here in this period.</p>
    {:else}
      <ol class="rows">
        {#each rows as r (r.key)}
          {@const canDrill = drillable(r)}
          <li class="row-line">
            <button
              class="row"
              class:none={r.none}
              disabled={!canDrill}
              onclick={() => drill(r)}
              title={`${r.label}: ${fmtHours(r.hours)}, ${r.count} ${r.count === 1 ? "entry" : "entries"}`}
            >
              <span class="name">
                {r.label}
                {#if r.sub}<small>{r.sub}</small>{/if}
              </span>
              <span class="track" aria-hidden="true">
                <span class="bar" style:width={`${(100 * r.hours) / rowMax}%`} style:background={areaColor(r.areaId)}></span>
              </span>
              <span class="value"><strong>{fmtHours(r.hours)}</strong> <span class="muted">· {pct(r.hours, current.hours)}</span></span>
              <span class="chev" aria-hidden="true">{canDrill ? "›" : ""}</span>
            </button>
            <button class="list-btn" onclick={() => (listing = r)}
                    title={`List the ${r.count} ${r.count === 1 ? "entry" : "entries"} behind ${r.label}`}
                    aria-label={`List the entries behind ${r.label}`}>≡ {r.count}</button>
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
</section>

<dialog bind:this={listDialog} class="entries" onclose={() => (listing = null)}>
  {#if listing}
    <header class="list-head">
      <h2>{listing.label}</h2>
      <span class="muted">{listing.count} {listing.count === 1 ? "entry" : "entries"} · {fmtHours(listing.hours)} · {fmtDay(range.from)} – {fmtDay(range.to)}</span>
      <button class="close" onclick={() => (listing = null)} aria-label="Close">✕</button>
    </header>
    <ol class="entry-list">
      {#each listed as e, i (e.id + i)}
        <li>
          <span class="e-date">{fmtDay(e.entry_date)}</span>
          <span class="e-hours">{fmtHours(e.hours)}</span>
          <span class="e-what">
            {#if whereOf(e)}<span class="e-where">{whereOf(e)}</span>{/if}
            {#if e.description}<span class="e-note">{e.description}</span>{/if}
            {#if e.is_core}<span class="e-core" title="Writing">✍️</span>{/if}
            {#if e.flow}<span class="flow-dot {e.flow}" title={e.flow === "input" ? "Input" : "Output"}></span>{/if}
          </span>
        </li>
      {/each}
    </ol>
  {/if}
</dialog>

<style>
  .time h2 { margin-top: 2.2rem; }
  .filters { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 1rem; }
  .filters button { font-size: 0.88rem; padding: 0.35rem 0.75rem; }
  .filters button.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
  .custom { display: flex; gap: 0.75rem; margin-top: 0.6rem; max-width: 26rem; }
  .custom label { flex: 1; display: grid; gap: 0.2rem; font-family: var(--font-ui); font-size: 0.82rem; color: var(--ink-soft); }
  .period { font-family: var(--font-ui); font-size: 0.88rem; margin: 0.6rem 0 0; }
  .note { font-family: var(--font-ui); font-size: 0.85rem; margin: -0.2rem 0 0.8rem; }

  .core-bar { background: var(--accent); }
  .input-bar { background: var(--flow-input); }
  .flow-dot { display: inline-block; width: 0.55rem; height: 0.55rem; border-radius: 50%; margin-left: 0.3rem; vertical-align: middle; }
  .flow-dot.input { background: var(--flow-input); }
  .flow-dot.output { background: var(--flow-output); }
  .weeks { display: flex; gap: 4px; align-items: flex-end; overflow-x: auto; padding: 0.4rem 0 0.2rem; font-family: var(--font-ui); }
  .wk { flex: 1 0 2.4rem; max-width: 4.4rem; display: grid; justify-items: center; gap: 2px; }
  .wk-pair { display: flex; gap: 2px; width: 100%; }
  .wk-col { position: relative; flex: 1; height: 6rem; background: color-mix(in srgb, var(--panel) 60%, transparent); border-radius: 3px; }
  .wk-bar { position: absolute; left: 12%; right: 12%; bottom: 0; background: color-mix(in srgb, var(--accent) 55%, var(--paper)); border-radius: 3px 3px 0 0; }
  .wk-bar.met { background: var(--accent); }
  .wk-bar.input { background: color-mix(in srgb, var(--flow-input) 55%, var(--paper)); }
  .wk-bar.input.met { background: var(--flow-input); }
  .wk-tick { position: absolute; left: 0; right: 0; border-top: 2px solid var(--ink); }
  .wk-h { display: flex; justify-content: space-around; width: 100%; font-size: 0.66rem; color: var(--ink); min-height: 0.9rem; font-variant-numeric: tabular-nums; }
  .wk-h .in { color: var(--ink-soft); }
  .legend { font-family: var(--font-ui); font-size: 0.75rem; margin: 0.3rem 0 0; display: flex; align-items: center; gap: 0.35rem; }
  .legend .key { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 2px; }
  .legend .key.core { background: var(--accent); }
  .legend .key.input { background: var(--flow-input); margin-left: 0.6rem; }
  .wk-label { font-size: 0.62rem; color: var(--ink-soft); white-space: nowrap; }
  .basis { display: inline-flex; margin-top: 0.35rem; }
  .basis button { font-size: 0.72rem; padding: 0.15rem 0.5rem; border-radius: 0; }
  .basis button:first-child { border-radius: var(--radius) 0 0 var(--radius); }
  .basis button:last-child { border-radius: 0 var(--radius) var(--radius) 0; margin-left: -1px; }
  .basis button.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    gap: 0.75rem;
    margin-top: 1.25rem;
  }
  .kpi {
    display: grid;
    gap: 0.15rem;
    background: var(--panel);
    border-radius: var(--radius);
    padding: 0.8rem 1rem;
    font-family: var(--font-ui);
  }
  .kpi-label { font-size: 0.78rem; color: var(--ink-soft); }
  .kpi-value { font-size: 1.6rem; font-weight: 600; line-height: 1.2; }
  .kpi-sub { font-size: 0.78rem; color: var(--ink-soft); }

  /* shared bar anatomy: thin, rounded data end, anchored to the left */
  .track { position: relative; display: block; height: 10px; background: var(--track); border-radius: 0 4px 4px 0; }
  .bar { position: absolute; inset: 0 auto 0 0; display: block; border-radius: 0 4px 4px 0; min-width: 2px; }

  .plan { display: grid; gap: 0.9rem; font-family: var(--font-ui); font-size: 0.92rem; }
  /* the combined row: set apart, thinner, stacked from its areas' own colours */
  .plan-row.combo { border-top: 1px dashed var(--rule); padding-top: 0.8rem; }
  .plan-row.combo .name { font-weight: 400; }
  .plan-row.combo .tag { font-size: 0.68rem; color: var(--ink-soft); border: 1px solid var(--rule); border-radius: 999px; padding: 0 0.35rem; font-style: normal; }
  .track.thin { height: 6px; }
  .track.thin .tick { top: -5px; bottom: -5px; }
  .stack { position: absolute; inset: 0; display: flex; gap: 2px; }
  .stack .seg { display: block; height: 100%; min-width: 0; }
  .stack .seg:last-child { border-radius: 0 4px 4px 0; }
  .plan-row {
    display: grid;
    grid-template-columns: 7rem 1fr 11rem;
    grid-template-areas: "name track value" ". email email";
    align-items: center;
    column-gap: 0.9rem;
  }
  .plan-row .name { grid-area: name; font-weight: 600; }
  .plan-row .track { grid-area: track; }
  .plan-row .value { grid-area: value; font-variant-numeric: tabular-nums; }
  .plan-row .email { grid-area: email; font-size: 0.8rem; }
  .tick {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    margin-left: -1px;
    background: var(--ink);
  }

  .crumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.35rem;
    font-family: var(--font-ui);
    font-size: 0.92rem;
    margin-bottom: 0.6rem;
  }
  .crumb { background: none; border: none; padding: 0.15rem 0.2rem; color: var(--accent); text-decoration: underline; }
  .crumb.here { font-weight: 600; color: var(--ink); }
  .sep { color: var(--ink-soft); }
  .crumb-total { margin-left: auto; }

  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .row {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(8rem, 16rem) 1fr 9rem 1rem;
    align-items: center;
    column-gap: 0.9rem;
    text-align: left;
    background: none;
    border: none;
    border-radius: var(--radius);
    padding: 0.55rem 0.5rem;
    font-family: var(--font-ui);
    font-size: 0.92rem;
  }
  .row:not(:disabled):hover { background: var(--panel); }
  .row:disabled { cursor: default; opacity: 1; }
  .row .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row .name small { color: var(--ink-soft); margin-left: 0.4rem; font-size: 0.75rem; }
  .row.none .name { color: var(--ink-soft); font-style: italic; }
  .row.none .bar { opacity: 0.45; }
  .row .value { font-variant-numeric: tabular-nums; text-align: right; }
  .chev { color: var(--ink-soft); }
  .row-line { display: flex; align-items: center; gap: 0.3rem; }
  .row-line .row { flex: 1; min-width: 0; }
  .list-btn { flex: none; font-family: var(--font-ui); font-size: 0.75rem; padding: 0.2rem 0.45rem; color: var(--ink-soft); }

  dialog.entries {
    width: min(44rem, calc(100vw - 32px));
    max-height: min(36rem, calc(100vh - 32px));
    border: 1px solid var(--rule);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--ink);
    padding: 0;
    font-family: var(--font-ui);
  }
  dialog.entries[open] { display: flex; flex-direction: column; }
  dialog.entries::backdrop { background: rgb(0 0 0 / 0.35); }
  .list-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.8rem; padding: 0.9rem 1.1rem 0.6rem; border-bottom: 1px solid var(--rule); }
  .list-head h2 { margin: 0; font-size: 1.05rem; }
  .list-head .muted { font-size: 0.8rem; }
  .list-head .close { margin-left: auto; background: none; border: none; font-size: 0.9rem; color: var(--ink-soft); }
  .entry-list { list-style: none; margin: 0; padding: 0.4rem 1.1rem 0.9rem; overflow-y: auto; }
  .entry-list li { display: grid; grid-template-columns: 6.5rem 3.2rem 1fr; gap: 0.6rem; padding: 0.35rem 0; border-bottom: 1px solid var(--rule); font-size: 0.85rem; }
  .entry-list li:last-child { border-bottom: none; }
  .e-date { color: var(--ink-soft); font-variant-numeric: tabular-nums; }
  .e-hours { text-align: right; font-variant-numeric: tabular-nums; }
  .e-what { display: flex; flex-wrap: wrap; gap: 0.15rem 0.5rem; min-width: 0; }
  .e-where { color: var(--ink-soft); }
  .e-note { color: var(--ink); }

  @media (max-width: 40rem) {
    .plan-row {
      grid-template-columns: 1fr auto;
      grid-template-areas: "name value" "track track" "email email";
      row-gap: 0.35rem;
    }
    .row {
      grid-template-columns: 1fr auto 1rem;
      grid-template-areas: "name value chev" "track track track";
      row-gap: 0.35rem;
    }
    .row .name { grid-area: name; }
    .row .track { grid-area: track; }
    .row .value { grid-area: value; }
    .row .chev { grid-area: chev; }
  }
</style>
