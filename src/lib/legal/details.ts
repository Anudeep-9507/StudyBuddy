/**
 * The facts the Privacy Policy and Terms of Service share. Fill in a null and every mention on both pages updates;
 * until then the page shows a marked placeholder, so nothing made up can slip through.
 */
export const LEGAL = {
  /** Change a page's date whenever its words change. */
  privacyUpdated: "2026-12-27",
  termsUpdated: "2026-12-25",
  /** The person or company legally responsible for StudyBuddy. */
  operator: null,
  /** Where people write about privacy, their account or these pages. Has to be an inbox someone reads. */
  contactEmail: null,
  /** The youngest someone may be to have an account, such as "13". */
  minimumAge: null,
  /** How soon a request to see, correct or delete data is answered, such as "30 days". */
  responseTime: null,
  /** The law the terms follow and the courts that decide, such as "India". */
  governingLaw: null,
} satisfies Record<string, string | null>;

export type MissingDetail = "operator" | "contactEmail" | "minimumAge" | "responseTime" | "governingLaw";

export const PLACEHOLDER: Record<MissingDetail, string> = {
  operator: "Legal name of the operator",
  contactEmail: "Contact email",
  minimumAge: "Minimum age",
  responseTime: "Response time",
  governingLaw: "Country or state",
};
