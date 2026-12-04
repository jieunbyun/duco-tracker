// Reminders (0089_reminder.sql): a few words and a date, on their own or attached to an item anywhere
// in the app. Listed in Week (lib/ReminderList.svelte); set from the ⏰ beside an item (lib/RemindButton.svelte).
//
// The open ones load once and are shared by every tab, so each ⏰ knows its own without asking the
// database; after an undo (which reloads the tab) they load again.
//
// A repeating reminder is one row. Ticking it done moves it to its next date after both today and the
// date it was due, counted from its first date (start_on): a monthly one on the 15th, snoozed to the
// 18th and done then, comes back on the next 15th.
import { supabase } from "./supabase";
import { undo } from "./undo.svelte";
import { addDays, parse, today } from "./dates";
import { fallsOn, lunarOf, hasLunar } from "./repeat";

export type Every = "day" | "week" | "month" | "year" | "lunar_year";
export type AboutKind = "tidy" | "todo" | "exp_note" | "exp_topic" | "project" | "milestone" | "pw_node" | "meeting"
  | "contact" | "reading" | "agenda" | "action";
/** What a reminder is attached to: the item's name and where it opens, as they are now. */
export type About = { kind: AboutKind; id: string; label: string; href: string };

export type Reminder = {
  id: string; title: string; detail: string | null; remind_on: string;
  every: Every | null; step: number; start_on: string; until: string | null;
  is_done: boolean; done_on: string | null;
  about_kind: AboutKind | null; about_id: string | null; about_label: string | null; about_href: string | null;
  created_at: string;
};
export type ReminderFields = {
  title: string; detail: string | null; remind_on: string; every: Every | null; step: number; until: string | null;
};

export const KIND_LABEL: Record<AboutKind, string> = {
  tidy: "small task", todo: "to-do", exp_note: "note", exp_topic: "topic", project: "project", milestone: "milestone",
  pw_node: "Pathways item", meeting: "meeting", contact: "person", reading: "reading",
  agenda: "agenda item", action: "action",
};

const COLS = "id, title, detail, remind_on, every, step, start_on, until, is_done, done_on, about_kind, about_id, about_label, about_href, created_at";

// ---- the shared list -------------------------------------------------------------------
export const reminders = $state({
  enabled: false, // for the planner's owner (set by App): not for a member, nor while previewing one
  open: [] as Reminder[], // not done for good, by date
  missing: false, // 0089 not run yet
  error: "",
});
let loadedAt = -1; // the undo version the list was loaded at
let loading: Promise<void> | null = null;

const byDate = (a: Reminder, b: Reminder) =>
  a.remind_on.localeCompare(b.remind_on) || a.created_at.localeCompare(b.created_at);

/** Load the open reminders, once (and again after an undo, or when asked). */
export function loadReminders(refresh = false): Promise<void> {
  if (!refresh && loading && loadedAt === undo.version) return loading;
  loadedAt = undo.version;
  loading = (async () => {
    const r = await supabase.from("reminder").select(COLS).eq("is_done", false).order("remind_on").order("created_at");
    if (r.error) {
      if (r.error.code === "PGRST205" || r.error.code === "42P01") {
        reminders.missing = true;
        reminders.open = [];
        return;
      }
      reminders.error = r.error.message;
      return;
    }
    reminders.missing = false;
    reminders.error = "";
    reminders.open = r.data as Reminder[];
  })();
  return loading;
}

/** The ones done for good, the latest first (for Show done). */
export async function loadDone(limit = 100): Promise<Reminder[]> {
  const r = await supabase.from("reminder").select(COLS).eq("is_done", true)
    .order("done_on", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(limit);
  if (r.error) throw new Error(r.error.message);
  return r.data as Reminder[];
}

/** The open reminders on one item. */
export function remindersOn(kind: AboutKind, id: string): Reminder[] {
  return reminders.open.filter((r) => r.about_kind === kind && r.about_id === id);
}

/** How many are due today or before. */
export function dueCount(): number {
  const t = today();
  return reminders.open.filter((r) => r.remind_on <= t).length;
}

const MISSING = "Reminders need web/db/0089_reminder.sql run first, in the Supabase SQL editor.";
const NO_LINES = "Reminders on agenda items and actions need web/db/0090_reminder_meeting_lines.sql run first, in the Supabase SQL editor.";
async function check<T>(q: PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.code === "PGRST205" || error.code === "42P01" ? MISSING
    : error.code === "23514" && error.message.includes("about_kind") ? NO_LINES : error.message);
  return data as T;
}
function put(r: Reminder) {
  const rest = reminders.open.filter((x) => x.id !== r.id);
  reminders.open = r.is_done ? rest : [...rest, r].sort(byDate);
}

// ---- writing ---------------------------------------------------------------------------
export async function addReminder(f: ReminderFields, about: About | null = null): Promise<Reminder> {
  const r = await check<Reminder>(supabase.from("reminder").insert({
    ...clean(f), start_on: f.remind_on,
    ...(about ? { about_kind: about.kind, about_id: about.id, about_label: about.label, about_href: about.href } : {}),
  }).select(COLS).single());
  put(r);
  return r;
}

/** Change one; a new date or way of repeating starts its series again from the new date. */
export async function saveReminder(was: Reminder, f: ReminderFields, about?: About | null): Promise<Reminder> {
  const restart = f.remind_on !== was.remind_on || f.every !== was.every || f.step !== was.step;
  const r = await check<Reminder>(supabase.from("reminder").update({
    ...clean(f), ...(restart ? { start_on: f.remind_on } : {}),
    // the item's name and place as they are now (it may have been renamed or moved)
    ...(about ? { about_label: about.label, about_href: about.href } : {}),
  }).eq("id", was.id).select(COLS).single());
  put(r);
  return r;
}

function clean(f: ReminderFields) {
  return {
    title: f.title.trim(), detail: f.detail?.trim() || null, remind_on: f.remind_on,
    every: f.every, step: f.every && f.every !== "lunar_year" ? Math.max(1, Math.min(99, Math.round(f.step) || 1)) : 1,
    until: f.every ? f.until || null : null,
  };
}

/** Done: a one-off is done for good; a repeating one moves on to its next date (or ends). */
export async function doneReminder(was: Reminder): Promise<Reminder> {
  const t = today();
  const next = was.every ? nextDate(was, was.remind_on > t ? was.remind_on : t) : null;
  const r = await check<Reminder>(supabase.from("reminder")
    .update(next ? { remind_on: next, done_on: t } : { is_done: true, done_on: t })
    .eq("id", was.id).select(COLS).single());
  put(r);
  return r;
}

/** Bring a finished one back, on its last date or today. */
export async function reopenReminder(was: Reminder): Promise<Reminder> {
  const r = await check<Reminder>(supabase.from("reminder")
    .update({ is_done: false, done_on: null, remind_on: was.remind_on < today() ? today() : was.remind_on })
    .eq("id", was.id).select(COLS).single());
  put(r);
  return r;
}

/** Put it off to another day (the series it repeats in stays as it was). */
export async function snoozeReminder(was: Reminder, to: string): Promise<Reminder> {
  const r = await check<Reminder>(supabase.from("reminder").update({ remind_on: to }).eq("id", was.id).select(COLS).single());
  put(r);
  return r;
}

export async function deleteReminder(id: string): Promise<void> {
  await check(supabase.from("reminder").delete().eq("id", id));
  reminders.open = reminders.open.filter((x) => x.id !== id);
}

// ---- dates -----------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, "0");
const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate(); // m: 1–12

/** `n` months on from a series' first day, on its day of the month (or the month's last day). */
function monthsOn(start: string, n: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const k = (m - 1) + n;
  const yy = y + Math.floor(k / 12), mm = (k % 12) + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(d, daysInMonth(yy, mm)))}`;
}
const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

/** The series' first date after `after`, while it runs; null when there is none. */
export function nextDate(r: Pick<Reminder, "every" | "step" | "start_on" | "until">, after: string): string | null {
  if (!r.every) return null;
  let out: string | null = null;
  const step = Math.max(1, r.step || 1);
  if (r.every === "day" || r.every === "week") {
    const n = step * (r.every === "week" ? 7 : 1);
    const k = after < r.start_on ? 0 : Math.floor(daysBetween(r.start_on, after) / n) + 1;
    out = addDays(r.start_on, k * n);
  } else if (r.every === "month" || r.every === "year") {
    const n = step * (r.every === "year" ? 12 : 1);
    const [sy, sm] = r.start_on.split("-").map(Number);
    const [ay, am] = after.split("-").map(Number);
    let k = Math.max(0, Math.floor(((ay - sy) * 12 + (am - sm)) / n) - 1);
    while (monthsOn(r.start_on, k * n) <= after) k++;
    out = monthsOn(r.start_on, k * n);
  } else {
    const l = lunarOf(r.start_on);
    if (!l) return null;
    for (let d = addDays(after < r.start_on ? addDays(r.start_on, -1) : after, 1), i = 0; i < 3 * 366; d = addDays(d, 1), i++) {
      if (fallsOn({ every: "lunar_year", month: l.month, day: l.day }, d)) { out = d; break; }
    }
  }
  return out && (!r.until || out <= r.until) ? out : null;
}

const UNIT: Record<Exclude<Every, "lunar_year">, string> = { day: "day", week: "week", month: "month", year: "year" };
/** "every 6 months", "every year on lunar 3/15"; "" for a one-off. */
export function describeEvery(r: Pick<Reminder, "every" | "step" | "start_on">): string {
  if (!r.every) return "";
  if (r.every === "lunar_year") {
    const l = lunarOf(r.start_on);
    return l ? `every year on lunar ${l.month}/${l.day}` : "every year (lunar)";
  }
  const n = Math.max(1, r.step || 1);
  return n === 1 ? `every ${UNIT[r.every]}` : `every ${n} ${UNIT[r.every]}s`;
}

/** The ways of repeating offered first; anything else is "Custom". */
export const PRESETS: { key: string; label: string; every: Every | null; step: number }[] = [
  { key: "", label: "Once", every: null, step: 1 },
  { key: "day:1", label: "Every day", every: "day", step: 1 },
  { key: "week:1", label: "Every week", every: "week", step: 1 },
  { key: "week:2", label: "Every 2 weeks", every: "week", step: 2 },
  { key: "month:1", label: "Every month", every: "month", step: 1 },
  { key: "month:3", label: "Every 3 months", every: "month", step: 3 },
  { key: "month:6", label: "Every 6 months", every: "month", step: 6 },
  { key: "year:1", label: "Every year", every: "year", step: 1 },
  ...(hasLunar ? [{ key: "lunar_year:1", label: "Every year, by the lunar date", every: "lunar_year" as Every, step: 1 }] : []),
];
export const presetKey = (every: Every | null, step: number) =>
  every ? (PRESETS.some((p) => p.key === `${every}:${step}`) ? `${every}:${step}` : "custom") : "";

// ---- quick dates -------------------------------------------------------------------------
/** The day after `from` that is the given weekday (0 = Sunday), a week on if it is that day. */
function nextWeekday(from: string, wd: number): string {
  const d = parse(from).getDay();
  return addDays(from, ((wd - d + 7) % 7) || 7);
}
export function quickDates(): { label: string; date: string }[] {
  const t = today();
  return [
    { label: "Today", date: t },
    { label: "Tomorrow", date: addDays(t, 1) },
    { label: "Next Monday", date: nextWeekday(t, 1) },
    { label: "In 2 weeks", date: addDays(t, 14) },
    { label: "In a month", date: monthsOn(t, 1) },
    { label: "In 3 months", date: monthsOn(t, 3) },
  ];
}

/** A short date: "3 Dec", with the year when it is not this year. */
export function shortDate(iso: string): string {
  const d = parse(iso);
  return d.toLocaleDateString("en-GB", {
    day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  });
}

/** A long text's first line, cut short: a note's name in the list. */
export function clip(text: string, n = 70): string {
  const line = text.trim().split("\n")[0].trim();
  return line.length > n ? `${line.slice(0, n - 1)}…` : line;
}

// ---- where an item opens ------------------------------------------------------------------
/** Small tasks and to-dos move between days: where one is now, to open Week there. */
export async function dayOf(kind: "tidy" | "todo", id: string): Promise<string | null> {
  const r = kind === "tidy"
    ? await supabase.from("tidy").select("day").eq("id", id).maybeSingle()
    : await supabase.from("todo").select("due_on").eq("id", id).maybeSingle();
  if (r.error || !r.data) return null;
  return (r.data as { day?: string; due_on?: string }).day ?? (r.data as { due_on?: string }).due_on ?? null;
}
