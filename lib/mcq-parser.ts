export interface ParsedMcqQuestion {
  id: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
}

/**
 * Extracts MCQ questions embedded inside lesson `notes_content` (JSON comment or HTML fallback).
 */
export function parseMcqQuestionsFromNotes(notesContent?: string | null): ParsedMcqQuestion[] {
  if (!notesContent) return [];

  const match = notesContent.match(/<!--\s*MCQ_QUESTIONS_JSON:\s*(\[[\s\S]*?\])\s*-->/);
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1]) as Array<Record<string, unknown>>;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((q, idx) => ({
          id: typeof q.id === "string" && q.id ? q.id : `q-${idx}`,
          question_text:
            typeof q.question === "string" && q.question
              ? q.question
              : typeof q.question_text === "string" && q.question_text
              ? q.question_text
              : `Question ${idx + 1}`,
          options: Array.isArray(q.options) ? q.options.map((opt) => String(opt)) : [],
          correct_option_index:
            typeof q.correctIndex === "number"
              ? q.correctIndex
              : typeof q.correct_option_index === "number"
              ? q.correct_option_index
              : 0,
          explanation: typeof q.explanation === "string" ? q.explanation : "",
        }));
      }
    } catch {
      // Fall back to HTML card extraction
    }
  }

  const questions: ParsedMcqQuestion[] = [];
  const cardRegex =
    /<div[^>]*class="[^"]*mcq-question-card[^"]*"[^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class="[^"]*mcq-question-card|$)/g;
  let cardMatch: RegExpExecArray | null;

  while ((cardMatch = cardRegex.exec(notesContent)) !== null) {
    const cardHtml = cardMatch[1];
    const qTextMatch = cardHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    const qText = qTextMatch
      ? qTextMatch[1].replace(/<[^>]+>/g, "").trim()
      : `Question ${questions.length + 1}`;

    const options: string[] = [];
    const optRegex = /<div[^>]*class="[^"]*mcq-option[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
    let optMatch: RegExpExecArray | null;
    while ((optMatch = optRegex.exec(cardHtml)) !== null) {
      const optText = optMatch[1].replace(/<[^>]+>/g, "").trim().replace(/^[A-D]\s*/, "");
      if (optText) options.push(optText);
    }

    if (options.length > 0) {
      questions.push({
        id: `q-${questions.length}`,
        question_text: qText,
        options,
        correct_option_index: 0,
        explanation: "",
      });
    }
  }

  return questions;
}
