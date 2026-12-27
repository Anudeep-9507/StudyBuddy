/**
 * The facts the Privacy Policy and Terms of Service share. Fill in a null and every mention on both pages updates;
 * until then the page shows a marked placeholder, so nothing made up can slip through.
 */
export const LEGAL = {
  /** Change a page's date whenever its words change. */
  privacyUpdated: "2026-12-28",
  termsUpdated: "2026-12-28",
  /** The person or company legally responsible for StudyBuddy. */
  operator: "Anudeep",
  /** Where people write about privacy, their account or these pages. Has to be an inbox someone reads. */
  contactEmail: "studybuddy.contactme@gmail.com",
  /** The youngest someone may be to have an account. Under 18, both pages also ask for a parent or guardian. */
  minimumAge: "13 years old",
  /** How soon a request to see, correct or delete data is answered, such as "30 days". */
  responseTime: "30 days",
  /** The law the terms follow and the courts that decide, such as "India". */
  governingLaw: "India",
} satisfies Record<string, string | null>;

export type MissingDetail = "operator" | "contactEmail" | "minimumAge" | "responseTime" | "governingLaw";

export const PLACEHOLDER: Record<MissingDetail, string> = {
  operator: "Legal name of the operator",
  contactEmail: "Contact email",
  minimumAge: "Minimum age",
  responseTime: "Response time",
  governingLaw: "Country or state",
};
