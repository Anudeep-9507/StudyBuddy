/** A topic's note: a title (shown in the Revision table) and a description. The database checks the same limits. */
export interface TopicNote {
  title: string;
  body: string;
}

export const NOTE_TITLE_MAX = 140;
export const NOTE_BODY_MAX = 10000;

export const cleanNote = (n: TopicNote): TopicNote => ({ title: n.title.trim(), body: n.body.trim() });

/** Why a note can't be saved, in words for the student, or null when it can. */
export function noteProblem(n: TopicNote): string | null {
  const { title, body } = cleanNote(n);
  if (!title) return "Give the note a title.";
  if (title.length > NOTE_TITLE_MAX) return `Keep the title under ${NOTE_TITLE_MAX} characters.`;
  if (body.length > NOTE_BODY_MAX) return `Keep the description under ${NOTE_BODY_MAX.toLocaleString("en-US")} characters.`;
  return null;
}
