export type SplitCharToken = {
  id: string;
  char: string;
};

export type SplitWordToken = {
  id: string;
  word: string;
  chars: SplitCharToken[];
};

/**
 * Deterministic word + character splitter for SSR-safe accessible split-text reveals.
 * Keeps words wrapped in non-breaking groups so lines never split mid-word across breakpoints.
 */
export function splitTextToWordChars(text: string): SplitWordToken[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let globalIndex = 0;

  return words.map((word, wordIdx) => {
    const chars = Array.from(word).map((char, charIdx) => ({
      id: `w${wordIdx}-c${charIdx}-${globalIndex++}`,
      char,
    }));

    return {
      id: `word-${wordIdx}-${word}`,
      word,
      chars,
    };
  });
}

