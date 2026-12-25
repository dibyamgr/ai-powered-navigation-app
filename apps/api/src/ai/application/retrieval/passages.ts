const MAX_PASSAGE = 800;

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

/** Paragraphs; one that is too long is divided after a sentence, or else after a word. */
function pieces(text: string): string[] {
  return text.split(/\n\s*\n/).flatMap((paragraph) => {
    let rest = paragraph.trim();
    const parts: string[] = [];
    while (rest.length > MAX_PASSAGE) {
      const head = rest.slice(0, MAX_PASSAGE);
      const sentence = Math.max(...['. ', '! ', '? ', '\n'].map((end) => head.lastIndexOf(end)));
      const cut = sentence > 0 ? sentence + 1 : head.lastIndexOf(' ');
      const length = cut > 0 ? cut : MAX_PASSAGE;
      parts.push(rest.slice(0, length).trim());
      rest = rest.slice(length).trim();
    }
    return rest ? [...parts, rest] : parts;
  });
}
