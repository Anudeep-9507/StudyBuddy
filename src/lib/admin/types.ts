/** What the admin_* functions answer (migration admin). Times are ISO strings, days are YYYY-MM-DD. */

export interface AdminDay {
  day: string;
  minutes: number;
}

export type AdminAction =
  | "renamed"
  | "confirmed"
  | "suspended"
  | "unsuspended"
  | "deleted"
  | "exported"
  | "room-renamed"
  | "room-closed"
  | "feedback-deleted"
  | "announced"
  | "announcement-ended"
  | "demo-people-on"
  | "demo-people-off";

export interface AdminLogEntry {
  id: number;
  at: string;
  action: AdminAction;
  detail: string | null;
  admin: string | null;
  studentId: string | null;
  student: string | null;
}

export interface AdminOverview {
  today: string;
  students: number;
  joined: number;
  studied: number;
  studiedBefore: number;
  minutes: number;
  minutesBefore: number;
  focusing: number;
  inRooms: number;
  newFeedback: number;
  unconfirmed: number;
  days: (AdminDay & { students: number })[];
  steps: { confirmed: number; welcomed: number; planned: number; focused: number; returned: number };
  newest: { id: string; name: string; email: string; joined: string }[];
  log: AdminLogEntry[];
}

export const STUDENT_FILTERS = ["all", "studied", "quiet", "unconfirmed", "suspended"] as const;
export type StudentFilter = (typeof STUDENT_FILTERS)[number];

export interface AdminStudentRow {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  email: string;
  joined: string;
  lastActive: string | null;
  weekMinutes: number;
  suspended: boolean;
  confirmed: boolean;
  admin: boolean;
}

export interface AdminStudent extends AdminStudentRow {
  today: string;
  roomName: string | null;
  welcomed: boolean;
  goalMinutes: number;
  timezone: string;
  totalMinutes: number;
  daysStudied: number;
  bestStreak: number;
  subjects: number;
  mates: number;
  blockedBy: number;
  /** The room they sit in now. A private room's name is left out. */
  room: { name: string | null } | null;
  days: AdminDay[];
}

export interface AdminRoom {
  id: string;
  /** Null for a private room. */
  name: string | null;
  private: boolean;
  common: boolean;
  capacity: number;
  created: string;
  seated: number;
  host: { id: string; name: string } | null;
  people: { id: string; name: string; avatarUrl: string | null }[];
}

export interface AdminFeedback {
  id: string;
  sentOn: string;
  kind: string;
  place: string;
  comment: string | null;
  /** Only when they ticked "Share my profile". */
  from: { id: string; name: string; email: string } | null;
}

export interface AdminAnnouncement {
  id: string;
  message: string;
  from: string;
  until: string;
  live: boolean;
}

/** One page of a long list. */
export interface Paged<T> {
  total: number;
  rows: T[];
}
export const PAGE_SIZE = 50;
