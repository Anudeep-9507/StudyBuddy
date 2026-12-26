/** Who may see or do something. `known`: study mates, and whoever sits in a private room with you. */
export type Audience = "everyone" | "known" | "friends" | "nobody";

/** What a student shows others, wherever rooms show people. The database applies it (private.view_of()). */
export interface RoomPrivacySettings {
  /** What others call them in rooms. Null for the first name of the account. */
  displayName: string | null;
  name: Audience;
  subject: Audience;
  time: Audience;
  streak: Audience;
  cheer: Audience;
  ask: Audience;
  /** Study mates see whether you study, and where, outside the room you share. */
  showMates: boolean;
}

/** The defaults of the room_privacy table. Change both together. */
export const PRIVACY_DEFAULTS: RoomPrivacySettings = {
  displayName: null,
  name: "everyone",
  subject: "known",
  time: "everyone",
  streak: "everyone",
  cheer: "everyone",
  ask: "everyone",
  showMates: true,
};

export const AUDIENCE_LABEL: Record<Audience, string> = {
  everyone: "Everyone in the room",
  known: "Mates and private rooms",
  friends: "Study mates only",
  nobody: "Nobody",
};

export type PrivacyKey = Exclude<keyof RoomPrivacySettings, "showMates" | "displayName">;

export const PRIVACY_ROWS: { key: PrivacyKey; label: string; hint: string }[] = [
  { key: "name", label: "Name and picture", hint: "Others see \u201cSomeone\u201d instead." },
  { key: "subject", label: "Subject and desk note", hint: "What you\u2019re working on." },
  { key: "time", label: "Study time", hint: "How long you\u2019ve been at it, and your total today. The room\u2019s shared total counts you either way." },
  { key: "streak", label: "Streak and badges", hint: "What you\u2019ve earned so far." },
  { key: "cheer", label: "Cheers and nudges", hint: "Who can send you one." },
  { key: "ask", label: "Pair and friend requests", hint: "Who can send you one." },
];

/** The name is shown to study mates at least: they know it already. */
export const audiencesFor = (key: PrivacyKey): Audience[] => (key === "name" ? ["everyone", "known", "friends"] : ["everyone", "known", "friends", "nobody"]);

type Row = { see_name: string; see_subject: string; see_time: string; see_streak: string; who_cheer: string; who_ask: string; show_mates: boolean; /** Missing before the room_display_name migration. */ room_name?: string | null };

/** Someone who never changed anything has no row. */
export function readPrivacyRow(row: Row | null): RoomPrivacySettings {
  if (!row) return PRIVACY_DEFAULTS;
  return {
    displayName: row.room_name ?? null,
    name: row.see_name as Audience,
    subject: row.see_subject as Audience,
    time: row.see_time as Audience,
    streak: row.see_streak as Audience,
    cheer: row.who_cheer as Audience,
    ask: row.who_ask as Audience,
    showMates: row.show_mates,
  };
}

export const DISPLAY_NAME_MAX = 24;

/** The name as it is saved: no line breaks or invisible characters, single spaces. The table's check says the same. */
export const cleanDisplayName = (text: string): string =>
  text
    .replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, "")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();

/** Why a cleaned name can't be used, or null. An empty one is fine: it means the first name. */
export function displayNameProblem(name: string): string | null {
  if (name === "") return null;
  if ([...name].length > DISPLAY_NAME_MAX) return `Keep it to ${DISPLAY_NAME_MAX} characters.`;
  if (!/[\p{L}\p{N}]/u.test(name)) return "Use at least one letter or number.";
  return null;
}

export type Onlooker = "stranger" | "private" | "mate";

/** Whether someone in that position sees it. private.allows() in SQL says the same. */
export function allows(level: Audience, who: Onlooker): boolean {
  return level === "everyone" || (who === "mate" && level !== "nobody") || (who === "private" && level === "known");
}

/** What a desk shows to someone, in the words the settings use, for the preview there. */
export function seenBy(s: RoomPrivacySettings, who: Onlooker, name: string): string {
  const parts = [allows(s.name, who) ? name : "Someone", allows(s.time, who) ? "focusing for 24 min" : "focusing"];
  if (allows(s.subject, who)) parts.push("your subject");
  if (allows(s.streak, who)) parts.push("your streak");
  return parts.join(", ");
}
