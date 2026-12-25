// Offsets refer to the rendered article's whitespace-normalized text, not the MDX source.
export type CommentAnchor = {
  quote: string;
  prefix: string;
  suffix: string;
  start: number;
  end: number;
};

export const maxQuoteLength = 1000;

export function parseAnchor(value: unknown): CommentAnchor | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { quote, prefix, suffix, start, end } = value as Partial<CommentAnchor>;
  if (
    typeof quote !== "string" ||
    !quote.trim() ||
    quote.length > maxQuoteLength ||
    typeof prefix !== "string" ||
    prefix.length > 32 ||
    typeof suffix !== "string" ||
    suffix.length > 32 ||
    typeof start !== "number" ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    typeof end !== "number" ||
    !Number.isSafeInteger(end) ||
    end - start !== quote.length
  )
    return null;
  return { quote, prefix, suffix, start, end };
}
