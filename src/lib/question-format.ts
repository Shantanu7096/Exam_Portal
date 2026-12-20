const IMAGE_PREFIX = "[IMAGE_URL:";

export interface ParsedQuestionContent {
  imageUrl: string | null;
  text: string;
}

/**
 * Parses a question_text string that may start with `[IMAGE_URL:https://...]`
 * so image-based questions work without requiring a database schema migration.
 */
export function parseQuestionContent(rawText: string | null | undefined): ParsedQuestionContent {
  if (!rawText) {
    return { imageUrl: null, text: "" };
  }

  const trimmed = rawText.trimStart();
  if (trimmed.startsWith(IMAGE_PREFIX)) {
    const endIdx = trimmed.indexOf("]");
    if (endIdx !== -1) {
      const imageUrl = trimmed.slice(IMAGE_PREFIX.length, endIdx).trim();
      const rest = trimmed.slice(endIdx + 1).replace(/^\r?\n+/, "");
      return {
        imageUrl: imageUrl || null,
        text: rest,
      };
    }
  }

  return { imageUrl: null, text: rawText };
}

/**
 * Formats an optional image URL and question text into a single question_text value.
 */
export function formatQuestionWithImage(imageUrl: string | null | undefined, text: string): string {
  const cleanText = text.trim();
  if (!imageUrl) {
    return cleanText;
  }
  return cleanText
    ? `${IMAGE_PREFIX}${imageUrl.trim()}]\n${cleanText}`
    : `${IMAGE_PREFIX}${imageUrl.trim()}]`;
}
