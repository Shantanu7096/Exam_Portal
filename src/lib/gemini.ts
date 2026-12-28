import { GoogleGenerativeAI } from "@google/generative-ai";

export interface GeneratedQuestionItem {
  question_text: string;
  type: "mcq" | "essay";
  options: string[];
  correct_answer: string;
  explanation?: string;
}

export async function generateQuestionsFromText(
  textContent: string,
  questionCount: number = 5
): Promise<GeneratedQuestionItem[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("Dummy") || apiKey === "") {
    // Return high quality mock questions if API key is not yet set
    const fallbackList: GeneratedQuestionItem[] = [
      {
        question_text: "What will be the output of the following pseudocode?\n\nInteger a = 5, b = 3\nInteger c = (a & b) + (a | b)\nPrint c",
        type: "mcq",
        options: ["8", "7", "6", "5"],
        correct_answer: "8",
        explanation: "(a & b) is 1, (a | b) is 7. 1 + 7 = 8.",
      },
      {
        question_text: "In asymptotic computational complexity, what is the tight upper bound of finding an element in a balanced Binary Search Tree (BST) of size N?",
        type: "mcq",
        options: ["O(log N)", "O(N)", "O(1)", "O(N log N)"],
        correct_answer: "O(log N)",
        explanation: "A balanced BST has a height of log2(N), leading to O(log N) lookup.",
      },
      {
        question_text: "Predict the output of the following C logic:\n\nint x = 10;\nint y = ++x + x++;\nprintf(\"%d\", y);",
        type: "mcq",
        options: ["22", "23", "21", "Undefined Behavior in C standard"],
        correct_answer: "Undefined Behavior in C standard",
        explanation: "Modifying a variable multiple times without a sequence point causes undefined behavior.",
      },
      {
        question_text: "Explain the ACID properties in relational database management systems and why isolation levels matter for high-concurrency transactions.",
        type: "essay",
        options: [],
        correct_answer: "Atomicity, Consistency, Isolation, Durability ensure reliable transaction processing even in the event of crashes or concurrent access.",
      },
      {
        question_text: "In a network packet header, which layer 4 protocol is connection-oriented and enforces 3-way handshake sequence acknowledgment?",
        type: "mcq",
        options: ["TCP", "UDP", "ICMP", "ARP"],
        correct_answer: "TCP",
        explanation: "Transmission Control Protocol (TCP) provides ordered, reliable delivery via 3-way handshakes (SYN, SYN-ACK, ACK).",
      },
    ];
    return fallbackList.slice(0, questionCount);
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const prompt = `
You are an expert technical and aptitude question curator for placement assessments and competitive exams.
Generate ${questionCount} high-quality questions based strictly on the study material provided below.

CRITICAL REQUIREMENTS:
1. CHECK FOR ANSWER KEYS AT THE END: If the study material already contains questions with an Answer Key, Answers, or Solutions section (often at the end or last pages of the document), you MUST extract those questions and match each question to its EXACT answer and explanation from that answer key. Do NOT contradict a provided answer key.
2. If the material is prose/notes without pre-written questions, create a balanced mix of conceptual, numerical/aptitude, pseudocode/logic, and 1 descriptive/coding question.
3. For MCQs (type: "mcq"), provide EXACTLY 4 options in an array (no "A)" prefixes unless part of the value) and set "correct_answer" to the EXACT matching string from "options".
4. For Essay / Code questions (type: "essay"), provide an empty options array [] and set "correct_answer" to the key model answer.
5. ALWAYS include a clear, step-by-step "explanation" for EVERY question so students can understand the solution after completing the test.
6. Output STRICT JSON as an array of objects matching this schema:
[
  {
    "question_text": "string (can contain code snippets with newlines)",
    "type": "mcq" | "essay",
    "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
    "correct_answer": "exact option string or model answer",
    "explanation": "clear step-by-step solution/explanation"
  }
]

STUDY MATERIAL:
${textContent}
`;

  const result = await model.generateContent(prompt);
  const textResponse = result.response.text();
  try {
    const cleaned = textResponse.replace(/```json\n?|\n?```/g, "").trim();
    return JSON.parse(cleaned) as GeneratedQuestionItem[];
  } catch (err) {
    console.error("Failed to parse Gemini JSON output:", textResponse, err);
    throw new Error("Invalid question format received from AI model");
  }
}

export async function extractQuestionsFromDocument(
  base64Data: string,
  mimeType: string = "image/jpeg",
  questionCount?: number
): Promise<GeneratedQuestionItem[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("Dummy") || apiKey === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add it in your environment variables to enable AI document/image question extraction."
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  });

  const countInstruction = questionCount
    ? `Extract or generate up to ${questionCount} complete questions from the document.`
    : `Extract EVERY complete question visible in the document/image.`;

  const prompt = `
You are an expert OCR, PDF parser, and exam question extractor.
Carefully read ALL pages and sections of the provided document or image (textbook chapter, question paper, PDF with answer key at the end, screenshot, or handwritten/printed sheet).

CRITICAL REQUIREMENTS:
1. ${countInstruction} Preserve any code snippets, math formulas, or formatting accurately.
2. CHECK LAST PAGES / BOTTOM FOR ANSWER KEY & EXPLANATIONS: Many study materials and teacher PDFs list questions first and place the Answer Key / Solutions / Explanations at the bottom or on the last pages. Always scan the entire document (including the last pages) and match each question to its EXACT printed answer and explanation!
3. If the document is pure study notes (no pre-written questions), generate high-quality exam questions from the content with accurate answers and step-by-step explanations.
4. For MCQs ("type": "mcq"): provide 4 clean options in "options" (without "A)", "B)" prefixes unless needed) and set "correct_answer" to the EXACT string matching one of the 4 items in "options".
5. For open-ended / descriptive / coding questions without options: set "type": "essay", "options": [], and provide the model answer in "correct_answer".
6. ALWAYS include a clear, step-by-step "explanation" for every question (using the document's explanation if provided, or deriving a clear step-by-step solution).
7. Output STRICT JSON as an array of objects:
[
  {
    "question_text": "string",
    "type": "mcq" | "essay",
    "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
    "correct_answer": "exact option string or model answer",
    "explanation": "clear step-by-step explanation"
  }
]
`;

  const result = await model.generateContent([
    prompt,
    {
      inlineData: {
        data: base64Data,
        mimeType,
      },
    },
  ]);

  const textResponse = result.response.text();
  try {
    const cleaned = textResponse.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? (parsed as GeneratedQuestionItem[]) : [];
  } catch (err) {
    console.error("Failed to parse Gemini Document JSON output:", textResponse, err);
    throw new Error("Could not parse extracted questions from the document.");
  }
}

// Backward-compatible alias for image extraction callers
export const extractQuestionsFromImage = extractQuestionsFromDocument;

export async function generateStudentPracticeQuestions({
  category,
  topic,
  questionCount,
  isCoding,
  referenceBase64,
  referenceMimeType,
  referenceText,
  webReferenceText,
  previousQuestions = [],
}: {
  category: string;
  topic: string;
  questionCount: number;
  isCoding: boolean;
  referenceBase64?: string;
  referenceMimeType?: string;
  referenceText?: string;
  webReferenceText?: string;
  previousQuestions?: string[];
}): Promise<GeneratedQuestionItem[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("Dummy") || apiKey === "") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please ask your administrator to add it in Vercel environment variables."
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      temperature: previousQuestions.length > 0 ? 0.45 : 0.25,
    },
  });

  const formatRules = isCoding
    ? `
MODE: CODING ASSESSMENT (${questionCount} coding problem(s))
1. Generate EXACTLY ${questionCount} coding implementation problem(s) on "${topic}" (${category}).
2. Each problem MUST include: clear problem statement, Input Format, Output Format, Constraints, and 1-2 Sample Input/Output examples.
3. Set "type": "essay" and "options": [].
4. Set "correct_answer" to a clean, verified optimal reference solution (Python/C++/Java) and approach summary.
5. Set "explanation" to a clear step-by-step algorithm walkthrough with Time & Space complexity.`
    : `
MODE: TIMED MCQ PRACTICE (${questionCount} MCQ(s))
1. Generate EXACTLY ${questionCount} multiple-choice questions strictly on "${topic}" (${category}).
2. Every question MUST have "type": "mcq" and EXACTLY 4 options in "options".
3. ACCURACY CHECK: Solve and double-check every calculation/logic step before finalizing. "correct_answer" MUST be 100% mathematically/factually accurate and MUST match one of the 4 "options" verbatim.
4. EXPLANATION: Always include a clear, step-by-step "explanation" (using the book's or IndiaBIX's formula/solution method) so the student sees the complete solution after the test.`;

  const sourceParts: string[] = [];
  if (referenceBase64) {
    sourceParts.push(
      "PRIMARY RESOURCE (Attached Reference Book/Notes): Use the attached PDF/document as your primary source. If the answers or explanations appear anywhere else in the book (such as at the end/last pages), look them up and use the exact verified answer and book explanation."
    );
  }
  if (referenceText) {
    sourceParts.push(
      `PRIMARY RESOURCE (Uploaded Study Notes):\n${referenceText.slice(0, 18000)}`
    );
  }
  if (webReferenceText) {
    sourceParts.push(
      `WEB REFERENCES (IndiaBIX / GeeksforGeeks / Sanfoundry):\n${webReferenceText.slice(0, 12000)}`
    );
  }
  if (sourceParts.length === 0) {
    sourceParts.push(
      "Generate exam-standard questions (matching IndiaBIX / GeeksforGeeks / campus placement standards) with verified answers and step-by-step solutions."
    );
  } else {
    sourceParts.push(
      "If the provided books or web pages do not have enough unique questions to reach the requested count, generate additional fresh, original exam-standard questions on the same topic."
    );
  }

  const crossTopicRule =
    "\nCROSS-TOPIC MIXUPS: Include both pure topic questions AND realistic combined-concept questions where relevant (for example, a question combining Percentages and Ratios is valid under either Percentage or Ratio practice tests).";

  const noRepeatRule =
    previousQuestions.length > 0
      ? `\nNO-REPEAT RULE (CRITICAL): The student has ALREADY solved the questions listed below in earlier practice tests. You MUST NOT repeat, copy, or slightly rephrase ANY of these. Every question in this test must be completely new and distinct:\n${previousQuestions
          .slice(0, 60)
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join("\n")}`
      : "";

  const referenceNote = sourceParts.join("\n\n") + crossTopicRule + noRepeatRule;

  const prompt = `
You are an expert placement & competitive exam question generator.
${formatRules}

REFERENCE SOURCE:
${referenceNote}

Output STRICT JSON array:
[
  {
    "question_text": "string",
    "type": "${isCoding ? "essay" : "mcq"}",
    "options": ${isCoding ? "[]" : '["Option 1", "Option 2", "Option 3", "Option 4"]'},
    "correct_answer": "exact option string or reference code solution",
    "explanation": "clear step-by-step explanation"
  }
]
`;

  const parts: any[] = [prompt];
  if (referenceBase64 && referenceMimeType) {
    parts.push({
      inlineData: {
        data: referenceBase64,
        mimeType: referenceMimeType,
      },
    });
  }

  const result = await model.generateContent(parts);
  const textResponse = result.response.text();
  try {
    const cleaned = textResponse.replace(/```json\n?|\n?```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed)
      ? (parsed.slice(0, questionCount) as GeneratedQuestionItem[])
      : [];
  } catch (err) {
    console.error("Student practice generation parse error:", textResponse, err);
    throw new Error("Could not generate valid practice questions from AI.");
  }
}
