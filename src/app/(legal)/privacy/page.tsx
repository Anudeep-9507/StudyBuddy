import type { Metadata } from "next";
import { Detail } from "@/components/legal/Detail";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { GOOGLE_LOGIN } from "@/lib/auth/google";
import { LEGAL } from "@/lib/legal/details";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What StudyBuddy keeps about you, why, where it is stored, who can see it and how to have it deleted.",
};

const Out = ({ href, children }: { href: string; children: string }) => (
  <a className="sb-link" href={href} rel="noreferrer">
    {children}
  </a>
);

/**
 * Every statement here describes what the code does. When a feature starts keeping something new, add it here too.
 * What is said about Google shows only while people can log in with it.
 */
const SECTIONS: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <p>
        StudyBuddy is a study planner for the web, run by <Detail name="operator" />. In this policy, &ldquo;we&rdquo; means
        the operator and &ldquo;you&rdquo; means anyone who visits or uses StudyBuddy. For anything about your privacy, write
        to <Detail name="contactEmail" />.
      </p>
    ),
  },
  {
    id: "what-we-collect",
    title: "Information we collect",
    body: (
      <>
        <h3>Your account</h3>
        <ul>
          <li>Your name and email address.</li>
          <li>Your password, if you sign up with one. Supabase Auth stores it only in hashed form, so we can&rsquo;t read it back.</li>
          {GOOGLE_LOGIN && <li>Your profile picture, if you log in with Google and your Google account has one.</li>}
          <li>Your username, so friends can find you. We make one from your name, and you can change it.</li>
          <li>Your time zone, taken from your browser, so that &ldquo;today&rdquo; means your today.</li>
          <li>When your account was created and when you finished the welcome questions.</li>
        </ul>
        <h3>What you add while studying</h3>
        <ul>
          <li>Subjects, chapters and topics, and how far along each one is.</li>
          <li>Notes on topics, revisions and slots.</li>
          <li>Study slots, repeating schedules and your daily goal.</li>
          <li>Focus sessions: when they started and ended, pauses, what you studied and for how long.</li>
          <li>Revision schedules, due dates and completed revisions.</li>
          <li>What you&rsquo;re working towards, such as an exam or a skill, with its name and date if you give them.</li>
          <li>Tests you track, with their dates and results.</li>
          <li>A history of changes to your slots, timer and daily goal.</li>
          <li>When you were studying, whether you were in a study room, and the daily streak and streak freezes that come from it.</li>
        </ul>
        <h3>Studying with others</h3>
        <ul>
          <li>Friend requests and the study mates you&rsquo;ve accepted.</li>
          <li>Rooms you create or join, or that your focus timer seats you in, the subject and note on your desk, and when you joined, were last there and left.</li>
          <li>Whether you&rsquo;re studying, on a break or away, while you&rsquo;re in a room, and which room you studied in.</li>
          <li>What happens in a room: arrivals, focus and breaks, cheers, nudges, requests to study side by side, and invites you send friends to a room.</li>
          <li>Sprints you join, and whether you finished them.</li>
          <li>Your choices about what others see in rooms, people you block, and people a host removed from a room.</li>
        </ul>
        <p>Study rooms have no camera, microphone or recording.</p>
        <h3>Feedback you send</h3>
        <p>
          The type, the part of StudyBuddy it is about, your comment if you write one, and the day. Unless you tick
          &ldquo;Share my profile&rdquo;, we don&rsquo;t store who sent it. If you do, we keep your account with it and use your name and email
          address to get back to you. Feedback stays when you delete your account, but no longer says who sent it. What you write in the comment is kept
          as you wrote it, so leave out anything that says who you are if you don&rsquo;t want us to know.
        </p>
        <h3>Technical information</h3>
        <p>
          When you log in, Supabase Auth records your IP address and browser type with your session. The services that run
          StudyBuddy also process technical details of each request, such as IP address, browser type, page and time, to deliver
          the site and keep it secure.
        </p>
      </>
    ),
  },
  ...(GOOGLE_LOGIN
    ? [
        {
          id: "google",
          title: "Logging in with Google",
          body: (
            <>
              <p>
                You can log in with Google instead of a password. Google asks you to choose an account, then sends Supabase Auth your
                name, email address, profile picture and Google account identifier. We never see your Google password.
              </p>
              <ul>
                <li>
                  <strong>What we use it for:</strong> creating your account, recognising you when you come back, and showing your name
                  and picture in StudyBuddy.
                </li>
                <li>
                  <strong>Where it is kept:</strong> with your account in Supabase, for as long as you have the account.
                </li>
                <li>
                  <strong>Who sees it:</strong> other people see your name and picture as described in{" "}
                  <a className="sb-link" href="#sharing">
                    What other people can see
                  </a>
                  . Your email address isn&rsquo;t shown to them.
                </li>
              </ul>
              <p>
                We don&rsquo;t ask for access to your Gmail, Google Drive, Google Calendar or contacts. Your picture is loaded from
                Google&rsquo;s servers, so the browser of anyone who sees it sends Google a request for it. You can remove
                StudyBuddy&rsquo;s access at any time in your Google account settings.
              </p>
            </>
          ),
        },
      ]
    : []),
  {
    id: "how-we-use-it",
    title: "How we use your information",
    body: (
      <>
        <p>We use the information above to:</p>
        <ul>
          <li>create your account, log you in and keep the account secure;</li>
          <li>show and save your syllabus, slots, notes, revisions, tests and progress;</li>
          <li>work out due dates, streaks, goals and study time;</li>
          <li>run study rooms, with their shared totals and badges, and show study mates what each other is studying;</li>
          <li>send emails you need for your account, such as confirming your address or resetting your password;</li>
          <li>refuse sign-ups from temporary email addresses;</li>
          <li>find and fix problems, and answer you when you write to us;</li>
          <li>see how many people use StudyBuddy and how much they study, and act when someone misuses it;</li>
          <li>decide what to improve, from the feedback people send.</li>
        </ul>
        <p>
          StudyBuddy has no advertising, advertising trackers or analytics tools. The temporary email check happens inside our own
          database and doesn&rsquo;t send your address to another service.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "What other people can see",
    body: (
      <>
        <p>Your syllabus, notes, slots, revisions, tests and history are for your account only. Some things are shared:</p>
        <ul>
          <li>
            <strong>Anyone logged in who knows your exact username</strong> can find your name and picture and send you a request.
          </li>
          <li>
            <strong>People you have a request with, and accepted study mates,</strong> can read your profile: your name, username,
            picture, time zone and daily goal.
          </li>
          <li>
            <strong>Study mates</strong> also see whether you&rsquo;re studying, the subject, your focus minutes today and whether
            you&rsquo;re in a room, unless you turn that off. A private room&rsquo;s name is shown only to people who have been in
            it.
          </li>
          <li>
            <strong>Anyone logged in</strong> can see public rooms, including the people seated there, as far as those people allow.
            They can join and see what people in the room see. From another room you see the people in The Common Room, too. While you are
            in another room, private ones included, people see you in The Common Room as those settings allow, with the name of the room you
            are in. Nobody gets into a private room by its name.
          </li>
          <li>
            <strong>Starting your focus timer</strong> keeps you in the study room you&rsquo;re in, or seats you in The Common Room,
            which is public. You can turn this off in Settings, which also takes you out of the public room you&rsquo;re in. Your
            seat ends about 5 minutes after you log out or close StudyBuddy. If your timer is still running, it ends when the
            timer does. With your phone locked, you keep it until the round or break you were in is over, and the room can see you as
            studying until then.
          </li>
          <li>
            <strong>People in the same room</strong> see your status, such as focusing or on a break, and what happens there: who
            sat down, took a break, cheered someone or finished a sprint. Unless you change it, they also see your display name
            (your first name, or another name you pick) and picture, how long you&rsquo;ve been studying, your total today, your streak and your badges. Your subject and desk note
            are shown to study mates and in private rooms only.
          </li>
          <li>
            <strong>A cheer</strong> is shown to the whole room, also when it is for one person. A nudge or a request to study side
            by side is shown only to the two of you, but the room sees who does study side by side.
          </li>
        </ul>
        <p>
          In Settings, under Account, &ldquo;What others see in rooms&rdquo; sets who sees your name and picture, subject, study
          time, and streak and badges, and who can cheer you or send you requests: everyone in the room, study mates and private
          rooms, study mates only, or, except for your name, nobody. If you hide your name, others see &ldquo;Someone&rdquo;. A
          room&rsquo;s shared total counts everyone&rsquo;s study time, without saying whose it is. When you block someone, you
          stop seeing each other&rsquo;s name and details in rooms, can&rsquo;t contact each other there, and are no longer study
          mates. They aren&rsquo;t told.
        </p>
        <p>
          The person who created a room is its host. A host can remove people, lock the room, hand it to someone else, and choose
          who invites people and runs the timer. A host sees no more about you than others in the room do.
        </p>
        <p>
          The people who run StudyBuddy have an admin page. It shows them who has an account, with name, username, email address and time zone; when you
          joined and were last active; how long you studied each day, your daily goal and best streak; how many subjects and study mates you have
          and how many people blocked you; and the study room you&rsquo;re in. It doesn&rsquo;t show your subjects, topics, notes or tests, or the
          name of a private room. There they can correct your names, confirm your email address, make the copy of your data you asked for, suspend or
          delete an account, and rename or close a room.
        </p>
        <p>
          They can also access the database itself where that is needed to operate StudyBuddy, fix a problem or answer your
          request. Your notes aren&rsquo;t end-to-end encrypted, so please don&rsquo;t keep passwords or other secrets in them. We
          may also have to disclose information where the law requires it.
        </p>
      </>
    ),
  },
  {
    id: "storage",
    title: "How your data is stored and processed",
    body: (
      <>
        <p>
          StudyBuddy uses Supabase for its database, accounts, account emails and live updates in rooms. Account emails are sent through
          Gmail. Your account and study data
          are stored in a Supabase database hosted in Mumbai, India.
        </p>
        <p>
          The website runs on Vercel, whose servers handle your requests and pass data between your browser and Supabase. These
          servers may be outside your country, including in the United States, so your information may be processed there.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and storage on your device",
    body: (
      <>
        <p>StudyBuddy uses only what it needs to work. There are no advertising or analytics cookies.</p>
        <ul>
          <li>
            <strong>Login cookies.</strong> Set by Supabase Auth to keep you logged in and, for a short time, to finish{" "}
            {GOOGLE_LOGIN ? "a Google login or an emailed link" : "an emailed link"} safely. Logging out removes your session.
            Otherwise they can stay for up to 400 days.
          </li>
          <li>
            <strong>Browser storage.</strong> Keeps your theme, alarm, reminder and Buddy settings, the state of a running timer,
            which reminders have been shown, the announcement you closed and your place in the tour.
            The email you last tried on the login page is kept until you close the tab, to fill it in if you reset your password.
          </li>
          <li>
            <strong>Your own alarm sound.</strong> If you add one, the file stays in this browser and isn&rsquo;t uploaded.
          </li>
        </ul>
        <p>
          Settings kept in the browser stay there after you log out. You can clear them, and the cookies, in your browser&rsquo;s
          settings. Without login cookies you can read public pages but can&rsquo;t log in. Browser notifications appear only if you
          allow them.
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "Third-party services",
    body: (
      <>
        <p>These services process information for StudyBuddy or take part when you use it:</p>
        <ul>
          <li>
            <strong>Supabase:</strong> database, accounts, account emails and live updates.{" "}
            <Out href="https://supabase.com/privacy">Supabase privacy policy</Out>
          </li>
          <li>
            <strong>Google (Gmail):</strong> sends the account emails, so it handles your email address and what the email says.{" "}
            <Out href="https://policies.google.com/privacy">Google privacy policy</Out>
          </li>
          <li>
            <strong>Vercel:</strong> hosting for the website. <Out href="https://vercel.com/legal/privacy-policy">Vercel privacy policy</Out>
          </li>
          {GOOGLE_LOGIN && (
            <li>
              <strong>Google:</strong> login, if you choose it, and the pictures of people who did.{" "}
              <Out href="https://policies.google.com/privacy">Google privacy policy</Out>
            </li>
          )}
        </ul>
        <p>Some pages link to other websites, such as research papers. Their own policies apply there.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <>
        <p>
          The live site uses an encrypted connection (HTTPS). Database rules limit each account to its own study data, apart from
          what is shared as described above. Passwords are stored in hashed form.
        </p>
        <p>
          No online service can promise complete security. Use a password you don&rsquo;t use anywhere else, log out on shared
          computers, and write to us straight away if you think someone else has used your account.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <ul>
        <li>Your account and study data are kept while you have an account.</li>
        <li>
          When you delete something in the app, it is removed from the live database. Related records can remain: for example, time
          you studied still counts after you delete its topic, and your history still names it.
        </li>
        <li>Rooms that have been empty for a day are deleted automatically. Your study time stays.</li>
        <li>
          Arrivals, cheers, nudges and other news in a room, requests to study side by side, and room invites, are deleted after a day in the same
          way. Finished sprints are kept while you have an account, because they count for your badges.
        </li>
        <li>
          What an admin does with an account is written down, with the day and time. When the account is deleted, that record no longer says whose it was.
        </li>
        <li>
          Technical logs and any backups are kept by Supabase and Vercel for periods they set, so copies can remain there for a time
          after the live data is gone.
        </li>
      </ul>
    ),
  },
  {
    id: "your-rights",
    title: "Your choices and rights",
    body: (
      <>
        <p>In the app, you can:</p>
        <ul>
          <li>see, change and delete your subjects, chapters, topics and tests, and change or clear your notes;</li>
          <li>change your goals, slots, revision schedules and username;</li>
          <li>choose what others see of you in rooms, and block people;</li>
          <li>end friendships, leave private rooms and close rooms you created;</li>
          <li>delete your account.</li>
        </ul>
        <p>
          Some things can&rsquo;t be done in the app yet. Write to <Detail name="contactEmail" /> to ask for a copy of your data, to
          correct your name, email address or picture, or to delete something you can&rsquo;t delete yourself. We aim to answer within{" "}
          <Detail name="responseTime" />.
        </p>
        <p>
          The law where you live may give you more rights, such as objecting to how your data is used or complaining to a data
          protection authority.
        </p>
      </>
    ),
  },
  {
    id: "deletion",
    title: "Deleting your account",
    body: (
      <>
        <p>
          You can delete your account at any time in Settings, under Account, then Advanced. Choose &ldquo;Delete account&rdquo; and confirm once.
        </p>
        <ul>
          <li>
            Your login, profile, study data, friendships and the rooms you created are deleted from the live database straight away.
            This can&rsquo;t be undone, so ask us for a copy first if you want one.
          </li>
          <li>Logs and backups follow the periods described above.</li>
          <li>To remove what is stored on your device, clear StudyBuddy&rsquo;s site data in your browser.</li>
          <li>
            If you can&rsquo;t log in, write to <Detail name="contactEmail" /> from the email address on your account and we&rsquo;ll
            delete it for you. We may ask you to confirm that the account is yours.
          </li>
        </ul>
        {GOOGLE_LOGIN && (
          <p>Removing StudyBuddy from your Google account stops Google logins but doesn&rsquo;t delete your StudyBuddy account.</p>
        )}
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        You must be at least <Detail name="minimumAge" /> to have an account, and if you&rsquo;re under 18, a parent or guardian must
        agree to it. StudyBuddy doesn&rsquo;t ask for your age. If you&rsquo;re a parent or guardian and want to see or delete your child&rsquo;s
        data, or you believe a child under the minimum age has an account, write to <Detail name="contactEmail" />.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We&rsquo;ll update this page when StudyBuddy changes what it collects or how it uses it, and change the date at the top. If a
        change matters to how your information is used, we&rsquo;ll make a reasonable effort to tell you before it takes effect.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        For questions, requests or complaints about your privacy, write to <Detail name="operator" /> at{" "}
        <Detail name="contactEmail" />.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated={LEGAL.privacyUpdated}
      lead={<p>What StudyBuddy keeps about you, why, who can see it and how to have it deleted.</p>}
      sections={SECTIONS}
    />
  );
}
