import type { AgendaItemProps } from "@/components/ui/AgendaItem";

/**
 * Sample content from the design system's Dashboard page, so the Desk spread can be reviewed before real
 * data exists. The study-loop workstream replaces this with the signed-in student's plan.
 */
export const sampleDay = {
  date: "Saturday, 19 December",
  greeting: "Good evening, Aarav.",
  goalMinutes: 240,
  doneMinutes: 125,
  streak: 12,
};

export const sampleAgenda: AgendaItemProps[] = [
  { time: "07:00", kind: "session", subject: "Physics", duration: "50 min", title: "Rotational motion: torque and moment of inertia", status: "done", note: "Done in 48 min" },
  { time: "10:30", kind: "revision", subject: "Chemistry", duration: "25 min", title: "Chemical bonding, revision 3 of 5", status: "done" },
  { time: "14:00", kind: "session", subject: "Maths", duration: "50 min", title: "Definite integrals: properties", status: "done" },
  { time: "16:00", kind: "task", subject: "Physics", duration: "30 min", title: "DPP 12: rotational dynamics", status: "skipped", note: "Skipped, moved to tomorrow" },
  { time: "18:30", kind: "session", subject: "Chemistry", duration: "50 min", title: "Aldehydes and ketones: nucleophilic addition", status: "now", note: "In focus, 32 min to go" },
  { time: "20:00", kind: "session", subject: "Physics", duration: "40 min", title: "Problem set: angular momentum", status: "next" },
  { time: "21:15", kind: "revision", subject: "Chemistry", duration: "25 min", title: "Thermodynamics, revision 2 of 5", status: "planned" },
];

export const sampleSubjects = [
  { name: "Physics", meta: "JEE Main + Advanced", coverage: { total: 30, studied: 18, revised: 11 } },
  { name: "Chemistry", meta: "Organic is behind", coverage: { total: 32, studied: 14, revised: 6 } },
  { name: "Maths", meta: "On pace for March", coverage: { total: 28, studied: 20, revised: 12 } },
];

export const sampleRevisions = {
  due: [
    { topic: "Thermodynamics", subject: "Chemistry", round: "Revision 2 of 5", when: "21:15" },
    { topic: "Electrostatics", subject: "Physics", round: "Revision 4 of 5", when: "Today" },
    { topic: "Isomerism", subject: "Chemistry", round: "Revision 1 of 5", when: "Today" },
  ],
  overdue: [
    { topic: "Sequences and series", subject: "Maths", round: "Revision 2 of 5", when: "2 days" },
    { topic: "Kinematics graphs", subject: "Physics", round: "Revision 3 of 5", when: "1 day" },
  ],
  upcoming: "Next: Chemical equilibrium and Vectors tomorrow, 5 more this week.",
};

export const sampleGroup = {
  name: "JEE 2027 squad",
  members: [
    { name: "Aarav", kept: false },
    { name: "Riya", kept: true },
    { name: "Kabir", kept: true },
    { name: "Meera", kept: true },
    { name: "Dev", kept: false },
  ],
  commitment: "Shared commitment: 4 hours a day, Monday to Saturday.",
};
