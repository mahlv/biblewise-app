/** What the shareable art needs from a Bible verse (kept pure so the reference format lives in one place). */
export interface VerseArtInput {
  bookName: string;
  chapter: number;
  verse: number;
  text: string;
  /** Short label of the Bible version, e.g. "KJV". The Bible tab lets users pick among versions, so it is printed. */
  versionLabel: string;
}

/** Quote and attribution for `QuoteCard`: "John 3:16 (KJV)" is uppercased by the card itself. */
export function buildVerseArt({ bookName, chapter, verse, text, versionLabel }: VerseArtInput): { quote: string; attribution: string } {
  return {
    quote: text.trim(),
    attribution: `${bookName} ${chapter}:${verse} (${versionLabel})`,
  };
}
