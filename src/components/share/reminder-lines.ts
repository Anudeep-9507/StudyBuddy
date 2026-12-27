import type { BuddyAction } from "@/components/buddy/Buddy";
import type { IconName } from "@/components/ui/Icon";
import { formatMinutes } from "@/lib/format";
import type { ReminderFacts, ReminderKind } from "@/lib/share/reminders";

/** Something he says, and the research it comes from when it quotes some. */
interface Line {
  text: string;
  source?: { name: string; href: string };
}

/* Both were read before they were quoted. Say no more than they found: the first is about pupils of 4 to 18 against working
   alone, the second about college courses in science, maths and technology. */
const TOGETHER: Line = {
  text: "A review of 71 studies found that students learn more together than alone.",
  source: { name: "Tenenbaum and colleagues, 2020", href: "https://doi.org/10.1037/edu0000436" },
};
const GROUPS: Line = {
  text: "A study of 39 papers shows science students do better in small groups. Who\u2019s in yours?",
  source: { name: "Springer and colleagues, 1999", href: "https://doi.org/10.3102/00346543069001021" },
};

/** How Buddy brings each one up, the button that takes him up on it, and its title and text in the bell and the pop-ups. */
export const REMINDER: Record<ReminderKind, { lines: (f: ReminderFacts) => Line[]; act: BuddyAction; yes: string; icon: IconName; title: string; body: string }> = {
  keep: {
    lines: () => [{ text: "I\u2019m a book, so\u2026 would you bookmark me?" }, { text: "Psst. Want me one tap away next time?" }],
    act: "wave",
    yes: "Show me how",
    icon: "bookmark",
    title: "Keep StudyBuddy one tap away",
    body: "Add it to your bookmarks or home screen.",
  },
  stats: {
    lines: (f) => [
      { text: `${formatMinutes(f.weekMinutes)} of focus this week! Want a picture of it for your friends?` },
      { text: `A page worth showing: ${formatMinutes(f.weekMinutes)} of focus this week.` },
    ],
    act: "gift",
    yes: "See my week",
    icon: "chart-column",
    title: "Your week makes a good picture",
    body: "Share it with your friends or study group.",
  },
  mate: {
    lines: () => [{ text: "There\u2019s a free seat at our desk. Who would you like there?" }, { text: "Pages turn easier side by side. Know someone to study with?" }, TOGETHER],
    act: "look",
    yes: "Invite a friend",
    icon: "users",
    title: "Study with a friend",
    body: "Send an invite, then sit in a room together.",
  },
  tell: {
    lines: (f) => [{ text: `You studied on ${f.focusDays} days with me. Know someone who\u2019d like that too?` }, { text: "Do you know someone who could use a study buddy?" }, GROUPS],
    act: "nod",
    yes: "Tell a friend",
    icon: "heart",
    title: "Know someone who\u2019d like this?",
    body: "There\u2019s a short message ready to send.",
  },
};

/** They said they bookmarked the site but didn't say that it worked. */
export const CLAIMED: { line: Line; yes: string } = { line: { text: "Did I make it into your bookmarks? I keep wondering." }, yes: "Let me check" };

/** After "Not now". The second time in a row he says how to make it stop. */
export const NO_LINES = ["No problem. Back to the pages.", "Okay! I\u2019ll just be here."];
export const NO_AGAIN = "Got it. You can turn these off in Settings, under Buddy.";
