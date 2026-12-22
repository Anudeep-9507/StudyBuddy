import Image from "next/image";
import Link from "next/link";

/** Sign-in, sign-up and password screens: the brand, then one centred card. No app navigation. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="sb-auth">
      <header className="sb-auth-top">
        <Link className="sb-brand" href="/sign-in">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
          StudyBuddy
        </Link>
      </header>
      <main id="main" className="sb-auth-main">
        {children}
      </main>
    </div>
  );
}
