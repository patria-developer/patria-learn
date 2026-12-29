/** What fits. The forms and the server both read this, so they never disagree. */
export const limits = {
  /** Letters, for a course, a chapter and a lesson. */
  title: 120,
  description: 500,
  topic: 40,
  /** The line under a lesson's picture. */
  caption: 500,
  coursesPerMember: 50,
  chaptersPerCourse: 30,
  lessonsPerCourse: 100,
  /** A lesson's text as it is stored, in bytes. */
  lessonBytes: 200_000,
  /** Blocks inside blocks. The page itself stops at 100. */
  lessonDepth: 50,
  imageBytes: 10_000_000,
  imagePixels: 40_000_000,
  /** Larger pictures are made this wide. */
  imageWidth: 1600,
  /** A file readers download from a lesson. */
  fileBytes: 20_000_000,
  /** What a member writes when they ask to become a mentor, and a mentor on their page. */
  headline: 120,
  bio: 2000,
  expertise: 500,
  link: 500,
  /** On a mentor's page. */
  languages: 5,
  language: 40,
  topicsOfMentor: 5,
  bookingNote: 500,
  /** What a member writes for themselves under a lesson. */
  note: 5000,
  /** What an admin writes with the answer. */
  adminNote: 500,
  /** A member's pictures and files together. */
  imageBytesPerMember: 100_000_000,
} as const;

/** How long a session can be, in minutes. */
export const sessionLengths = [30, 45, 60] as const;

/** Under a field, once it's nearly full. */
export const lettersLeft = (most: number, text: string) => (most - text.length <= most / 10 ? `${most - text.length} ${most - text.length === 1 ? "letter" : "letters"} left` : undefined);
