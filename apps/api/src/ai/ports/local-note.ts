/** A passage that an answer may rely on. */
export interface LocalNote {
  id: string;
  title: string;
  text: string;
  /** Parts to compare with a question, for a passage that covers several topics. */
  excerpts?: string[];
  publisher: string;
  /** Absent for a note that the traveller added. */
  url?: string;
  /** Date of the source document, or the day an undated page was read. */
  asOf: string;
  /** How long the note may be used: rules and prices change sooner than buildings. */
  freshForDays: number;
  /** Added by the traveller instead of reviewed for this application. */
  isOwn?: boolean;
}
