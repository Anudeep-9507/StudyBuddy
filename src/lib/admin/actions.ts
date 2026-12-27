"use server";

import { revalidatePath } from "next/cache";
import type { Database, Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

type Functions = Database["public"]["Functions"];
type AdminWrite = Extract<keyof Functions, `admin_${string}`>;
export type AdminResult = { ok: true } | { ok: false; error: string };

/** Runs an admin_* function, which checks that the caller is an admin and writes down what they did. */
async function run<F extends AdminWrite>(fn: F, args: Functions[F]["Args"], messages: Record<string, string> = {}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(fn, args as never);
  if (error) {
    // Messages the functions raise themselves are written for people.
    const own = ["42501", "P0002", "22023"].includes(error.code) ? error.message : null;
    return { ok: false as const, error: messages[error.code] ?? own ?? "That didn\u2019t work. Try again in a moment." };
  }
  return { ok: true as const, data: data as Json };
}

/** The same, for functions that change something: every admin page reads again. */
async function change<F extends AdminWrite>(fn: F, args: Functions[F]["Args"], messages?: Record<string, string>): Promise<AdminResult> {
  const res = await run(fn, args, messages);
  if (!res.ok) return res;
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function updateStudent(id: string, names: { name: string; username: string; roomName: string }): Promise<AdminResult> {
  return change("admin_update_student", { p_id: id, p_name: names.name, p_username: names.username, p_room_name: names.roomName }, {
    "23505": "That username is taken. Try another one.",
    "23514": "Usernames are 3 to 24 small letters, numbers or _. Names can\u2019t be empty or longer than 60 characters, or 24 in rooms.",
  });
}

export async function confirmEmail(id: string): Promise<AdminResult> {
  return change("admin_confirm_email", { p_id: id });
}

export async function setSuspended(id: string, suspended: boolean): Promise<AdminResult> {
  return change("admin_set_suspended", { p_id: id, p_suspended: suspended });
}

export async function deleteStudent(id: string): Promise<AdminResult> {
  return change("admin_delete_student", { p_id: id });
}

/** A copy of what someone added, as text for a file. */
export async function exportStudent(id: string): Promise<{ ok: true; file: string } | { ok: false; error: string }> {
  const res = await run("admin_export_student", { p_id: id });
  if (!res.ok) return res;
  revalidatePath("/admin", "layout");
  return { ok: true, file: JSON.stringify(res.data, null, 2) };
}

export async function renameRoom(id: string, name: string): Promise<AdminResult> {
  return change("admin_rename_room", { p_id: id, p_name: name }, { "23514": "A room\u2019s name is 1 to 40 characters." });
}

export async function closeRoom(id: string): Promise<AdminResult> {
  return change("admin_close_room", { p_id: id });
}

export async function setFeedbackDone(id: string, done: boolean): Promise<AdminResult> {
  return change("admin_set_feedback_done", { p_id: id, p_done: done });
}

export async function deleteFeedback(id: string): Promise<AdminResult> {
  return change("admin_delete_feedback", { p_id: id });
}

/** The simulated people in The Common Room, for everyone (lib/rooms/demo.ts). */
export async function showDemoPeople(shown: boolean): Promise<AdminResult> {
  const res = await change("admin_show_demo_people", { p_shown: shown });
  if (res.ok) revalidatePath("/settings");
  return res;
}

export async function announce(message: string, days: number): Promise<AdminResult> {
  return change("admin_announce", { p_message: message, p_days: days }, { "23514": "Write 1 to 280 characters." });
}

export async function endAnnouncement(): Promise<AdminResult> {
  return change("admin_end_announcement", undefined as never);
}
