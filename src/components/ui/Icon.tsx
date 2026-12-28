import {
  Minus,
  Bell,
  Bookmark,
  BookOpen,
  Bug,
  Calendar,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  Clock,
  Coffee,
  Copy,
  Download,
  Flag,
  Flame,
  Globe,
  GripVertical,
  Heart,
  History,
  House,
  Lightbulb,
  Lock,
  MessageCircle,
  Moon,
  Pause,
  PictureInPicture2,
  Pin,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  Share2,
  SkipForward,
  Smartphone,
  Snowflake,
  Sparkles,
  Square,
  StickyNote,
  Sun,
  Timer,
  Trash2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
  BicepsFlexed,
  Hand,
  PartyPopper,
  Shield,
} from "lucide-react";
import { cx } from "@/lib/cx";

/**
 * The design system's icon names, drawn with lucide-react (24px grid, stroke 2, currentColor).
 * The first group matches the kit's built-in set one for one; the rest are the Lucide icons
 * DESIGN.md assigns to app ideas (settings, search, sessions, streams, chat...).
 */
const ICONS = {
  check: Check,
  alert: CircleAlert,
  clock: Clock,
  flame: Flame,
  snowflake: Snowflake,
  play: Play,
  pause: Pause,
  stop: Square,
  coffee: Coffee,
  later: History,
  skip: SkipForward,
  lock: Lock,
  eye: Eye,
  "eye-off": EyeOff,
  globe: Globe,
  user: User,
  users: Users,
  bell: Bell,
  book: BookOpen,
  chevron: ChevronRight,
  down: ChevronDown,
  x: X,
  plus: Plus,
  house: House,
  calendar: Calendar,
  camera: Camera,
  sparkle: Sparkles,
  "circle-check": CircleCheck,
  timer: Timer,
  phone: Smartphone,
  "folded-page": StickyNote,
  "message-circle": MessageCircle,
  flag: Flag,
  trophy: Trophy,
  "chart-column": ChartColumn,
  settings: Settings,
  search: Search,
  sun: Sun,
  moon: Moon,
  restart: RotateCcw,
  repeat: Repeat,
  copy: Copy,
  trash: Trash2,
  minus: Minus,
  grip: GripVertical,
  more: Ellipsis,
  sound: Volume2,
  "sound-off": VolumeX,
  clap: PartyPopper,
  strong: BicepsFlexed,
  wave: Hand,
  shield: Shield,
  bug: Bug,
  idea: Lightbulb,
  heart: Heart,
  bookmark: Bookmark,
  download: Download,
  pin: Pin,
  share: Share2,
  float: PictureInPicture2,
  "open-in": ExternalLink,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export interface IconProps {
  name: IconName;
  /** Pixels. 16 in chips and small buttons, 20 in buttons and rows, 24 in navigation. */
  size?: number;
  className?: string;
}

/** Decorative icon. Always pair it with a word, or give its button an accessible label. */
export function Icon({ name, size = 16, className }: IconProps) {
  const Glyph = ICONS[name];
  return (
    <Glyph
      className={cx("sb-icon", className)}
      size={size}
      strokeWidth={2}
      aria-hidden="true"
      focusable="false"
    />
  );
}
