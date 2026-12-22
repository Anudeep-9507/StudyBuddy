import type * as React from 'react';

/** Actions. One primary per view; soft for secondary actions; ghost inside cards and toolbars; danger for destructive actions. */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'soft' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  fullWidth?: boolean;
  /** A built-in icon name, drawn before the label. */
  icon?: IconName;
  /** Makes it a toggle: sets aria-pressed and the selected look. */
  selected?: boolean;
  children?: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

/** A labelled text field with an optional hint or error message. All other props go to the <input>. */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  /** Replaces the hint, turns the border danger and sets aria-invalid. */
  error?: string;
}
export declare function Input(props: InputProps): React.ReactElement;

/** A content container with an optional title, subtitle and header action. */
export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Usually a ghost or soft Button, top right. */
  action?: React.ReactNode;
  /** Swap the border for shadow-card. Use on surface-200 grounds. */
  elevated?: boolean;
  children?: React.ReactNode;
}
export declare function Card(props: CardProps): React.ReactElement;

export interface StreakDay {
  /** Short label shown under the dot, e.g. "M" or "Mon". */
  label: string;
  state: 'done' | 'missed' | 'today' | 'future';
}
/** The current streak count with a dot per recent day. */
export interface StreakTrackerProps {
  count: number;
  days: StreakDay[];
  /** One caption line with tiny beads: the dashboard form. */
  compact?: boolean;
  /** Badge text. Default "Streak". */
  label?: string;
  className?: string;
}
export declare function StreakTracker(props: StreakTrackerProps): React.ReactElement;

/** One task with a due date and a done checkbox. */
export interface DeadlineRowProps {
  title: string;
  /** Pre-formatted, e.g. "Due Fri, 5:00 PM" or "Overdue by 1 day". */
  due?: string;
  subject?: string;
  status?: 'upcoming' | 'soon' | 'overdue' | 'done';
  /** Called when the checkbox changes. Without it the row is read-only. */
  onToggle?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  className?: string;
}
export declare function DeadlineRow(props: DeadlineRowProps): React.ReactElement;

/** Marks a peer study stream that is live now, with an optional viewer count. */
export interface LiveBadgeProps {
  /** Default "Live". */
  label?: string;
  viewers?: number;
  className?: string;
}
export declare function LiveBadge(props: LiveBadgeProps): React.ReactElement;

export type IconName = 'check' | 'alert' | 'clock' | 'flame' | 'play' | 'pause' | 'stop' | 'coffee' | 'later' | 'skip' | 'lock' | 'globe' | 'users' | 'bell' | 'book' | 'chevron' | 'down' | 'x' | 'plus' | 'house' | 'calendar' | 'sparkle';
/** The small built-in icon set (Lucide style). In the app, prefer lucide-react. */
export declare function Icon(props: { name: IconName; size?: number; className?: string }): React.ReactElement;

/** The dashboard's opening: date, greeting and today's commitment as one editorial sentence. */
export interface DayHeaderProps {
  date: string;
  greeting: string;
  goalMinutes: number;
  doneMinutes: number;
  status?: 'on-track' | 'behind' | 'done' | 'not-started';
  /** Shown as a small caption, never as the headline. */
  streak?: number;
  /** Your own sentence; otherwise one is composed from the numbers. */
  sentence?: React.ReactNode;
  className?: string;
}
export declare function DayHeader(props: DayHeaderProps): React.ReactElement;

/** One block of today's plan on the timeline. Render inside <ol class="sb-list">. */
export interface AgendaItemProps {
  time: string;
  kind?: 'session' | 'revision' | 'task' | 'break';
  subject?: string;
  duration?: string;
  title: string;
  status?: 'done' | 'now' | 'next' | 'planned' | 'skipped';
  note?: string;
  selected?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onReschedule?: () => void;
  onSkip?: () => void;
  className?: string;
}
export declare function AgendaItem(props: AgendaItemProps): React.ReactElement;

export interface FocusSegment {
  kind: 'focus' | 'break';
  minutes?: number;
  state?: 'done' | 'current' | 'upcoming';
  /** 0 to 1, for the current segment. */
  progress?: number;
}
/** The focus workspace slab. Controlled: your timer state drives remaining and status. */
export interface FocusTimerProps {
  /** Seconds left in the current segment (or elapsed, for a stopwatch). */
  remaining: number;
  status?: 'idle' | 'running' | 'paused';
  mode?: 'focus' | 'break';
  technique?: string;
  subject?: string;
  topic?: string;
  segments?: FocusSegment[];
  trackLabel?: string;
  breakNote?: string;
  compact?: boolean;
  onStart?: () => void;
  onPause?: () => void;
  onFinish?: () => void;
  onSubjectClick?: () => void;
  className?: string;
}
export declare function FocusTimer(props: FocusTimerProps): React.ReactElement;

/** One topic in the revision inbox. Render inside <ul class="sb-list">. */
export interface RevisionItemProps {
  topic: string;
  subject?: string;
  /** e.g. "Revision 2 of 5". */
  round?: string;
  /** e.g. "21:15", "Today", "2 days", "Tomorrow". */
  when?: string;
  status?: 'due' | 'overdue' | 'upcoming' | 'done';
  onStart?: () => void;
  className?: string;
}
export declare function RevisionItem(props: RevisionItemProps): React.ReactElement;

/** Syllabus coverage as beads (up to 40 units) or a bar, always with a written label. */
export interface CoverageMeterProps {
  total: number;
  studied: number;
  revised: number;
  /** Default "chapters". */
  unit?: string;
  variant?: 'beads' | 'bar';
  showLabel?: boolean;
  className?: string;
}
export declare function CoverageMeter(props: CoverageMeterProps): React.ReactElement;

/** A row in the syllabus tree. Pass child SubjectItems as children with expanded set. */
export interface SubjectItemProps {
  name: string;
  meta?: string;
  level?: 'subject' | 'chapter' | 'topic' | 'subtopic';
  coverage?: CoverageMeterProps;
  status?: 'not-started' | 'studied' | 'revised' | 'due';
  /** Set (true or false) to make the row a disclosure. */
  expanded?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
  className?: string;
}
export declare function SubjectItem(props: SubjectItemProps): React.ReactElement;

export type Presence = 'studying' | 'break' | 'done' | 'away';
export interface AvatarProps { name: string; src?: string; size?: 'sm' | 'md' | 'lg'; presence?: Presence; className?: string }
export declare function Avatar(props: AvatarProps): React.ReactElement;
export interface AvatarStackProps { people: AvatarProps[]; max?: number; total?: number; className?: string }
export declare function AvatarStack(props: AvatarStackProps): React.ReactElement;

/** One accountability partner. Render inside <ul class="sb-list">. */
export interface PartnerItemProps {
  name: string;
  src?: string;
  presence?: Presence;
  activity?: string;
  /** Minutes. */
  progress?: { done: number; goal: number };
  action?: React.ReactNode;
  className?: string;
}
export declare function PartnerItem(props: PartnerItemProps): React.ReactElement;

/** A study group's shared commitment, one bead per member. */
export interface GroupPulseProps {
  name: string;
  members: { name: string; kept: boolean }[];
  commitment?: string;
  className?: string;
}
export declare function GroupPulse(props: GroupPulseProps): React.ReactElement;

/** A live study room row. Render inside <ul class="sb-list">. */
export interface RoomPreviewProps {
  name: string;
  privacy?: 'public' | 'private';
  phase?: 'focus' | 'break';
  phaseLeft?: string;
  people?: AvatarProps[];
  count?: number;
  /** Make Join the primary button (the room you're expected in). */
  primary?: boolean;
  onJoin?: () => void;
  className?: string;
}
export declare function RoomPreview(props: RoomPreviewProps): React.ReactElement;

export type BuddyMood = 'idle' | 'happy' | 'cheer' | 'celebrate' | 'focused' | 'curious' | 'sad' | 'angry' | 'sleepy' | 'love';
/** Buddy, the mascot: the open book from the logo, with ten moods. */
export interface BuddyProps {
  mood?: BuddyMood;
  /** Pixels. Default 96. */
  size?: number;
  /** A one-shot fidget. */
  action?: 'look' | 'flap' | 'hop' | 'stretch' | 'spin';
  walking?: boolean;
  /** Face left. */
  flip?: boolean;
  /** Eyes follow the pointer. */
  trackPointer?: boolean;
  /** A fixed eye offset [x, y] in px, up to about 2.5. */
  look?: [number, number];
  className?: string;
}
export declare function Buddy(props: BuddyProps): React.ReactElement;

export type BuddyEventType = 'welcome' | 'session-start' | 'session-done' | 'goal-done' | 'break' | 'distracted' | 'back' | 'missed-day' | 'behind' | 'revision-due' | 'streak';
/** Buddy with a life of his own: wanders, fidgets, naps, reacts and speaks. Fills its parent's width. */
export interface BuddyCompanionProps {
  /** The app's base mood; events and petting override it for a moment. */
  mood?: BuddyMood;
  /** A new id makes him react, with your own line in say or one of his. */
  event?: { type: BuddyEventType; id: string | number; say?: string } | null;
  /** Say this now. Change sayId to repeat the same line. */
  say?: string;
  sayId?: string | number;
  size?: number;
  /** Stage height in px. Default size + 72. */
  height?: number;
  /** Walk around the stage. Default true. */
  roam?: boolean;
  startX?: number;
  /** Hide speech bubbles. */
  muted?: boolean;
  /** Minimum ms between unprompted lines. Default 45000. */
  chattiness?: number;
  /** Ms without input before he falls asleep. Default 60000. */
  idleTimeout?: number;
  onPet?: () => void;
  className?: string;
}
export declare function BuddyCompanion(props: BuddyCompanionProps): React.ReactElement;

export interface EmptyStateProps { icon?: IconName; title: string; body?: string; action?: React.ReactNode; className?: string }
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;

export interface SkeletonProps { lines?: number; avatar?: boolean; label?: string; className?: string }
export declare function Skeleton(props: SkeletonProps): React.ReactElement;

/** Confirmation before something hard to undo. */
export interface DialogProps {
  open?: boolean;
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  /** Render in place, without the scrim (for documentation). */
  inline?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}
export declare function Dialog(props: DialogProps): React.ReactElement | null;

export interface ToastProps {
  tone?: 'info' | 'reminder' | 'success' | 'danger';
  title: string;
  body?: string;
  action?: React.ReactNode;
  onClose?: () => void;
  className?: string;
}
export declare function Toast(props: ToastProps): React.ReactElement;

declare global {
  interface Window {
    StudyBuddy: {
      Button: typeof Button; Input: typeof Input; Card: typeof Card; Icon: typeof Icon;
      DayHeader: typeof DayHeader; AgendaItem: typeof AgendaItem; FocusTimer: typeof FocusTimer;
      RevisionItem: typeof RevisionItem; SubjectItem: typeof SubjectItem; CoverageMeter: typeof CoverageMeter;
      StreakTracker: typeof StreakTracker; DeadlineRow: typeof DeadlineRow;
      Avatar: typeof Avatar; AvatarStack: typeof AvatarStack; PartnerItem: typeof PartnerItem; GroupPulse: typeof GroupPulse;
      RoomPreview: typeof RoomPreview; LiveBadge: typeof LiveBadge; Buddy: typeof Buddy; BuddyCompanion: typeof BuddyCompanion;
      EmptyState: typeof EmptyState; Skeleton: typeof Skeleton; Dialog: typeof Dialog; Toast: typeof Toast;
    };
  }
}
