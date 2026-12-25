/** Above this many lessons a list gets a box to find one. */
export const manyLessons = 20;

/** By a word of its title, or by its number. */
export const hasWords = (words: string, number: number, title: string) => `${number} ${title}`.toLowerCase().includes(words.toLowerCase().trim().replace(/\s+/g, " "));
