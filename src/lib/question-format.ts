const IMAGE_PREFIX = "[IMAGE_URL:";
const EXPLANATION_MARKER = "\n[EXPLANATION:";

export interface ParsedQuestionContent {
  imageUrl: string | null;
  text: string;
  explanation: string | null;
}

/**
 * Parses a question_text string that may contain `[IMAGE_URL:https://...]` at the start
 * and/or `[EXPLANATION:...]` at the end, without requiring a database schema migration.
 */
export function parseQuestionContent(
  rawText: string | null | undefined
): ParsedQuestionContent {
  if (!rawText) {
    return { imageUrl: null, text: "", explanation: null };
  }

  let remaining = rawText;
  let imageUrl: string | null = null;
  let explanation: string | null = null;

  // 1. Extract optional [EXPLANATION:...] at the end
  const expIdx = remaining.lastIndexOf("[EXPLANATION:");
  if (expIdx !== -1 && remaining.trimEnd().endsWith("]")) {
    const trimmedEnd = remaining.trimEnd();
    explanation = trimmedEnd
      .slice(expIdx + "[EXPLANATION:".length, -1)
      .trim();
    remaining = remaining.slice(0, expIdx).trimEnd();
  }

  // 2. Extract optional [IMAGE_URL:...] at the start
  const trimmedStart = remaining.trimStart();
  if (trimmedStart.startsWith(IMAGE_PREFIX)) {
    const endIdx = trimmedStart.indexOf("]");
    if (endIdx !== -1) {
      imageUrl = trimmedStart.slice(IMAGE_PREFIX.length, endIdx).trim() || null;
      remaining = trimmedStart.slice(endIdx + 1).replace(/^\r?\n+/, "");
    }
  }

  return {
    imageUrl,
    text: remaining.trim(),
    explanation: explanation || null,
  };
}

/**
 * Formats an optional image URL, question text, and optional post-test explanation
 * into a single question_text value.
 */
export function formatQuestionWithImage(
  imageUrl: string | null | undefined,
  text: string,
  explanation?: string | null
): string {
  const cleanText = (text || "").trim();
  const cleanExp = (explanation || "").trim();

  let result = cleanText;
  if (imageUrl && imageUrl.trim()) {
    result = cleanText
      ? `${IMAGE_PREFIX}${imageUrl.trim()}]\n${cleanText}`
      : `${IMAGE_PREFIX}${imageUrl.trim()}]`;
  }

  if (cleanExp) {
    // Replace any closing brackets inside explanation to keep marker unambiguous
    const safeExp = cleanExp.replace(/\]/g, ")");
    result = `${result}${EXPLANATION_MARKER}${safeExp}]`;
  }

  return result;
}
