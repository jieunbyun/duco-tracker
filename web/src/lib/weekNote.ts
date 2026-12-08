// Keep in mind (0092_week_note.sql): a free note for one week, at the top of Week (lib/WeekNote.svelte).
// One per week, keyed by the week's first day; emptied, it is deleted.
import { supabase } from "./supabase";

export type WeekNote = { id: string; week_on: string; body: string; created_at: string };

const COLS = "id,week_on,body,created_at";
const missing = (code?: string) => code === "PGRST205" || code === "42P01";

/** This week's note, and the latest note of an earlier week (to bring forward); null until 0092 is run. */
export async function loadWeekNote(week: string): Promise<{ note: WeekNote | null; earlier: WeekNote | null } | null> {
  const [a, b] = await Promise.all([
    supabase.from("week_note").select(COLS).eq("week_on", week).maybeSingle(),
    supabase.from("week_note").select(COLS).lt("week_on", week).order("week_on", { ascending: false }).limit(1).maybeSingle(),
  ]);
  for (const r of [a, b]) {
    if (r.error) {
      if (missing(r.error.code)) return null;
      throw new Error(r.error.message);
    }
  }
  return { note: a.data as WeekNote | null, earlier: b.data as WeekNote | null };
}

/** Save the week's note as it now reads; the row, or null once emptied (and so deleted). */
export async function saveWeekNote(id: string | null, week: string, body: string): Promise<WeekNote | null> {
  if (!body.trim()) {
    if (id) {
      const r = await supabase.from("week_note").delete().eq("id", id);
      if (r.error) throw new Error(r.error.message);
    }
    return null;
  }
  const r = id
    ? await supabase.from("week_note").update({ body }).eq("id", id).select(COLS).single()
    // one written meanwhile in another tab or window is taken over, not refused
    : await supabase.from("week_note").upsert({ week_on: week, body }, { onConflict: "user_id,week_on" }).select(COLS).single();
  if (r.error) throw new Error(r.error.message);
  return r.data as WeekNote;
}
