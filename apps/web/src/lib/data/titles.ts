// "A" is left out: "Collections of W A M" uses it as an initial.
const SMALL_WORDS = new Set("And Or Of In On At To For By With From The An".split(" "));

/**
 * The catalog capitalizes every word: "Introduction To Program Design" → "Introduction to Program Design".
 * The first word and a word after a colon keep their capital.
 */
export function courseTitle(title: string): string {
  return title
    .split(" ")
    .map((word, index, words) =>
      index > 0 && SMALL_WORDS.has(word) && !words[index - 1].endsWith(":") ? word.toLowerCase() : word,
    )
    .join(" ");
}
