<script module lang="ts">
  // kept while the app is open, so an undo (which reloads the tab) leaves you where you were
  const last = { selected: null as string | null, query: "" };
</script>

<script lang="ts">
  // Meetings: your meeting logs, one series per log (as your .tex files were). A meeting is
  // planned with its agenda — tied, if you like, to its entry on the Week calendar, each
  // leading to the other — and kept with what was discussed and the actions; the actions
  // not yet done go to Week; search across them all; and .tex out and in.
  import RemindButton from "../lib/RemindButton.svelte";
  import { clip } from "../lib/reminders.svelte";
  import type { About } from "../lib/reminders.svelte";
  import {
    loadAll, saveSeries, deleteSeries, saveMeeting, deleteMeeting, importLog, sendToWeek, parseTex, toTex, downloadTex,
    HEADINGS, isObservations, isAction, isOthers, isAgenda, tickField, linesOf, calendarBetween, calendarFor, addToCalendar,
    notesOf, withNote, withoutNote, lineId, loadNotes, saveNote, deleteNote,
  } from "../lib/meetings";
  import type { Series, Meeting, Section, ParsedLog, CalendarEntry, SeriesNote } from "../lib/meetings";
  import BackLink from "../lib/BackLink.svelte";
  import { linkParts, linkLabel } from "../lib/links";
  import { tick, onDestroy } from "svelte";
  import { loadProjects } from "../lib/data";
  import type { Project } from "../lib/data";
  import { loadContacts, saveContact, saveInteraction } from "../lib/network";
  import type { Contact } from "../lib/network";
  import { undoable, undoAction, wasUndone } from "../lib/undo.svelte";
  import { fmtDay, today, weekStart } from "../lib/dates";

  let series = $state<Series[]>([]);
  let meetings = $state<Meeting[]>([]);
  let projects = $state<Project[]>([]);
  let notes = $state<SeriesNote[]>([]); // notes on a series (0091)
  let canNote = $state(true); // false until 0091 is run
  let missing = $state(false);
  let loading = $state(true);
  let error = $state("");
  let selected = $state<string | null>(last.selected);
  let query = $state(last.query);
  let opened = $state(false); // on a phone: the series is showing instead of the list
  let canLink = $state(true); // false until 0064 is run
  let cal = $state(new Map<string, CalendarEntry>()); // the linked calendar entries, by to-do
  let flash = $state<string | null>(null); // a meeting lit up for a moment, arrived at from Week

  // from Week: #/meetings?m=<meeting>&back=…  or  ?new=1&todo=<to-do>&date=…&title=…&back=…
  const arrived = new URLSearchParams(location.hash.split("?")[1] ?? "");
  const back = /^#\/week(\?[\w=&%.-]*)?$/.test(arrived.get("back") ?? "") ? arrived.get("back") : null;
  let goTo = arrived.get("m");
  let fromCalendar = arrived.get("new") && arrived.get("todo")
    ? { todo: arrived.get("todo")!, date: arrived.get("date") ?? today(), title: arrived.get("title") ?? "" } : null;
  if (arrived.size) history.replaceState(null, "", "#/meetings");

  $effect(() => {
    Object.assign(last, { selected, query });
  });

  async function load() {
    try {
      const [all, p, n] = await Promise.all([loadAll(), loadProjects().catch(() => [] as Project[]), loadNotes()]);
      missing = all === null;
      series = all?.series ?? [];
      meetings = all?.meetings ?? [];
      canLink = all?.canLink ?? true;
      projects = p;
      notes = n ?? [];
      canNote = n !== null;
      cal = await calendarFor([...new Set(meetings.map((m) => m.todo_id).filter((x): x is string => !!x))]).catch(() => new Map());
      if (!selected || !series.some((s) => s.id === selected)) selected = series[0]?.id ?? null;
      error = "";
      arrive();
    } catch (e) {
      error = (e as Error).message;
    } finally {
      loading = false;
    }
  }
  load();

  /** Arrived from Week: show that meeting, or start one for that calendar entry. */
  async function arrive() {
    if (goTo) {
      const m = meetings.find((x) => x.id === goTo);
      goTo = null;
      if (!m) return;
      selected = m.series_id;
      query = "";
      opened = true;
      flash = m.id;
      await tick();
      document.querySelector(`[data-meeting="${m.id}"]`)?.scrollIntoView({ block: "center" });
      setTimeout(() => (flash = null), 2500);
    } else if (fromCalendar) {
      const c = fromCalendar;
      fromCalendar = null;
      if (!series.length) return void (error = "Add a series first (+ New series), then come back from the calendar to start its agenda.");
      opened = true;
      newMeeting({ date: c.date, title: c.title, todo: c.todo });
      // its time, to show while you write the agenda
      const found = await calendarFor([c.todo]).catch(() => new Map<string, CalendarEntry>());
      cal = new Map([...cal, ...found]);
    }
  }

  async function act(label: string, run: () => Promise<unknown>, group?: string): Promise<boolean> {
    try {
      await undoable(label, run, group);
      await load();
      return true;
    } catch (e) {
      error = `Not saved: ${(e as Error).message}`;
      return false;
    }
  }

  const current = $derived(series.find((s) => s.id === selected) ?? null);
  const ofSeries = (id: string) => meetings.filter((m) => m.series_id === id);
  const countOf = (id: string) => ofSeries(id).length;
  const lastMet = (id: string) => ofSeries(id)[0]?.met_on ?? null;
  const seriesName = (id: string) => series.find((s) => s.id === id)?.name ?? "";
  /** An agenda item or action, for a reminder on it (0090): its words, and the meeting it is in. */
  const lineAbout = (m: Meeting, heading: string, line: string): About => ({
    kind: isAgenda(heading) ? "agenda" : "action", id: lineId(m.id, heading, line),
    label: `${clip(line, 60)} — ${seriesName(m.series_id)}, ${fmtDay(m.met_on)}`, href: `#/meetings?m=${m.id}`,
  });
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "";

  // ---- search: every word, anywhere in a meeting -----------------------------------------
  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean));
  const haystack = (m: Meeting) =>
    [m.title, m.people, m.met_on, fmtDay(m.met_on), seriesName(m.series_id), ...m.sections.flatMap((s) => [s.heading, s.body, ...Object.values(s.notes ?? {}).flat().map((n) => n.body)])]
      .join(" ").toLowerCase();
  const found = $derived(words.length ? meetings.filter((m) => words.every((w) => haystack(m).includes(w))) : []);
  const noteHay = (n: SeriesNote) => [n.body, n.noted_on, fmtDay(n.noted_on), seriesName(n.series_id), "note"].join(" ").toLowerCase();
  const foundNotes = $derived(words.length ? notes.filter((n) => words.every((w) => noteHay(n).includes(w))) : []);

  // ---- a series ----------------------------------------------------------------------
  let seriesForm = $state<{ id: string | null; name: string; project_id: string | null } | null>(null);
  function editSeries(s: Series | null) {
    seriesForm = { id: s?.id ?? null, name: s?.name ?? "", project_id: s?.project_id ?? null };
  }
  async function keepSeries(ev: SubmitEvent) {
    ev.preventDefault();
    const f = seriesForm!;
    const name = f.name.trim();
    if (!name) return;
    let id = f.id;
    if (await act(f.id ? "Changed meeting series" : "Added meeting series", async () => {
      id = await saveSeries(f.id, { name, headings: HEADINGS, project_id: f.project_id });
    })) {
      seriesForm = null;
      selected = id;
      opened = true;
    }
  }
  function removeSeries(s: Series) {
    const n = countOf(s.id), k = notesIn(s.id).length;
    const what = [n ? `${n} ${n === 1 ? "meeting" : "meetings"}` : "", k ? `${k} ${k === 1 ? "note" : "notes"}` : ""].filter(Boolean).join(" and ");
    if (!confirm(`Delete “${s.name}”${what ? ` and its ${what}` : ""}? (Undo brings it back.)`)) return;
    act("Deleted meeting series", () => deleteSeries(s.id));
  }
  function exportSeries(s: Series) {
    downloadTex(`${s.name.replace(/[\\/:*?"<>|]/g, "")}.tex`, toTex(s, ofSeries(s.id)));
  }

  // ---- a note on the series: a few dated words that are not a meeting (0091) ----------------------
  const notesIn = (id: string) => notes.filter((n) => n.series_id === id);
  let noteForm = $state<{ id: string | null; series_id: string; noted_on: string; body: string } | null>(null);
  async function editSeriesNote(n: SeriesNote | null) {
    noteForm = n ? { id: n.id, series_id: n.series_id, noted_on: n.noted_on, body: n.body }
      : { id: null, series_id: selected ?? "", noted_on: today(), body: "" };
    await tick();
    document.querySelector<HTMLTextAreaElement>(".note-panel textarea")?.focus();
  }
  async function keepSeriesNote() {
    const f = noteForm!;
    const body = f.body.trim();
    if (!body || !f.series_id) return;
    if (await act(f.id ? "Changed a note on a series" : "Added a note on a series",
      () => saveNote(f.id, { series_id: f.series_id, noted_on: f.noted_on || today(), body }))) noteForm = null;
  }
  function removeSeriesNote(n: SeriesNote) {
    if (!confirm(`Delete the note of ${fmtDay(n.noted_on)}? (Undo brings it back.)`)) return;
    act("Deleted a note on a series", () => deleteNote(n.id));
  }
  /** The series' past meetings and its notes, newest first (a note before a meeting on the same day). */
  type Entry = { m: Meeting; n?: undefined } | { n: SeriesNote; m?: undefined };
  const timeline = (id: string): Entry[] => [
    ...ofSeries(id).filter((m) => !upcoming(m)).map((m) => ({ e: { m } as Entry, at: m.met_on, k: 0 })),
    ...notesIn(id).map((n) => ({ e: { n } as Entry, at: n.noted_on, k: 1 })),
  ].sort((a, b) => b.at.localeCompare(a.at) || b.k - a.k).map((x) => x.e);

  // ---- a meeting -----------------------------------------------------------------------
  type Draft = {
    id: string | null; series_id: string; met_on: string; title: string; people: string; sections: Section[];
    todo_id: string | null; newCal: { start: string; end: string } | null; // newCal: add it to the calendar on saving
    row: string | null; // the meeting it is saved to as you type: its id, or a new meeting's once first saved
    group: string; // the undo action every save of this editing belongs to, so they undo as one
    changed: boolean; // saved as you type at least once
  };
  let draft = $state<Draft | null>(null);
  const blankSections = (): Section[] => HEADINGS.map((heading) => ({ heading, body: "" }));
  function newMeeting(from?: { date: string; title: string; todo: string }) {
    leaveDraft();
    choices = null;
    draft = {
      id: null, series_id: selected ?? series[0]?.id ?? "", met_on: from?.date ?? today(), title: from?.title ?? "", people: "",
      sections: blankSections(), todo_id: from?.todo ?? null, newCal: null, row: null, group: crypto.randomUUID(), changed: false,
    };
  }
  function editMeeting(m: Meeting) {
    leaveDraft();
    choices = null;
    draft = {
      id: m.id, series_id: m.series_id, met_on: m.met_on, title: m.title ?? "", people: m.people ?? "",
      sections: structuredClone($state.snapshot(m.sections)), todo_id: m.todo_id ?? null, newCal: null,
      row: m.id, group: crypto.randomUUID(), changed: false,
    };
    sentOf.set(draft.group, JSON.stringify(fieldsOf(draft)));
  }
  const fieldsOf = (d: Draft) => {
    const f = {
      series_id: d.series_id, met_on: d.met_on, title: d.title.trim() || null, people: d.people.trim() || null,
      sections: $state.snapshot(d.sections).map((x) => ({ ...x, body: x.body.replace(/\s+$/, "") })),
    };
    return canLink ? { ...f, todo_id: d.todo_id } : f;
  };
  async function keepMeeting() {
    const d = draft!;
    if (!d.series_id) return void (error = "Pick a series for the meeting.");
    clearTimeout(timer);
    await chain;
    const fields = fieldsOf(d);
    let id = d.row;
    if (await act(d.id ? "Changed meeting" : "Added meeting", async () => {
      if (d.newCal) {
        const todo = await addToCalendar(fields.title ?? seriesName(d.series_id), d.met_on, d.newCal.start, d.newCal.end);
        if (canLink) Object.assign(fields, { todo_id: todo });
      }
      id = await saveMeeting(d.row, fields);
    }, d.group)) {
      if (draft === d) draft = null;
      selected = d.series_id;
      flash = id;
      setTimeout(() => (flash = null), 1500);
    }
  }

  // ---- saved as you type: to the database a moment after you stop (and at once on leaving the tab
  // or the window), and kept on this device meanwhile, so a reload, an undo or a lost connection
  // during a long meeting loses nothing: the editor opens again as you left it ----------------------
  const DRAFT_KEY = "meetings.draft";
  const WAIT_MS = 1500;
  const sentOf = new Map<string, string>(); // what was last saved, by editing (its undo group)
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain: Promise<void> = Promise.resolve(); // one save at a time, so a new meeting is added once
  let autosaved = $state<{ group: string; at?: string; failed?: string } | null>(null);
  const hasWords = (d: Draft) => !!(d.title.trim() || d.people.trim() || d.sections.some((x) => x.body.trim()));

  function autosave(d: Draft | null = draft): Promise<void> {
    clearTimeout(timer);
    if (!d) return chain;
    chain = chain.then(async () => {
      if (!d.series_id || wasUndone(d.group) || (!d.row && !hasWords(d))) return;
      const f = fieldsOf(d);
      const json = JSON.stringify(f);
      if (json === sentOf.get(d.group)) return;
      try {
        await undoable(d.id ? "Changed meeting" : "Added meeting", async () => {
          d.row = await saveMeeting(d.row, f);
        }, d.group);
        sentOf.set(d.group, json);
        d.changed = true;
        // the card behind the editor shows it too, once the editor closes
        meetings = meetings.map((x) => (x.id === d.row ? { ...x, ...f } : x));
        autosaved = { group: d.group, at: new Date().toTimeString().slice(0, 5) };
      } catch (e) {
        autosaved = { group: d.group, failed: (e as Error).message };
      }
    });
    return chain;
  }
  /** Closing the editor, or opening another: what is in it is saved first. */
  function leaveDraft() {
    const d = draft;
    if (!d) return;
    draft = null;
    autosave(d).then(() => { if (d.changed && !d.id) load(); });
  }
  /** Cancel: put the meeting back as it was when the editor opened (a new one: gone). */
  async function cancelDraft() {
    const d = draft!;
    clearTimeout(timer);
    await chain;
    if (d.changed && !confirm(d.id
      ? "Your changes have been saved as you typed. Put the meeting back as it was before you opened it?"
      : "This meeting has been saved as you typed. Delete it?")) return;
    if (draft === d) draft = null;
    if (d.changed) await undoAction(d.group);
  }

  // back after a reload or an undo, or from another tab: the editor as you left it
  try {
    const kept = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (kept?.group && !wasUndone(kept.group)) {
      draft = kept;
      selected = kept.series_id;
      opened = true;
    }
  } catch { /* none kept */ }
  $effect(() => {
    if (!draft) {
      try { localStorage.removeItem(DRAFT_KEY); } catch {}
      return;
    }
    const all = JSON.stringify($state.snapshot(draft));
    try { localStorage.setItem(DRAFT_KEY, all); } catch { /* the database copy still comes */ }
    clearTimeout(timer);
    timer = setTimeout(() => autosave(), WAIT_MS);
  });
  $effect(() => {
    const now = () => { if (document.visibilityState === "hidden") autosave(); };
    document.addEventListener("visibilitychange", now);
    return () => document.removeEventListener("visibilitychange", now);
  });
  onDestroy(() => { autosave(); });

  // ---- add to Network without leaving the meeting editor --------------------------------------
  type NetworkDraft = {
    meetingGroup: string; group: string; contactId: string; created: boolean;
    name: string; institution: string; title: string; email: string; tags: string;
    met_on: string; body: string;
  };
  let networkDialog: HTMLDialogElement;
  let networkForm = $state<NetworkDraft | null>(null);
  let contacts = $state<Contact[]>([]);
  let networkLoading = $state(false);
  let networkBusy = $state(false);
  let networkError = $state("");
  let networkSaved = $state<{ group: string; message: string } | null>(null);

  async function openNetwork(d: Draft) {
    const people = d.people.trim();
    const name = /[,;\n&]|\band\b/i.test(people) ? "" : people;
    networkForm = {
      meetingGroup: d.group, group: crypto.randomUUID(), contactId: "", created: false,
      name, institution: "", title: "", email: "", tags: "",
      met_on: d.met_on, body: d.title.trim() || seriesName(d.series_id),
    };
    const f = networkForm;
    networkError = "";
    networkLoading = true;
    contacts = [];
    await tick();
    networkDialog.showModal();
    try {
      const found = await loadContacts();
      if (networkForm !== f) return;
      contacts = found;
      const matches = found.filter((c) => [c.name, c.other_name, c.alias].some((n) => n?.trim().toLowerCase() === name.toLowerCase()));
      if (matches.length === 1) f.contactId = matches[0].id;
    } catch (e) {
      if (networkForm === f) networkError = `Could not load contacts: ${(e as Error).message}`;
    } finally {
      if (networkForm === f) {
        networkLoading = false;
        await tick();
        if (networkForm === f && networkDialog.open) {
          networkDialog.querySelector<HTMLElement>(f.contactId ? "textarea" : "input[required]")?.focus();
        }
      }
    }
  }

  function keepNetwork(ev: SubmitEvent) {
    ev.preventDefault();
    const f = networkForm;
    if (!f || networkBusy || networkLoading || (f.contactId ? !f.body.trim() : !f.name.trim())) return;
    networkBusy = true;
    networkError = "";
    const name = f.created ? f.name : contacts.find((c) => c.id === f.contactId)?.name ?? f.name.trim();
    // The meeting's autosave uses the same undo mechanism, so queue this action with its saves.
    chain = chain.then(async () => {
      try {
        await undoable(f.contactId && !f.created ? `Noted a meeting with ${name}` : `Added ${name}`, async () => {
          if (!f.contactId) {
            f.contactId = await saveContact(null, {
              name, institution: f.institution.trim() || null, title: f.title.trim() || null,
              email: f.email.trim() || null, tags: [...new Set(f.tags.split(",").map((t) => t.trim()).filter(Boolean))],
            });
            f.created = true;
          }
          if (f.body.trim()) await saveInteraction(null, { contact_id: f.contactId, met_on: f.met_on || null, body: f.body.trim() });
        }, f.group);
        networkSaved = { group: f.meetingGroup, message: `${name} saved to Network` };
        networkDialog.close();
      } catch (e) {
        networkError = `${f.created ? "Person saved, but meeting note was not saved" : "Not saved"}: ${(e as Error).message}`;
      } finally {
        networkBusy = false;
      }
    });
  }

  // ---- the calendar entry: one of the day's meetings in Week, or a new one ----------------------
  let choices = $state<CalendarEntry[] | null>(null);
  async function findOnCalendar() {
    try {
      choices = await calendarBetween(draft!.met_on, draft!.met_on);
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");
  const when = (c: CalendarEntry) => `${fmtDay(c.day)}${c.start ? ` ${hhmm(c.start)}${c.end ? `–${hhmm(c.end)}` : ""}` : ""}`;
  /** To Week, at the meeting's week, with the meeting picked out; Week's Back comes here. */
  function toCalendar(m: Meeting) {
    const c = cal.get(m.todo_id!);
    if (!c) return;
    history.replaceState(null, "", "#/meetings");
    location.hash = `#/week?w=${weekStart(c.day)}&show=${m.todo_id}&agenda=${m.id}`;
  }
  const upcoming = (m: Meeting) => m.met_on >= today();

  // tick boxes: the agenda's items, ticked off on the day, and the actions, ticked off when done
  function tickLine(m: Meeting, si: number, line: string) {
    const s = m.sections[si];
    const field = tickField(s.heading)!;
    const had = s[field] ?? [];
    const next = had.includes(line) ? had.filter((x) => x !== line) : [...had, line];
    const sections = m.sections.map((y, i) => (i === si ? { ...y, [field]: next } : y));
    meetings = meetings.map((x) => (x.id === m.id ? { ...x, sections } : x)); // at once; the reload confirms it
    const what = isAgenda(s.heading) ? "an agenda item" : "an action";
    act(had.includes(line) ? `Unticked ${what}` : `Ticked ${what}`, () => saveMeeting(m.id, { sections }));
    // one of your actions ticked off: a box to say how it went (as in the Logbook), if you like
    if (isAction(s.heading) && !had.includes(line)) openNote(m.id, si, line);
  }

  // ---- comments on your actions, dated, newest first (as on a Logbook action) -----------------
  let noting = $state<{ m: string; si: number; line: string } | null>(null);
  let noteText = $state("");
  const isNoting = (m: Meeting, si: number, line: string) => noting?.m === m.id && noting.si === si && noting.line === line;
  async function openNote(m: string, si: number, line: string) {
    noting = { m, si, line };
    noteText = "";
    await tick();
    document.querySelector<HTMLInputElement>(".note-form input")?.focus();
  }
  function addNote(m: Meeting, si: number, line: string) {
    const body = noteText;
    noting = null;
    noteText = "";
    if (!body.trim()) return;
    const sections = withSection(m, si, (s) => withNote(s, line, body));
    meetings = meetings.map((x) => (x.id === m.id ? { ...x, sections } : x));
    act("Commented on an action", () => saveMeeting(m.id, { sections }));
  }
  function removeNote(m: Meeting, si: number, line: string, at: string) {
    if (!confirm("Delete this comment?")) return;
    const sections = withSection(m, si, (s) => withoutNote(s, line, at));
    meetings = meetings.map((x) => (x.id === m.id ? { ...x, sections } : x));
    act("Deleted a comment", () => saveMeeting(m.id, { sections }));
  }
  const noteKeys = (ev: KeyboardEvent) => { if (ev.key === "Escape") { noting = null; noteText = ""; } };
  function removeMeeting(m: Meeting) {
    if (!confirm(`Delete the meeting of ${fmtDay(m.met_on)}${m.title ? ` (${m.title})` : ""}? (Undo brings it back.)`)) return;
    act("Deleted meeting", () => deleteMeeting(m.id));
  }

  // ---- the actions not yet done ---------------------------------------------------------------
  type Todo = { m: Meeting; si: number; line: string };
  const openOf = (which: (h: string) => boolean): Todo[] => current ? ofSeries(current.id).flatMap((m) => m.sections.flatMap((s, si) =>
    which(s.heading) ? linesOf(s.body).filter((l) => !s.sent?.includes(l)).map((line) => ({ m, si, line })) : [])) : [];
  const toDo = $derived(openOf(isAction)); // yours
  const waiting = $derived(openOf(isOthers)); // others'

  function withSection(m: Meeting, si: number, change: (s: Section) => Section): Section[] {
    return m.sections.map((s, i) => (i === si ? change({ ...s }) : s));
  }
  /** Sent to Week, or ticked off — with, for your own, a comment on how it went (optional). */
  async function handled(t: Todo, toWeek: boolean, comment = "") {
    const note = `From the meeting of ${fmtDay(t.m.met_on)}: ${seriesName(t.m.series_id)}${t.m.title ? ` — ${t.m.title}` : ""}`;
    closing = null;
    closingText = "";
    await act(toWeek ? `Sent “${t.line}” to Week` : `Ticked off “${t.line}”`, async () => {
      if (toWeek) await sendToWeek(t.line, note);
      await saveMeeting(t.m.id, { sections: withSection(t.m, t.si, (s) => withNote({ ...s, sent: [...(s.sent ?? []), t.line] }, t.line, comment)) });
    });
  }
  // ✓ on one of your open actions: first a box for a comment, then Done
  const keyOf = (t: Todo) => `${t.m.id}|${t.si}|${t.line}`;
  let closing = $state<string | null>(null);
  let closingText = $state("");
  async function startClosing(t: Todo) {
    closing = keyOf(t);
    closingText = "";
    await tick();
    document.querySelector<HTMLInputElement>(".close-form input")?.focus();
  }

  // ---- import ----------------------------------------------------------------------------
  type Incoming = ParsedLog & { file: string; into: string | null };
  let incoming = $state<Incoming[] | null>(null);
  let importing = $state(false);
  async function readFiles(ev: Event) {
    const input = ev.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = "";
    const logs: Incoming[] = [];
    for (const f of files) {
      const log = parseTex(await f.text(), f.name);
      const same = series.find((s) => s.name.trim().toLowerCase() === log.name.trim().toLowerCase());
      logs.push({ ...log, file: f.name, into: same?.id ?? null });
    }
    incoming = logs;
  }
  // meetings already there (the same date and title) are not added twice
  const fresh = (l: Incoming) => !l.into ? l.meetings
    : l.meetings.filter((m) => !ofSeries(l.into!).some((x) => x.met_on === m.met_on && (x.title ?? "") === (m.title ?? "")));
  async function doImport() {
    const logs = incoming!;
    importing = true;
    let first: string | null = null;
    const ok = await act(`Imported ${logs.length} meeting ${logs.length === 1 ? "log" : "logs"}`, async () => {
      for (const l of logs) {
        if (l.into) {
          for (const m of fresh(l)) await saveMeeting(null, { ...m, series_id: l.into });
          first ??= l.into;
        } else {
          const id = await importLog(l);
          first ??= id;
        }
      }
    });
    importing = false;
    if (ok) {
      incoming = null;
      selected = first;
    }
  }

  // ---- showing a section's text: lines, "- " bullets (nested by indent), [links](https://…), and a bare
  // web address as a short "link" (the address on hover), as elsewhere in the app ----
  const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const bare = (s: string) => linkParts(s).map((p) => p.url
    ? `<a class="ulink" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(p.url)}">${linkLabel(p.url)}</a>`
    : escapeHtml(p.text!)).join("");
  function inline(s: string): string {
    // [text](url) as its text; the rest, with any bare address in it
    return s.split(/(\[[^\]]*\]\(https?:\/\/[^)\s]+\))/).map((part, i) => {
      if (!(i % 2)) return bare(part);
      const [, t, u] = part.match(/^\[([^\]]*)\]\((.*)\)$/)!;
      return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer">${t ? escapeHtml(t) : "link"}</a>`;
    }).join("");
  }
  function rich(body: string, bullets = false): string {
    let html = "";
    let depth = 0;
    for (const raw of body.split("\n")) {
      if (!raw.trim()) continue;
      // with bullets: a plain line is a bullet too
      const m = raw.match(/^(\s*)-\s+(.*)$/) ?? (bullets ? (["", "", raw.trim()] as unknown as RegExpMatchArray) : null);
      const want = m ? Math.floor(m[1].replace(/\t/g, "  ").length / 2) + 1 : 0;
      while (depth < want) { html += "<ul>"; depth++; }
      while (depth > want) { html += "</ul>"; depth--; }
      html += m ? `<li>${inline(m[2])}</li>` : `<p>${inline(raw.trim())}</p>`;
    }
    while (depth--) html += "</ul>";
    return html;
  }
</script>

{#if back}<BackLink href={back} text="Back to Week" />{/if}

<section class="meetings" class:opened>
  <div class="head">
    <div>
      <span class="eyebrow">Meetings</span>
      <h1>Meeting logs</h1>
    </div>
    {#if !missing}
      <span class="head-acts">
        <label class="file-btn">Import .tex…<input type="file" accept=".tex,text/x-tex" multiple onchange={readFiles} /></label>
        <button class="primary" onclick={() => editSeries(null)}>+ New series</button>
      </span>
    {/if}
  </div>

  {#if error}<p class="error">{error}</p>{/if}

  {#if loading}
    <p class="muted">Loading…</p>
  {:else if missing}
    <p class="muted">Meetings needs its tables first: run <code>web/db/0060_meetings.sql</code> in the Supabase SQL editor, then reload.</p>
  {:else}
    {#if seriesForm}
      <form class="panel series-form" onsubmit={keepSeries}>
        <label>Name <input bind:value={seriesForm.name} required placeholder="e.g. Byeongseong Choi, or General meetings" /></label>
        <label>Project <span class="muted small">(optional)</span>
          <select bind:value={seriesForm.project_id}>
            <option value={null}>None</option>
            {#each projects as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
          </select>
        </label>
        <div class="buttons">
          <button class="primary" type="submit">{seriesForm.id ? "Save" : "Add series"}</button>
          <button type="button" onclick={() => (seriesForm = null)}>Cancel</button>
        </div>
      </form>
    {/if}

    {#if incoming}
      <div class="panel import">
        <h2>Import</h2>
        {#each incoming as l, i (i)}
          {@const n = fresh(l).length}
          <div class="import-row">
            <strong>{l.file}</strong>
            <label>Series name <input bind:value={l.name} disabled={!!l.into} /></label>
            {#if series.length}
              <label>Into
                <select bind:value={l.into}>
                  <option value={null}>A new series</option>
                  {#each series as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
                </select>
              </label>
            {/if}
            <span class="muted small">
              {n} {n === 1 ? "meeting" : "meetings"} to add{l.meetings.length - n ? ` · ${l.meetings.length - n} already there` : ""}{l.meetings.length ? ` · ${fmtDay(l.meetings[l.meetings.length - 1].met_on)} – ${fmtDay(l.meetings[0].met_on)}` : ""}{l.skipped.length ? ` · left out (no date): ${l.skipped.join(", ")}` : ""}
            </span>
          </div>
        {/each}
        <div class="buttons">
          <button class="primary" disabled={importing || !incoming.some((l) => fresh(l).length || !l.into)} onclick={doImport}>{importing ? "Importing…" : "Import"}</button>
          <button onclick={() => (incoming = null)}>Cancel</button>
        </div>
      </div>
    {/if}

    <div class="panes">
      <aside class="list">
        <input type="search" bind:value={query} placeholder="Search all meetings…" aria-label="Search all meetings" />
        <ul>
          {#each series as s (s.id)}
            <li>
              <button class:sel={s.id === selected && !words.length} onclick={() => { selected = s.id; query = ""; opened = true; leaveDraft(); }}>
                <span class="name">{s.name}</span>
                <span class="muted small">{countOf(s.id)} · {lastMet(s.id) ? fmtDay(lastMet(s.id)!) : "none yet"}</span>
              </button>
            </li>
          {/each}
        </ul>
        {#if !series.length}
          <p class="muted small">No series yet. Import your .tex logs, or start a series: one for each person or group you meet regularly, and one for everything else.</p>
        {/if}
      </aside>

      <div class="detail">
        <button class="back" onclick={() => { opened = false; query = ""; }}>← All series</button>
        {#if words.length}
          <h2>{found.length} {found.length === 1 ? "meeting" : "meetings"}{foundNotes.length ? ` and ${foundNotes.length} ${foundNotes.length === 1 ? "note" : "notes"}` : ""} with “{query.trim()}”</h2>
          {#each found as m (m.id)}{@render card(m, true)}{/each}
          {#each foundNotes as n (n.id)}{@render noteCard(n, true)}{/each}
        {:else if current}
          <div class="series-head">
            <div>
              <h2>{current.name}</h2>
              <span class="muted small">{countOf(current.id)} {countOf(current.id) === 1 ? "meeting" : "meetings"}{notesIn(current.id).length ? ` · ${notesIn(current.id).length} ${notesIn(current.id).length === 1 ? "note" : "notes"}` : ""}{current.project_id ? ` · ${projectName(current.project_id)}` : ""}</span>
            </div>
            <span class="tools">
              <button class="primary" onclick={() => newMeeting()}>+ Meeting</button>
              {#if canNote}<button onclick={() => editSeriesNote(null)} title="A few dated words on the series that are not a meeting: an impression of a student's work while reviewing it, say">+ Note</button>{/if}
              <button onclick={() => exportSeries(current)} title="Download as a .tex file, laid out as your logs are">Export .tex</button>
              <button onclick={() => editSeries(current)}>Edit</button>
              <button class="del" onclick={() => removeSeries(current)}>Delete</button>
            </span>
          </div>

          {#if toDo.length || waiting.length}
            <div class="follow">
              {#if toDo.length}
                <div>
                  <span class="eyebrow">My open actions</span>
                  <ul>
                    {#each toDo as t (keyOf(t))}
                      {@const said = notesOf(t.m.sections[t.si], t.line).length}
                      <li class:closing={closing === keyOf(t)}>
                        <span class="what">{t.line} <span class="muted small">· {fmtDay(t.m.met_on)}{said ? ` · 💬 ${said}` : ""}</span>
                          <RemindButton about={lineAbout(t.m, t.m.sections[t.si].heading, t.line)} title={clip(t.line)} /></span>
                        {#if closing === keyOf(t)}
                          <form class="close-form" onsubmit={(ev) => { ev.preventDefault(); handled(t, false, closingText); }}>
                            <input bind:value={closingText} placeholder="Comment (optional): how it went…" aria-label="Comment"
                                   onkeydown={(ev) => { if (ev.key === "Escape") closing = null; }} />
                            <button class="mini primary" type="submit">✓ Done</button>
                            <button class="mini" type="button" onclick={() => (closing = null)}>Cancel</button>
                          </form>
                        {:else}
                          <span class="acts">
                            <button class="mini" title="Add it to this week's to-dos in Week" onclick={() => handled(t, true)}>→ Week</button>
                            <button class="mini" title="Done, or no longer needed: off this list (with a comment, if you like)" onclick={() => startClosing(t)}>✓</button>
                          </span>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
              {#if waiting.length}
                <div>
                  <span class="eyebrow">Waiting on others</span>
                  <ul>
                    {#each waiting as t (`${t.m.id}|${t.si}|${t.line}`)}
                      <li>
                        <span class="what">{t.line} <span class="muted small">· {fmtDay(t.m.met_on)}</span>
                          <RemindButton about={lineAbout(t.m, t.m.sections[t.si].heading, t.line)} title={clip(t.line)} /></span>
                        <span class="acts"><button class="mini" title="Done: off this list" onclick={() => handled(t, false)}>✓</button></span>
                      </li>
                    {/each}
                  </ul>
                </div>
              {/if}
            </div>
          {/if}

          {#if noteForm && !noteForm.id}{@render noteEditor()}{/if}
          {#if draft && !draft.id}{@render editor()}{/if}
          {@const ahead = ofSeries(current.id).filter(upcoming).sort((a, b) => a.met_on.localeCompare(b.met_on))}
          {#if ahead.length}
            <h3 class="group">Coming up</h3>
            {#each ahead as m (m.id)}{@render card(m, false)}{/each}
            {#if ofSeries(current.id).length > ahead.length}<h3 class="group">Past</h3>{/if}
          {/if}
          {#each timeline(current.id) as e (e.m?.id ?? e.n!.id)}
            {#if e.m}{@render card(e.m, false)}{:else}{@render noteCard(e.n!, false)}{/if}
          {/each}
          {#if !countOf(current.id) && !notesIn(current.id).length && !draft && !noteForm}
            <p class="muted">No meetings in this series yet.</p>
          {/if}
        {:else if series.length}
          <p class="muted">Pick a series on the left.</p>
        {/if}
      </div>
    </div>
  {/if}
</section>

<dialog bind:this={networkDialog} aria-labelledby="network-entry-title" onclose={() => (networkForm = null)} oncancel={(ev) => { if (networkBusy) ev.preventDefault(); }}>
  {#if networkForm}
    <h2 id="network-entry-title">Add network entry</h2>
    {#if networkLoading}
      <p class="muted">Loading contacts…</p>
      <button type="button" onclick={() => networkDialog.close()}>Cancel</button>
    {:else}
      <form class="network-form" onsubmit={keepNetwork}>
        {#if networkError}<p class="error" role="alert">{networkError}</p>{/if}
        {#if networkForm.created}
          <p class="small">Person saved: {networkForm.name}</p>
        {:else}
          <label>Person
            <select bind:value={networkForm.contactId} disabled={networkBusy}>
              <option value="">+ New person</option>
              {#each contacts as c (c.id)}
                <option value={c.id}>{c.name}{c.institution ? ` · ${c.institution}` : ""}</option>
              {/each}
            </select>
          </label>
          {#if !networkForm.contactId}
            <label>Name <input bind:value={networkForm.name} required disabled={networkBusy} /></label>
            <div class="network-grid">
              <label>Institution <input bind:value={networkForm.institution} disabled={networkBusy} /></label>
              <label>Title <input bind:value={networkForm.title} disabled={networkBusy} /></label>
              <label>E-mail <input bind:value={networkForm.email} disabled={networkBusy} /></label>
              <label>Tags <input bind:value={networkForm.tags} placeholder="Comma between tags" disabled={networkBusy} /></label>
            </div>
          {/if}
        {/if}
        <label>Meeting date <input type="date" bind:value={networkForm.met_on} disabled={networkBusy} /></label>
        <label>Meeting note {#if !networkForm.contactId}<span class="muted small">(optional)</span>{/if}
          <textarea rows="3" bind:value={networkForm.body} placeholder="Where, and what you talked about" required={!!networkForm.contactId} disabled={networkBusy}></textarea>
        </label>
        <div class="buttons">
          <button class="primary" type="submit" disabled={networkBusy || (networkForm.contactId ? !networkForm.body.trim() : !networkForm.name.trim())}>{networkBusy ? "Saving…" : "Save to Network"}</button>
          <button type="button" disabled={networkBusy} onclick={() => networkDialog.close()}>Cancel</button>
        </div>
      </form>
    {/if}
  {/if}
</dialog>

{#snippet card(m: Meeting, withSeries: boolean)}
  {#if draft?.id === m.id}
    {@render editor()}
  {:else if draft && !draft.id && draft.row === m.id}
    <!-- a new meeting, saved as you type: its editor is above -->
  {:else}
    <article class="meeting" class:ahead={upcoming(m)} class:flash={flash === m.id} data-meeting={m.id}>
      <div class="m-head">
        <span class="date">{fmtDay(m.met_on)}</span>
        {#if upcoming(m)}<span class="badge">{m.met_on === today() ? "Today" : "Upcoming"}</span>{/if}
        {#if m.title}<strong>{m.title}</strong>{/if}
        {#if m.people}<span class="muted small">with {m.people}</span>{/if}
        {#if withSeries}<button class="link small" onclick={() => { selected = m.series_id; query = ""; }}>{seriesName(m.series_id)}</button>{/if}
        {#if m.todo_id}
          {@const c = cal.get(m.todo_id)}
          {#if c}<button class="link small cal" title="Open it on the Week calendar" onclick={() => toCalendar(m)}>📅 {when(c)} ›</button>
          {:else}<span class="muted small">📅 calendar entry gone</span>{/if}
        {/if}
        <span class="tools">
          <RemindButton about={{ kind: "meeting", id: m.id, label: `${seriesName(m.series_id)}, ${fmtDay(m.met_on)}${m.title ? ` — ${m.title}` : ""}`, href: `#/meetings?m=${m.id}` }} />
          <button class="mini" onclick={() => { if (withSeries) { selected = m.series_id; query = ""; } editMeeting(m); }}>Edit</button>
          <button class="mini del" onclick={() => removeMeeting(m)}>Delete</button>
        </span>
      </div>
      {#each m.sections as s, si (si)}
        {#if s.body.trim()}
          <div class="sec" class:own={isObservations(s.heading)}>
            <span class="heading">{s.heading}</span>
            {#if tickField(s.heading)}
              {@const f = tickField(s.heading)!}
              <ul class="agenda">
                {#each linesOf(s.body) as line (line)}
                  <li class:done={s[f]?.includes(line)}>
                    <div class="line">
                      <label><input type="checkbox" checked={!!s[f]?.includes(line)} onchange={() => tickLine(m, si, line)} />
                        <span>{@html inline(line)}</span></label>
                      <RemindButton about={lineAbout(m, s.heading, line)} title={clip(line)} />
                      {#if isAction(s.heading) && !isNoting(m, si, line)}
                        <button class="link small comment-btn" title="Add a dated comment" onclick={() => openNote(m.id, si, line)}>comment</button>
                      {/if}
                    </div>
                    {#if isAction(s.heading)}
                      {#if notesOf(s, line).length}
                        <ul class="thread">
                          {#each notesOf(s, line) as n (n.at)}
                            <li>
                              <span class="when">{fmtDay(n.at.slice(0, 10))}</span>
                              <span class="text">{@html inline(n.body)}</span>
                              <button class="x" aria-label="Delete comment" title="Delete" onclick={() => removeNote(m, si, line, n.at)}>✕</button>
                            </li>
                          {/each}
                        </ul>
                      {/if}
                      {#if isNoting(m, si, line)}
                        <form class="note-form" onsubmit={(ev) => { ev.preventDefault(); addNote(m, si, line); }}>
                          <input bind:value={noteText} placeholder="Comment: how it went, what next…" aria-label="Comment" onkeydown={noteKeys} />
                          <button class="mini" type="submit">Add</button>
                          <button class="mini" type="button" onclick={() => { noting = null; noteText = ""; }}>Skip</button>
                        </form>
                      {/if}
                    {/if}
                  </li>
                {/each}
              </ul>
            {:else}
              <div class="body">{@html rich(s.body, true)}</div>
            {/if}
          </div>
        {/if}
      {/each}
    </article>
  {/if}
{/snippet}

{#snippet noteCard(n: SeriesNote, withSeries: boolean)}
  {#if noteForm?.id === n.id}
    {@render noteEditor()}
  {:else}
  <article class="meeting series-note">
    <div class="m-head">
      <span class="date">{fmtDay(n.noted_on)}</span>
      <span class="note-tag">📝 Note</span>
      {#if withSeries}<button class="link small" onclick={() => { selected = n.series_id; query = ""; }}>{seriesName(n.series_id)}</button>{/if}
      <span class="tools">
        <button class="mini" onclick={() => { if (withSeries) { selected = n.series_id; query = ""; } editSeriesNote(n); }}>Edit</button>
        <button class="mini del" onclick={() => removeSeriesNote(n)}>Delete</button>
      </span>
    </div>
    <div class="body">{@html rich(n.body)}</div>
  </article>
  {/if}
{/snippet}

{#snippet noteEditor()}
  {#if noteForm}
    <form class="panel note-panel" onsubmit={(ev) => { ev.preventDefault(); keepSeriesNote(); }}>
      <div class="row">
        <label>Date <input type="date" bind:value={noteForm.noted_on} required /></label>
        <span class="muted small hint">A note on {seriesName(noteForm.series_id)}, not a meeting: shown among its meetings, by date</span>
      </div>
      <textarea rows="3" bind:value={noteForm.body} aria-label="Note"
                placeholder="e.g. Read the draft of chapter 2: the method is clear now, the results still thin"
                onkeydown={(ev) => { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); keepSeriesNote(); } else if (ev.key === "Escape") noteForm = null; }}></textarea>
      <div class="buttons">
        <button class="primary" type="submit" disabled={!noteForm.body.trim()}>{noteForm.id ? "Save" : "Add note"}</button>
        <button type="button" onclick={() => (noteForm = null)}>Cancel</button>
        <span class="autosave muted">Ctrl+Enter adds it, Esc cancels</span>
      </div>
    </form>
  {/if}
{/snippet}

{#snippet editor()}
  {#if draft}
    <form class="panel meeting-form" onsubmit={(ev) => { ev.preventDefault(); keepMeeting(); }}>
      <div class="row">
        {#if !draft.id && series.length > 1}
          <label>Series
            <select bind:value={draft.series_id}>{#each series as x (x.id)}<option value={x.id}>{x.name}</option>{/each}</select>
          </label>
        {/if}
        <label>Date <input type="date" bind:value={draft.met_on} required onchange={() => (choices = null)} /></label>
        <label class="grow">Title <input bind:value={draft.title} placeholder="e.g. PhD interview, or Bi-weekly meeting" /></label>
        <div class="grow attendee">
          <label>With <input bind:value={draft.people} placeholder="Who was there (optional)" /></label>
          <div class="network-actions">
            <button type="button" class="link small" onclick={() => openNetwork(draft!)}>+ Network entry</button>
            {#if networkSaved?.group === draft.group}<span class="muted small" role="status">{networkSaved.message}</span>{/if}
          </div>
        </div>
      </div>
      {#if canLink}
        <div class="cal-row">
          <span class="sec-head">Calendar</span>
          {#if draft.todo_id}
            {@const c = cal.get(draft.todo_id) ?? choices?.find((x) => x.todo_id === draft!.todo_id)}
            <span>📅 {c ? `${c.title} · ${when(c)}` : "linked to a calendar entry"}</span>
            <button type="button" class="link small" onclick={() => (draft!.todo_id = null)}>Unlink</button>
          {:else if draft.newCal}
            <span>📅 New on {fmtDay(draft.met_on)}</span>
            <input type="time" bind:value={draft.newCal.start} aria-label="Starts" />–<input type="time" bind:value={draft.newCal.end} aria-label="Ends" />
            <button type="button" class="link small" onclick={() => (draft!.newCal = null)}>Cancel</button>
          {:else if choices}
            <span class="choices">
              {#each choices as c (c.todo_id + c.day)}
                <button type="button" class="chip" onclick={() => { draft!.todo_id = c.todo_id; cal = new Map(cal).set(c.todo_id, c); if (!draft!.title) draft!.title = c.title; }}>
                  {hhmm(c.start)} {c.title}</button>
              {:else}<span class="muted small">Nothing on the calendar on {fmtDay(draft.met_on)}.</span>{/each}
              <button type="button" class="link small" onclick={() => (draft!.newCal = { start: "10:00", end: "11:00" })}>+ Add to the calendar</button>
            </span>
          {:else}
            <button type="button" class="link small" onclick={findOnCalendar}>Link to the calendar…</button>
          {/if}
        </div>
      {/if}
      {#each draft.sections as s (s.heading)}
        <label class="sec-edit">
          <span class="sec-head">{s.heading}<span class="muted small">{isAction(s.heading) ? " · one a line, each a tick box; it can go to Week"
            : isOthers(s.heading) ? " · one a line, each a tick box" : isAgenda(s.heading) ? " · one item a line, each a tick box for the day"
            : isObservations(s.heading) ? " · your own comments: how it went, what you noticed"
            : " · one point a line, each a bullet (“  - ” nests one)"}</span></span>
          <textarea rows={isAction(s.heading) || isOthers(s.heading) ? 2 : isAgenda(s.heading) ? 3 : 4} bind:value={s.body}
                    placeholder={isAction(s.heading) ? "e.g. Send the HPC request" : isOthers(s.heading) ? "e.g. RH: check the EQ inputs"
                      : isAgenda(s.heading) ? "e.g. Results on the larger graph"
                      : isObservations(s.heading) ? "e.g. Seemed unsure about the timeline; worth checking in next week" : "e.g. ShakeMap added; layout revised"}></textarea>
        </label>
      {/each}
      <div class="buttons">
        <button class="primary" type="submit">{draft.id ? "Save and close" : "Add meeting"}</button>
        <button type="button" onclick={cancelDraft}>Cancel</button>
        {#if autosaved?.group === draft.group}
          {#if autosaved.failed}<span class="autosave failed" title={autosaved.failed}>Not saved yet (kept on this device; tries again as you type)</span>
          {:else}<span class="autosave muted">Saved as you type · {autosaved.at}</span>{/if}
        {:else}<span class="autosave muted">Saved as you type</span>{/if}
      </div>
    </form>
  {/if}
{/snippet}

<style>
  .head { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .head h1 { margin: 0; }
  .head-acts { display: flex; gap: 0.5rem; align-items: center; }
  .file-btn { border: 1px solid var(--rule); background: var(--panel); border-radius: var(--radius); padding: 0.45rem 0.9rem; cursor: pointer; font-family: var(--font-ui); font-size: 0.9rem; }
  .file-btn input { display: none; }
  .small { font-size: 0.8rem; }
  .autosave { align-self: center; font-size: 0.8rem; }
  .autosave.failed { color: var(--danger, #b00020); }
  .link { background: none; border: none; padding: 0; color: var(--accent); cursor: pointer; font: inherit; }
  .panel { background: var(--panel); border-radius: var(--radius); padding: 0.9rem; display: grid; gap: 0.6rem; margin-bottom: 1rem; }
  .panel h2 { margin: 0; font-size: 1.1rem; }
  .panel label { display: grid; gap: 0.25rem; font-family: var(--font-ui); font-size: 0.85rem; color: var(--ink-soft); }
  .buttons { display: flex; gap: 0.5rem; }
  .import-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr); gap: 0.3rem 0.8rem; align-items: end; padding-bottom: 0.6rem; border-bottom: 1px solid var(--rule); }
  .import-row strong { grid-column: 1 / -1; font-family: var(--font-ui); font-size: 0.88rem; }
  .import-row > span { grid-column: 1 / -1; }

  .panes { display: grid; grid-template-columns: minmax(0, 16rem) minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  .list { position: sticky; top: 4rem; display: grid; gap: 0.5rem; font-family: var(--font-ui); }
  .list ul { list-style: none; margin: 0; padding: 0; }
  .list li button { width: 100%; display: grid; gap: 0.05rem; text-align: left; background: none; border: none; border-radius: var(--radius); padding: 0.45rem 0.55rem; }
  .list li button:hover { background: var(--panel); }
  .list li button.sel { background: var(--panel); box-shadow: inset 3px 0 0 var(--accent); }
  .name { font-weight: 600; font-size: 0.9rem; }
  .back { display: none; margin-bottom: 0.8rem; }

  .series-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 0.6rem; margin-bottom: 0.8rem; }
  .series-head h2 { margin: 0; }
  .tools { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .tools button { font-size: 0.82rem; padding: 0.3rem 0.7rem; }
  .mini { font-size: 0.75rem; padding: 0.15rem 0.5rem; }
  .del { color: var(--danger); }

  .follow { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: 0.8rem 1.2rem; background: var(--panel); border-radius: var(--radius); padding: 0.7rem 0.9rem; margin-bottom: 1rem; }
  .follow ul { list-style: none; margin: 0.3rem 0 0; padding: 0; display: grid; gap: 0.25rem; }
  .follow li { display: flex; gap: 0.5rem; align-items: baseline; justify-content: space-between; font-size: 0.9rem; }
  .follow .acts { display: flex; gap: 0.25rem; flex-shrink: 0; }

  .meeting { border-top: 1px solid var(--rule); padding: 0.8rem 0; display: grid; gap: 0.45rem; }
  .meeting.ahead { background: var(--panel); border-radius: var(--radius); border-top: none; padding: 0.8rem; margin-bottom: 0.5rem; }
  .meeting.flash { animation: lit 2.5s ease-out; }
  @keyframes lit { 0%, 40% { box-shadow: 0 0 0 3px var(--accent); } 100% { box-shadow: 0 0 0 3px transparent; } }
  .badge { font-family: var(--font-ui); font-size: 0.7rem; font-weight: 600; color: var(--accent-ink); background: var(--accent); border-radius: 999px; padding: 0.05rem 0.5rem; }
  .cal { font-family: var(--font-ui); }
  h3.group { font-size: 0.95rem; margin: 1rem 0 0.4rem; color: var(--ink-soft); }
  .agenda { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.2rem; }
  .agenda label { display: flex; gap: 0.45rem; align-items: flex-start; cursor: pointer; font-size: 0.93rem; }
  .agenda input { width: auto; margin-top: 0.25rem; flex-shrink: 0; }
  .agenda li.done .line span { text-decoration: line-through; color: var(--ink-soft); }
  .agenda .line { display: flex; gap: 0.6rem; align-items: baseline; }
  .comment-btn { font-family: var(--font-ui); opacity: 0; flex-shrink: 0; }
  .agenda li:hover .comment-btn, .comment-btn:focus-visible { opacity: 1; }
  @media (hover: none) { .comment-btn { opacity: 1; } }
  .thread { list-style: none; margin: 0.15rem 0 0.2rem 1.4rem; padding: 0 0 0 0.6rem; border-left: 2px solid var(--rule); display: grid; gap: 0.1rem; font-size: 0.86rem; }
  .thread li { display: flex; gap: 0.5rem; align-items: baseline; }
  .thread .when { font-family: var(--font-ui); font-size: 0.75rem; color: var(--ink-soft); font-variant-numeric: tabular-nums; flex-shrink: 0; }
  .thread .text { overflow-wrap: anywhere; }
  .thread .x { background: none; border: none; padding: 0 0.2rem; color: var(--ink-soft); cursor: pointer; font-size: 0.75rem; opacity: 0; }
  .thread li:hover .x, .thread .x:focus-visible { opacity: 1; }
  .note-form, .close-form { display: flex; gap: 0.3rem; align-items: center; }
  .note-form { margin: 0.2rem 0 0.3rem 1.4rem; }
  .note-form input, .close-form input { flex: 1; min-width: 8rem; padding: 0.2rem 0.4rem; font-size: 0.85rem; }
  .follow li.closing { flex-wrap: wrap; }
  .follow li.closing .close-form { flex-basis: 100%; }
  .cal-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; font-size: 0.9rem; }
  .cal-row input[type="time"] { width: auto; padding: 0.2rem 0.3rem; }
  .choices { display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: center; }
  .chip { font-size: 0.8rem; padding: 0.15rem 0.6rem; border-radius: 999px; background: none; font-family: var(--font-ui); }
  .m-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.7rem; }
  .m-head .tools { margin-left: auto; }
  .date { font-family: var(--font-ui); font-size: 0.82rem; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
  .sec { display: grid; grid-template-columns: 9rem minmax(0, 1fr); gap: 0.8rem; }
  .sec.own .body { font-style: italic; color: var(--ink-soft); } /* your own comments, set apart from the record */
  .heading { font-family: var(--font-ui); font-size: 0.78rem; font-weight: 600; color: var(--ink-soft); padding-top: 0.15rem; }
  .body { font-size: 0.93rem; overflow-wrap: anywhere; }
  .body :global(p) { margin: 0 0 0.25rem; }
  .body :global(ul) { margin: 0 0 0.25rem; padding-left: 1.1rem; }
  .body :global(li) { margin: 0.05rem 0; }
  .sec :global(a.ulink) { text-decoration: underline; color: var(--accent); }

  .meeting-form .row { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .meeting-form .row > label:first-child { width: 10rem; }
  .meeting-form .grow { flex: 1; min-width: 12rem; }
  .meeting-form .attendee label { width: 100%; }
  .network-actions { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.6rem; margin-top: 0.3rem; }
  dialog { width: min(32rem, calc(100vw - 32px)); max-height: calc(100vh - 32px); border: 1px solid var(--rule); border-radius: var(--radius); background: var(--paper); color: var(--ink); padding: 1.1rem 1.2rem; }
  dialog::backdrop { background: rgb(0 0 0 / 0.35); }
  dialog h2 { margin: 0 0 0.8rem; font-size: 1.1rem; }
  .network-form { display: grid; gap: 0.6rem; }
  .network-form label { display: grid; gap: 0.2rem; font-family: var(--font-ui); font-size: 0.85rem; color: var(--ink-soft); }
  .network-form p { margin: 0; }
  .network-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 0.6rem; }
  .sec-edit { display: grid; gap: 0.2rem; }
  .series-note { gap: 0.25rem; }
  .series-note .body { font-style: italic; color: var(--ink-soft); }
  .note-tag { font-family: var(--font-ui); font-size: 0.75rem; color: var(--ink-soft); }
  .note-panel .row { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: end; }
  .note-panel .row label { width: 10rem; }
  .note-panel .hint { padding-bottom: 0.45rem; }
  .sec-head { font-family: var(--font-ui); font-size: 0.82rem; font-weight: 600; color: var(--ink-soft); }

  textarea { color: var(--ink); resize: vertical; field-sizing: content; min-height: 2.6rem; }

  @media (max-width: 48rem) {
    .panes { grid-template-columns: 1fr; }
    .list { position: static; }
    .meetings.opened .list, .meetings:not(.opened) .detail { display: none; }
    .back { display: inline-block; }
    .sec { grid-template-columns: 1fr; gap: 0.1rem; }
    .import-row { grid-template-columns: 1fr; }
  }
</style>
