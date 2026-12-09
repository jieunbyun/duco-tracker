// Keep in mind (0092_week_note.sql, 0093_week_note_list.sql): notes at the top of Week (lib/WeekNote.svelte).
// Each shows from the week it was written in (week_on, the week's first day) through every later week until
// archived; archived, it shows greyed in the week it was archived in, and no more after. Emptied, one is deleted.
import { supabase } from "./supabase";

export type WeekNote = { id: string; week_on: string; body: string; created_at: string; archived_on: string | null };

const COLS = "id,week_on,body,created_at,archived_on";
const missing = (code?: string) => code === "PGRST205" || code === "42P01";

/** The notes shown in the week starting `week`, oldest first; null until 0092 is run, "old" until 0093 is. */
export async function loadWeekNotes(week: string): Promise<WeekNote[] | null | "old"> {
  const r = await supabase.from("week_note").select(COLS).lte("week_on", week)
    .or(`archived_on.is.null,archived_on.gte.${week}`).order("created_at");
  if (r.error) {
    if (missing(r.error.code)) return null;
    if (r.error.code === "42703" || /archived_on/.test(r.error.message)) return "old";
    throw new Error(r.error.message);
  }
  return r.data as WeekNote[];
}

/** Save a note as it now reads (a new one from the week starting `week`); the row, or null once emptied (and so deleted). */
export async function saveWeekNote(id: string | null, week: string, body: string): Promise<WeekNote | null> {
  if (!body.trim()) {
    if (id) await deleteWeekNote(id);
    return null;
  }
  const r = id
    ? await supabase.from("week_note").update({ body }).eq("id", id).select(COLS).single()
    : await supabase.from("week_note").insert({ week_on: week, body }).select(COLS).single();
  if (r.error) throw new Error(r.error.message);
  return r.data as WeekNote;
}

/** Archive a note on `day` (null: bring it back). */
export async function archiveWeekNote(id: string, day: string | null): Promise<WeekNote> {
  const r = await supabase.from("week_note").update({ archived_on: day }).eq("id", id).select(COLS).single();
  if (r.error) throw new Error(r.error.message);
  return r.data as WeekNote;
}

export async function deleteWeekNote(id: string): Promise<void> {
  const r = await supabase.from("week_note").delete().eq("id", id);
  if (r.error) throw new Error(r.error.message);
}
