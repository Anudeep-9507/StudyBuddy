import type { Metadata } from "next";
import Link from "next/link";
import { Detail } from "@/components/legal/Detail";
import { LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { GOOGLE_LOGIN } from "@/lib/auth/google";
import { LEGAL } from "@/lib/legal/details";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The rules for using StudyBuddy: your account, your content, what is allowed and what we are responsible for.",
};

const privacy = (
  <Link className="sb-link" href="/privacy">
    Privacy Policy
  </Link>
);

const SECTIONS: LegalSection[] = [
  {
    id: "acceptance",
    title: "Accepting these terms",
    body: (
      <>
        <p>
          These terms are an agreement between you and <Detail name="operator" /> (&ldquo;we&rdquo;), who runs StudyBuddy. By creating
          an account or using StudyBuddy, you agree to them. If you don&rsquo;t agree, please don&rsquo;t use it.
        </p>
        <p>Our {privacy} explains what information we keep and how we use it.</p>
      </>
    ),
  },
  {
    id: "eligibility",
    title: "Who can have an account",
    body: (
      <ul>
        <li>
          You must be at least <Detail name="minimumAge" />. If the law where you live says you need a parent or guardian&rsquo;s
          permission, you must have it.
        </li>
        <li>You can sign up with an email address and password{GOOGLE_LOGIN && ", or with Google"}.</li>
        <li>Give accurate details and an email address you can receive mail at. Temporary email addresses aren&rsquo;t accepted.</li>
      </ul>
    ),
  },
  {
    id: "your-account",
    title: "Keeping your account safe",
    body: (
      <ul>
        <li>Your account is for you. Don&rsquo;t share your password or let someone else use your login.</li>
        <li>You&rsquo;re responsible for what happens through your account, unless it results from our own failure.</li>
        {GOOGLE_LOGIN && <li>If you log in with Google, keep your Google account secure too.</li>}
        <li>
          If you think someone else has used your account, change your password and tell us at <Detail name="contactEmail" />.
        </li>
      </ul>
    ),
  },
  {
    id: "acceptable-use",
    title: "What isn’t allowed",
    body: (
      <>
        <p>Please use StudyBuddy to study, and treat the people you study with well. You must not:</p>
        <ul>
          <li>break the law or infringe anyone&rsquo;s rights;</li>
          <li>harass, threaten or impersonate anyone;</li>
          <li>put hateful, sexual, violent or otherwise harmful content in names, room names, desk notes or anything others can see;</li>
          <li>send spam, or repeated unwanted requests, cheers or nudges;</li>
          <li>share someone&rsquo;s personal information without their permission;</li>
          <li>try to reach other people&rsquo;s accounts or data, or get around security or limits;</li>
          <li>upload or spread malware, or overload, disrupt or scrape the service;</li>
          <li>use automated tools to create accounts or collect information about other people.</li>
        </ul>
        <p>
          If you find a security problem, please report it to <Detail name="contactEmail" /> and don&rsquo;t use it or share it.
        </p>
      </>
    ),
  },
  {
    id: "the-service",
    title: "What StudyBuddy does",
    body: (
      <>
        <p>
          StudyBuddy helps you organise a syllabus, plan study slots, time focus sessions, schedule revisions, track tests and goals,
          and study beside other people in shared rooms. Rooms have no audio, video or recording.
        </p>
        <p>
          It is a planning tool. Revision schedules, reminders and projections are suggestions, and we don&rsquo;t promise any exam
          result, grade or other outcome. Check important dates, such as exam days, with the official source.
        </p>
        <p>
          We don&rsquo;t promise that StudyBuddy will always be available or free of errors. It can be interrupted by maintenance,
          faults or problems at the services it depends on. Reminders and alarms also depend on your browser and device, so
          don&rsquo;t rely on them alone for anything critical.
        </p>
      </>
    ),
  },
  {
    id: "your-content",
    title: "Your content",
    body: (
      <>
        <p>
          The subjects, topics, notes, plans, results and other content you add stay yours. We don&rsquo;t claim ownership of them.
        </p>
        <p>
          You give us permission to store, copy, process and display your content only as needed to run, secure and fix StudyBuddy
          for you, including showing others the parts you share in rooms and with study mates. This permission ends when the
          content is deleted, apart from copies that remain for a time in logs and backups.
        </p>
        <p>
          You&rsquo;re responsible for your content and for having the right to add it. We may remove shared content that breaks these
          terms. Keep your own copy of anything you can&rsquo;t afford to lose.
        </p>
      </>
    ),
  },
  {
    id: "our-property",
    title: "Our property",
    body: (
      <p>
        Apart from your content and material that belongs to others, StudyBuddy belongs to us or our licensors. That includes its
        name, logo, design, code, text and Buddy, the mascot. You may use StudyBuddy for your own studying under these terms, but
        not copy, sell or republish it, or use its name or Buddy as your own, without our written permission. Open-source software
        inside StudyBuddy keeps its own licences.
      </p>
    ),
  },
  {
    id: "third-parties",
    title: "Services from others",
    body: (
      <>
        <p>
          StudyBuddy depends on services run by other companies: Supabase for accounts, the database and live updates
          {GOOGLE_LOGIN
            ? ", Vercel for hosting, and Google if you choose to log in with it. Your use of your Google account is covered by Google\u2019s own terms."
            : " and Vercel for hosting."}
        </p>
        <p>
          We don&rsquo;t control these services or the websites we link to. A change or outage at one of them can affect StudyBuddy.
        </p>
      </>
    ),
  },
  {
    id: "termination",
    title: "Closing or suspending an account",
    body: (
      <>
        <p>
          You can stop using StudyBuddy at any time, and delete your account in Settings. What is removed is explained under{" "}
          <Link className="sb-link" href="/privacy#deletion">
            Deleting your account
          </Link>{" "}
          in the Privacy Policy.
        </p>
        <p>
          We may suspend or close an account that breaks these terms, puts other people or the service at risk, or where the law
          requires it. Where it&rsquo;s reasonable and lawful, we&rsquo;ll tell you why. If you think we got it wrong, write to{" "}
          <Detail name="contactEmail" />.
        </p>
        <p>
          Sections that by their nature should continue after an account closes, such as those on ownership and liability, still
          apply.
        </p>
      </>
    ),
  },
  {
    id: "service-changes",
    title: "Changes to StudyBuddy",
    body: (
      <p>
        StudyBuddy is still being developed. We may add, change or remove features, set limits, or stop offering it. If we plan to shut
        it down or remove something important, we&rsquo;ll make a reasonable effort to tell you in advance so you can save what you
        need.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Limits on our responsibility",
    body: (
      <>
        <p>
          StudyBuddy is provided as it is and as available. As far as the law allows, we make no warranties about it, including that it
          will suit a particular purpose or never lose data.
        </p>
        <p>As far as the law allows, we aren&rsquo;t liable for:</p>
        <ul>
          <li>indirect or consequential losses, or losses we couldn&rsquo;t reasonably have foreseen;</li>
          <li>exam results, missed deadlines or missed opportunities;</li>
          <li>lost data or interrupted access;</li>
          <li>what other users do, or failures of services we don&rsquo;t control.</li>
        </ul>
        <p>
          Nothing in these terms limits responsibility that can&rsquo;t legally be limited, or takes away rights the law gives you as a
          consumer.
        </p>
      </>
    ),
  },
  {
    id: "governing-law",
    title: "Governing law",
    body: (
      <p>
        These terms follow the laws of <Detail name="governingLaw" />, and its courts decide disputes about them, unless the law where
        you live gives you the right to use your own courts. Please write to us first, so we can try to sort it out.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to these terms",
    body: (
      <p>
        We may update these terms and will change the date at the top when we do. If a change matters to your rights, we&rsquo;ll make
        a reasonable effort to tell you before it takes effect. If you keep using StudyBuddy after that, the new terms apply. If you
        don&rsquo;t agree with them, stop using it and delete your account.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: (
      <p>
        For questions about these terms, write to <Detail name="operator" /> at <Detail name="contactEmail" />.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      updated={LEGAL.termsUpdated}
      lead={<p>The rules for using StudyBuddy: your account, your content, what is allowed and what we&rsquo;re responsible for.</p>}
      sections={SECTIONS}
    />
  );
}
