/** The public address when the build knows it, else the one it is open at. */
export const siteLink = (): string => (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, "");
export const siteName = (link: string): string => link.replace(/^https?:\/\//, "");

/** What goes along with an invite. The student can change every word before it is sent. */
export const inviteText = (kind: "mate" | "tell", username: string): string =>
  kind === "mate"
    ? `Want to study together? I\u2019m on StudyBuddy. Sign up and add me as a study mate, my username is ${username}.`
    : "I use StudyBuddy to plan my study slots, focus and revise on time. Have a look:";

export const whatsApp = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
