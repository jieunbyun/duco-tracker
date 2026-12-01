// Experiments ("Life is experiments", 0066_experiments.sql): umbrella topics, each
// with subtopics, and notes under either, each note tagged Tip, Hypothesis,
// Practice, Self, Innovation (0067), Modelling (0069) and/or Teaching (0079), and active, dormant (☾, 0082: resting,
// not in play now, but it may come back) or outdated (⊘: it no longer holds);
// a topic or subtopic can be marked outdated too (0070), or dormant (0083). One umbrella topic is the theme of your
// ambitions (0081): always there (made when missing; it cannot be deleted), its title yours to change, and
// its subtopics are the ambitions Pathways ticks its activities for.
// Both topics and notes are in your own order (sort_order 10, 20, 30…).
import { supabase } from "./supabase";

export const TAGS = ["tip", "hypothesis", "practice", "self", "innovation", "modelling", "teaching"] as const;
export type Tag = (typeof TAGS)[number];
export const TAG_LABEL: Record<Tag, string> = {
  tip: "Tip", hypothesis: "Hypothesis", practice: "Practice", self: "Self", innovation: "Innovation", modelling: "Modelling", teaching: "Teaching",
};

/** tags (0068): none needed; they count for everything under the topic. outdated: 0070. dormant: 0083. */
export type Topic = {
  id: string; parent_id: string | null; title: string; tags: Tag[]; outdated: boolean; dormant: boolean; sort_order: number; created_at: string;
  ambitions?: boolean; // the theme of your ambitions (0081)
};
const TOPIC_COLS = "id, parent_id, title, tags, outdated, sort_order, created_at";
/** The topic columns from later SQL files, each dropped (for this visit) when its file is not run yet. */
const topicExtra = new Set(["ambitions", "dormant"]);
const topicCols = () => [TOPIC_COLS, ...topicExtra].join(", ");
const asTopic = (t: Omit<Topic, "dormant"> & { dormant?: boolean }): Topic => ({ ...t, dormant: !!t.dormant });
const NOTE_COLS = "id, topic_id, body, tags, outdated, noted_on, sort_order, created_at";
/** Dormant notes are there once 0082 is run; till then every note is active or outdated. */
let dormancy: boolean | null = null;
const noteCols = () => (dormancy === false ? NOTE_COLS : `${NOTE_COLS}, dormant`);
const asNote = (n: Omit<Note, "dormant"> & { dormant?: boolean }): Note => ({ ...n, dormant: !!n.dormant });

/** A note's, topic's or subtopic's level: active, dormant (☾) or outdated (⊘). */
export type Level = "active" | "dormant" | "outdated";
export const LEVELS: Level[] = ["active", "dormant", "outdated"];
export const LEVEL_LABEL: Record<Level, string> = { active: "Active", dormant: "☾ Dormant", outdated: "⊘ Outdated" };
export const levelOf = (n: { outdated: boolean; dormant?: boolean }): Level => (n.outdated ? "outdated" : n.dormant ? "dormant" : "active");
/** The fields that set a note (or topic) to that level. */
export const levelFields = (l: Level): Pick<Note, "outdated" | "dormant"> => ({ outdated: l === "outdated", dormant: l === "dormant" });
/** "3 notes · 1 dormant · 2 outdated" */
export function noteCount(rows: { outdated: boolean; dormant?: boolean }[]): string {
  const d = rows.filter((n) => levelOf(n) === "dormant").length;
  const o = rows.filter((n) => n.outdated).length;
  return `${rows.length} ${rows.length === 1 ? "note" : "notes"}${d ? ` · ${d} dormant` : ""}${o ? ` · ${o} outdated` : ""}`;
}
export const THEME_TITLE = "Innovation ambitions"; // the theme's first title
export type Note = {
  id: string;
  topic_id: string;
  body: string;
  tags: Tag[];
  outdated: boolean;
  dormant: boolean; // 0082; never with outdated
  noted_on: string;
  sort_order: number;
  created_at: string;
};

async function check<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}

/**
 * Every topic and note. themed: the theme of your ambitions is there (0081 is run); it is made
 * here when it is missing, first among the topics.
 */
export async function loadExperiments(): Promise<{ topics: Topic[]; notes: Note[]; themed: boolean }> {
  const topicsQ = async (): Promise<{ themed: boolean; rows: Topic[] }> => {
    const r = await supabase.from("exp_topic").select(topicCols()).order("sort_order").order("created_at");
    const gone = r.error && [...topicExtra].find((c) => r.error!.message.includes(c));
    if (gone) {
      topicExtra.delete(gone);
      return topicsQ();
    }
    if (r.error) throw new Error(r.error.message);
    return { themed: topicExtra.has("ambitions"), rows: ((r.data ?? []) as unknown as Topic[]).map(asTopic) };
  };
  const notesQ = async (): Promise<Note[]> => {
    const r = await supabase.from("exp_note").select(noteCols()).order("sort_order").order("created_at");
    if (r.error && dormancy !== false && /dormant/.test(r.error.message)) {
      dormancy = false;
      return notesQ();
    }
    if (r.error) throw new Error(r.error.message);
    if (dormancy === null) dormancy = true;
    return ((r.data ?? []) as unknown as Note[]).map(asNote);
  };
  const [t, notes] = await Promise.all([topicsQ(), notesQ()]);
  const topics = t.rows ?? [];
  if (t.themed && !topics.some((x) => x.ambitions)) {
    const top = topics.filter((x) => !x.parent_id);
    const { data, error } = await supabase.from("exp_topic")
      .insert({ title: THEME_TITLE, parent_id: null, tags: ["innovation"], ambitions: true, sort_order: top.length ? Math.min(...top.map((x) => x.sort_order)) - 10 : 0 })
      .select(topicCols()).single();
    if (data) topics.unshift(asTopic(data as unknown as Topic));
    else if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message);
    else return loadExperiments(); // made meanwhile, elsewhere
  }
  return { topics, notes: notes ?? [], themed: t.themed };
}
/** The theme of your ambitions, and its subtopics (the ambitions) in your order. */
export function ambitionsOf(topics: Topic[]): { theme: Topic | null; ambitions: Topic[] } {
  const theme = topics.find((t) => t.ambitions) ?? null;
  const ambitions = theme ? topics.filter((t) => t.parent_id === theme.id).sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)) : [];
  return { theme, ambitions };
}

export async function addTopic(title: string, parent_id: string | null, tags: Tag[], sort_order: number): Promise<Topic> {
  return asTopic(await check<Topic>(supabase.from("exp_topic").insert({ title, parent_id, tags, sort_order }).select(topicCols()).single()));
}
export async function saveTopic(id: string, fields: Partial<Pick<Topic, "title" | "tags" | "outdated" | "dormant" | "sort_order">>): Promise<void> {
  if (!topicExtra.has("dormant")) {
    if (fields.dormant) throw new Error("Dormant topics need web/db/0083_exp_topic_dormant.sql run first, in the Supabase SQL editor.");
    delete fields.dormant;
  }
  await check(supabase.from("exp_topic").update(fields).eq("id", id));
}
/** Its subtopics and every note under them go with it. */
export async function deleteTopic(id: string): Promise<void> {
  await check(supabase.from("exp_topic").delete().eq("id", id));
}

export async function addNote(fields: Pick<Note, "topic_id" | "body" | "tags" | "sort_order">): Promise<Note> {
  return asNote(await check<Note>(supabase.from("exp_note").insert(fields).select(noteCols()).single()));
}
export async function saveNote(id: string, fields: Partial<Pick<Note, "body" | "tags" | "outdated" | "dormant" | "sort_order" | "topic_id">>): Promise<void> {
  if (dormancy === false) {
    if (fields.dormant) throw new Error("Dormant notes need web/db/0082_exp_note_dormant.sql run first, in the Supabase SQL editor.");
    delete fields.dormant;
  }
  await check(supabase.from("exp_note").update({ ...fields, updated_at: new Date().toISOString() }).eq("id", id));
}
export async function deleteNote(id: string): Promise<void> {
  await check(supabase.from("exp_note").delete().eq("id", id));
}

/** The new order as 10, 20, 30…, only the rows whose place changed. */
export function placesOf<T extends { id: string; sort_order: number }>(rows: T[], ids: string[]): { id: string; sort_order: number }[] {
  return ids
    .map((id, i) => ({ id, sort_order: (i + 1) * 10 }))
    .filter((c) => rows.find((r) => r.id === c.id)?.sort_order !== c.sort_order);
}

/** Every word must appear in the note, its topic or subtopic (any order, any case). */
export function matches(text: string, query: string): boolean {
  const hay = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

export function experimentsMarkdown(topics: Topic[], notes: Note[]): string {
  const lines = ["# Life is experiments", ""];
  const notesOf = (t: Topic) => notes.filter((n) => n.topic_id === t.id);
  const note = (n: Note) =>
    `- ${n.outdated ? "~~" : ""}${n.body.replace(/\n/g, "\n  ")}${n.outdated ? "~~ (outdated)" : n.dormant ? " (dormant)" : ""} ` +
    `_[${n.tags.map((t) => TAG_LABEL[t]).join(", ")} · ${n.noted_on}]_`;
  const tagged = (t: Topic) =>
    (t.tags?.length ? ` _[${t.tags.map((x) => TAG_LABEL[x]).join(", ")}]_` : "") + (t.outdated ? " (outdated)" : t.dormant ? " (dormant)" : "");
  for (const t of topics.filter((x) => !x.parent_id)) {
    lines.push(`## ${t.title}${tagged(t)}`, "", ...notesOf(t).map(note));
    for (const s of topics.filter((x) => x.parent_id === t.id)) lines.push("", `### ${s.title}${tagged(s)}`, "", ...notesOf(s).map(note));
    lines.push("");
  }
  return lines.join("\n");
}
