<script lang="ts">
  import type { Session } from "@supabase/supabase-js";
  import { supabase, arrival } from "./lib/supabase";
  import { loadTaxonomy } from "./lib/data";
  import { myRole } from "./lib/group";
  import type { Role } from "./lib/group";
  import type { Component } from "svelte";
  import { untrack } from "svelte";
  import Login from "./lib/Login.svelte";
  import SetPassword from "./lib/SetPassword.svelte";
  import { undo, undoLast } from "./lib/undo.svelte";
  import { preview } from "./lib/preview.svelte";
  import { theme, toggleTheme } from "./lib/theme.svelte";
  import { dayBack } from "./lib/dayBack.svelte";
  import BackLink from "./lib/BackLink.svelte";
  import { reminders, loadReminders, dueCount } from "./lib/reminders.svelte";

  // Each tab's code is fetched when the tab is first opened, so the app starts
  // with only what the opening tab needs.
  const views = {
    week: () => import("./views/Week.svelte"),
    day: () => import("./views/Day.svelte"),
    planning: () => import("./views/Planning.svelte"),
    pathways: () => import("./views/Pathways.svelte"),
    supervision: () => import("./views/Supervision.svelte"),
    time: () => import("./views/Time.svelte"),
    reading: () => import("./views/Reading.svelte"),
    cv: () => import("./views/CV.svelte"),
    experiments: () => import("./views/Experiments.svelte"),
    tips: () => import("./views/Tips.svelte"),
    failures: () => import("./views/Failures.svelte"),
    practice: () => import("./views/Practice.svelte"),
    diary: () => import("./views/Diary.svelte"),
    meetings: () => import("./views/Meetings.svelte"),
    budget: () => import("./views/Budget.svelte"),
    network: () => import("./views/Network.svelte"),
    help: () => import("./views/Help.svelte"),
    logbook: () => import("./views/MyLogbook.svelte"),
    projects: () => import("./views/MyProjects.svelte"),
    chart: () => import("./views/MemberPathways.svelte"),
  };
  const labels: Record<keyof typeof views, string> = {
    week: "Week", day: "Day", planning: "Planning", pathways: "Pathways", supervision: "Members", time: "Time", reading: "Reading",
    cv: "CV", experiments: "Experiments", tips: "Tips", failures: "Failures", practice: "Practice", diary: "Diary", meetings: "Meetings", budget: "Budget", network: "Network", help: "Help", logbook: "Logbook", projects: "Projects", chart: "Pathways",
  };
  type Route = keyof typeof views;

  // Who sees which tabs: the planner is yours alone; a member sees only their
  // logbook, projects and their own reading list. You keep a logbook too, for
  // the projects you lead.
  const OWNER: Route[] = ["week", "time", "planning", "experiments", "meetings", "pathways", "budget", "network", "cv", "day", "reading"];
  const SUPERVISOR: Route[] = ["week", "time", "planning", "experiments", "meetings", "pathways", "supervision", "logbook", "budget", "network", "cv", "day", "reading"];
  const MEMBER: Route[] = ["logbook", "projects", "reading"];
  // Tips, Failures, Practice and Diary are now in Experiments, and off the bar; their
  // pages stay, for the links to them (a hypothesis on a milestone opens in Failures)
  const RETIRED: Route[] = ["tips", "failures", "practice", "diary"];

  let session = $state<Session | null>(null);
  let ready = $state(false);
  let role = $state<Role | "none" | null | undefined>(undefined); // undefined: not known yet; null: the planner's owner, no group
  let needsPassword = $state(arrival === "invite" || arrival === "recovery");
  const member = $derived(role === "member");
  // while you preview a member ("See what they see"), their tabs
  const tabs = $derived(member || preview.as ? MEMBER : role === "supervisor" ? SUPERVISOR : OWNER);

  // Hash routing (#/week): no server rewrites needed, and the browser's
  // back button moves between views. Anything else (including the old #/log)
  // opens the first tab. A "?…" after the tab says where to go in it (#/planning?m=<milestone>).
  const fromHash = () => location.hash.replace(/^#\/?/, "").split("?")[0];
  let hash = $state(fromHash());
  // Help is not a tab; it opens from the ? in the header
  const route = $derived<Route>(
    tabs.includes(hash as Route) || ((hash === "help" || RETIRED.includes(hash as Route)) && !member && !preview.as)
      ? (hash as Route) : tabs[0],
  );

  // on a phone the tabs are one row you swipe along: the open one is brought into view
  let navEl = $state<HTMLElement | null>(null);
  $effect(() => {
    void route;
    navEl?.querySelector<HTMLElement>("a.active")?.scrollIntoView({ block: "nearest", inline: "center" });
  });

  $effect(() => {
    const onHash = () => (hash = fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  $effect(() => {
    supabase.auth.getSession().then(({ data }) => {
      session = data.session;
      ready = true;
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      session = s;
      if (event === "PASSWORD_RECOVERY") needsPassword = true;
    });
    return () => data.subscription.unsubscribe();
  });

  $effect(() => {
    if (!session) return void (role = undefined);
    myRole().then((r) => (role = r)).catch(() => (role = null));
  });

  // Settings (week start, targets) load once after sign-in, before any view of the planner.
  let settingsReady = $state(false);
  let settingsError = $state("");
  $effect(() => {
    if (!session || role === undefined) return;
    if (member || role === "none") return void (settingsReady = true);
    loadTaxonomy()
      .then(() => (settingsReady = true))
      .catch((e) => (settingsError = e.message));
  });

  // reminders due today or before: their number on the Week tab, whichever tab is open
  // (and the ⏰ beside items: yours alone, so not for a member, nor while you preview one)
  $effect(() => {
    reminders.enabled = settingsReady && !member && !preview.as && role !== "none";
    if (reminders.enabled) loadReminders().catch(() => {});
  });
  const due = $derived(reminders.enabled ? dueCount() : 0);

  let View = $state<Component | null>(null);
  let viewError = $state("");
  $effect(() => {
    const r = route;
    if (role === undefined || role === "none") return;
    viewError = "";
    views[r]()
      .then((m) => { if (route === r) View = m.default as Component; })
      .catch((e) => (viewError = `Could not load this tab: ${(e as Error).message}`));
  });

  // gone from the Day tab to change an entry: "Back to Day" while you are in its tab
  $effect(() => {
    const r = route;
    untrack(() => {
      if (dayBack.tab && r !== dayBack.tab) dayBack.tab = "";
    });
  });

  // Ctrl/Cmd+Z undoes the latest change, in any tab — unless you are typing
  // or a dialog is open.
  const lastAction = $derived(undo.actions[undo.actions.length - 1] ?? null);
  function keys(ev: KeyboardEvent) {
    if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey || ev.key.toLowerCase() !== "z") return;
    const el = document.activeElement as HTMLElement | null;
    if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
    if (document.querySelector("dialog[open]")) return;
    ev.preventDefault();
    undoLast();
  }
</script>

<svelte:window onkeydown={keys} />

{#if !ready}
  <p class="muted loading">Loading…</p>
{:else if !session}
  <Login />
{:else if needsPassword}
  <SetPassword first={arrival === "invite"} ondone={() => { needsPassword = false; history.replaceState(null, "", location.pathname); hash = ""; }} />
{:else if role === "none"}
  <main class="waiting">
    <h1>Almost there</h1>
    <p>You're signed in as <strong>{session.user.email}</strong>, but you haven't been added to the group yet.
      Once they have, reload this page.</p>
    <button onclick={() => supabase.auth.signOut()}>Sign out</button>
  </main>
{:else}
  {#if preview.as}
    <div class="previewing" role="status">
      <span>Seeing what <strong>{preview.as.display_name}</strong> sees · read-only</span>
      <button onclick={() => { preview.as = null; location.hash = "#/supervision"; }}>Back to your view</button>
    </div>
  {/if}
  <header>
    <nav bind:this={navEl}>
      {#each tabs as key (key)}
        <a href={`#/${key}`} class:active={route === key}>{labels[key]}{#if key === "week" && due}<span class="due"
             title={`${due} reminder${due === 1 ? "" : "s"} due — listed at the top of Week`}
             aria-label={`, ${due} reminder${due === 1 ? "" : "s"} due`}>{due}</span>{/if}</a>
      {/each}
    </nav>
    <div class="tools">
    {#if !member && !preview.as}<a class="help" href="#/help" class:active={route === "help"} title="How the tracker works">?</a>{/if}
    <button class="undo" onclick={undoLast} disabled={!lastAction}
            title={lastAction ? `Undo: ${lastAction.label} (Ctrl+Z)` : "Nothing to undo"}>↶ Undo</button>
    <button class="theme" onclick={toggleTheme} aria-label={theme.value === "dark" ? "Switch to light" : "Switch to dark"}
            title={theme.value === "dark" ? "Switch to light" : "Switch to dark"}>{theme.value === "dark" ? "☀" : "☾"}</button>
    <button onclick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  </header>
  <main>
    {#if settingsError}
      <p class="error">{settingsError}</p>
    {:else if !settingsReady}
      <p class="muted">Loading…</p>
    {:else}
      {#if viewError}
        <p class="error">{viewError}</p>
      {:else if preview.as && route === "reading"}
        <!-- a member's reading list is theirs alone: even you cannot read it -->
        <p class="muted">{preview.as.display_name}'s Reading tab is private to them, so it can't be shown here.
          It works as yours does: their own list of readings, notes and PDFs.</p>
      {:else if View}
        {#key undo.version}<View />{/key}
        {#if dayBack.tab && route === dayBack.tab}<BackLink href={dayBack.href} text={dayBack.text} />{/if}
      {:else}
        <p class="muted">Loading…</p>
      {/if}
    {/if}
  </main>
  {#if undo.toast}
    <div class="undo-toast" role="status">
      <span>{undo.toast}</span>
      {#if lastAction}<button onclick={undoLast}>Undo again</button>{/if}
      <button class="x" aria-label="Dismiss" onclick={() => (undo.toast = null)}>✕</button>
    </div>
  {/if}
{/if}

<style>
  .loading { padding: 2rem 16px; }
  .waiting { max-width: 32rem; margin: 12vh auto 0; padding: 0 16px; }
  header {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.5rem 1rem;
    /* opened from the home screen, the page runs under the notch and the rounded corners: kept clear */
    padding: calc(0.6rem + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0.6rem max(16px, env(safe-area-inset-left));
    background: var(--paper);
    border-bottom: 1px solid var(--rule);
  }
  /* the tabs wrap onto more lines rather than scroll under the buttons; when even
     a short row will not fit beside them, the buttons drop to a line of their own */
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    flex: 1 1 24rem;
    min-width: 0;
    font-family: var(--font-ui);
  }
  .tools { display: flex; align-items: center; gap: 1rem; margin-left: auto; }
  nav a {
    padding: 0.4rem 0.75rem;
    border-radius: var(--radius);
    color: var(--ink-soft);
    text-decoration: none;
    white-space: nowrap;
  }
  nav a .due {
    display: inline-block; min-width: 1.1rem; margin-left: 0.3rem; padding: 0 0.3rem; box-sizing: border-box;
    border-radius: 999px; background: var(--danger); color: #fff; font-size: 0.7rem; line-height: 1.1rem; text-align: center;
  }
  nav a.active {
    background: var(--panel);
    color: var(--ink);
    font-weight: 600;
  }
  .undo { white-space: nowrap; }
  .theme { padding-inline: 0.6rem; line-height: 1; }
  .help {
    display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; border: 1px solid var(--rule);
    color: var(--ink-soft); text-decoration: none; font-family: var(--font-ui); font-weight: 600;
  }
  .help.active, .help:hover { color: var(--ink); border-color: var(--ink-soft); }
  /* a phone: the tabs in one row you swipe along (not three or four lines of them pinned at the
     top), with the buttons, smaller, on the line under them */
  @media (max-width: 40rem) {
    header { gap: 0.35rem; padding-bottom: 0.4rem; }
    nav {
      flex: 1 1 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;
      overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch;
      margin-inline: -0.35rem; /* the first tab's text lines up with the page */
    }
    nav::-webkit-scrollbar { display: none; }
    nav a { padding: 0.35rem 0.6rem; flex: none; }
    .tools { gap: 0.5rem; }
    .tools button { font-size: 0.8rem; padding: 0.25rem 0.6rem; }
    .help { width: 1.75rem; height: 1.75rem; font-size: 0.85rem; }
  }
  .previewing {
    display: flex; flex-wrap: wrap; gap: 0.8rem; align-items: center; justify-content: center; padding: 0.45rem 16px;
    background: var(--accent); color: var(--accent-ink); font-family: var(--font-ui); font-size: 0.88rem;
  }
  .previewing button { font-size: 0.8rem; padding: 0.2rem 0.7rem; }
  .undo-toast {
    position: fixed; left: 50%; bottom: calc(1.2rem + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 30;
    display: flex; gap: 0.7rem; align-items: center; max-width: calc(100vw - 32px);
    padding: 0.55rem 0.8rem 0.55rem 1rem; border-radius: var(--radius); font-family: var(--font-ui); font-size: 0.88rem;
    background: var(--ink); color: var(--paper); box-shadow: 0 6px 20px rgb(0 0 0 / 0.25);
  }
  .undo-toast button { background: none; border: 1px solid var(--paper); color: var(--paper); padding: 0.2rem 0.7rem; font-size: 0.82rem; }
  .undo-toast button.x { border: none; padding: 0.2rem 0.4rem; opacity: 0.8; }
  main {
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.5rem max(16px, env(safe-area-inset-right)) calc(4rem + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
</style>
