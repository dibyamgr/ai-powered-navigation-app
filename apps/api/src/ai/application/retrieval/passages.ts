const MAX_PASSAGE = 800;
const SENTENCE_ENDS = ['.', '!', '?'].flatMap((mark) => [`${mark} `, `${mark}\n`]);
/** Joins headings and fragments to the text after them. */
const MIN_SENTENCE = 40;

/**
 * Splits a note into passages small enough to be compared with one question. Paragraphs stay
 * whole where possible, because a sentence without its context is easily misread.
 */
export function toPassages(text: string): string[] {
  const passages: string[] = [];
  let current = '';
  for (const piece of pieces(text)) {
    if (current && current.length + piece.length + 2 > MAX_PASSAGE) {
      passages.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${piece}` : piece;
  }
  return current ? [...passages, current] : passages;
}

/** Paragraphs; one that is too long is divided after a sentence, or else after a line or word. */
function pieces(text: string): string[] {
  return text.split(/\n\s*\n/).flatMap((paragraph) => {
    let rest = paragraph.trim();
    const parts: string[] = [];
    while (rest.length > MAX_PASSAGE) {
      const head = rest.slice(0, MAX_PASSAGE);
      const sentence = Math.max(...SENTENCE_ENDS.map((end) => head.lastIndexOf(end)));
      // Lines of a PDF also end within sentences, so a line break is the second choice.
      const cut = sentence > 0 ? sentence + 1 : head.lastIndexOf('\n');
      const word = head.lastIndexOf(' ');
      const length = cut > 0 ? cut : word > 0 ? word : MAX_PASSAGE;
      parts.push(rest.slice(0, length).trim());
      rest = rest.slice(length).trim();
    }
    return rest ? [...parts, rest] : parts;
  });
}

/**
 * Pairs of neighbouring sentences, for comparing a passage with a question. A passage about several
 * topics is not close to a question about one of them, but one of its pairs is.
 */
export function toExcerpts(passage: string): string[] {
  const sentences: string[] = [];
  let current = '';
  // A line that starts with a capital letter, a number or a bullet is taken as a new entry.
  for (const part of passage.split(/(?<=[.!?])\s+|\n\s*\n|\n(?=[\p{Lu}\p{N}*•-])/u)) {
    current = `${current} ${part.replace(/\s+/g, ' ')}`.trim();
    if (current.length < MIN_SENTENCE) continue;
    sentences.push(current);
    current = '';
  }
  if (current) sentences.push(current);
  if (sentences.length < 2) return sentences;
  return sentences.slice(1).map((sentence, index) => `${sentences[index] ?? ''} ${sentence}`);
}
