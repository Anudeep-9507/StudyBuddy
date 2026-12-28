import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { localDate } from "../dates";
import { navCounts, type NavCounts } from "../nav-counts";
import { loadDueRounds, loadNoticeData } from "./notices";

/** Topics in progress, as the Syllabus screen's filter lists them. Only the number is read, not the rows. */
async function countStarted(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("topics").select("id", { count: "exact", head: true }).eq("status", "in_progress").is("parent_topic_id", null);
  return count ?? 0;
}

/** The numbers on the tabs. Everything but the topics in progress is what the bell has already read in this request. */
export const loadNavCounts = cache(async (): Promise<NavCounts> => {
  const [notices, rounds, started] = await Promise.all([loadNoticeData(), loadDueRounds(), countStarted()]);
  return navCounts(notices, rounds, started, localDate(new Date(notices.serverNow), notices.timeZone));
});
