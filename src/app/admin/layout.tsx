import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Toaster } from "@/components/study-loop/Toaster";
import { isAdmin } from "@/lib/admin/server";
import { AdminNav } from "./AdminNav";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Admin", template: "%s \u00b7 StudyBuddy admin" }, robots: { index: false, follow: false } };

/**
 * The admin dashboard: running StudyBuddy, apart from studying with it. No Buddy, streak or timer here. Anyone who isn't
 * an admin gets "not found", and the database refuses them too (migration admin).
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="sb-desk sb-app ad-app">
      <Suspense fallback={null}>
        <Gate>
          <a className="sb-skip" href="#main">
            Skip to content
          </a>
          <header className="ad-bar">
            <Link className="sb-brand" href="/admin">
              <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
              <span className="ad-brand-name">StudyBuddy</span>
              <span className="st-chip">Admin</span>
            </Link>
            <AdminNav />
            <div className="ad-bar-end">
              <ThemeToggle />
              <Link className="st-btn st-btn-quiet st-btn-h9" href="/today">
                Back to app
              </Link>
            </div>
          </header>
          <Toaster>
            <main id="main" className="ad-main">
              {children}
            </main>
          </Toaster>
        </Gate>
      </Suspense>
    </div>
  );
}

async function Gate({ children }: { children: ReactNode }) {
  if (!(await isAdmin())) notFound();
  return children;
}
