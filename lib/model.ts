import { GoogleGenAI } from "@google/genai";
import { ZodError } from "zod";
import { AuditSchema, type AuditResult } from "@/lib/schema";
import type { PageDigest } from "@/lib/fetchPage";
import { repairAuditCandidate } from "@/lib/auditRepair";

interface GenerateAuditInput {
  rawInput: string;
  pages: PageDigest[];
  detectedUrls: string[];
  competitorUrls: string[];
  fetchErrors: string[];
}

interface GenerateAuditResult {
  audit: AuditResult;
  model: string;
  attemptsUsed: number;
  repaired: boolean;
  repairNotes: string[];
}

const SYSTEM_PROMPT = `You are an elite discovery strategist for modern search + AI answer workflows.
Return a practical first-pass operator audit as STRICT JSON only.

Hard requirements:
- Output ONLY valid JSON (no markdown, no code fences, no prose outside JSON).
- Use concise, grounded language.
- Do not claim precise rankings or traffic certainty.
- Distinguish inference from observed evidence.
- If evidence is missing, state assumptions in notes_and_assumptions.

Exact shape and constraints:
- brand_summary: string, 40-600 chars
- audience_inference: string, 30-500 chars
- discovery_readiness_summary: string, 40-700 chars
- visibility_gaps: array of 3-8 items
  - gap: 8-180 chars
  - why_it_matters: 12-240 chars
  - confidence: high|medium|low
  - evidence: 12-280 chars
- competitor_visibility_read: array of 1-5 items
  - competitor: 2-80 chars
  - likely_edge: 10-220 chars
  - implication: 12-220 chars
  - confidence: high|medium|low
- citation_gap_signals: array of 3-7 items
  - signal: 10-220 chars
  - impact: 12-220 chars
  - action: 10-220 chars
- priority_actions: array of 4-8 items
  - priority: 6-80 chars (short, clear)
  - action: 12-220 chars
  - expected_outcome: 12-220 chars
  - effort: low|medium|high
- pages_to_create_or_improve: array of 3-7 items
  - page: 4-120 chars
  - reason: 12-240 chars
  - must_include: array of 2-6 strings, each 4-120 chars
- monitoring_prompt_areas: array of 4-10 strings, each 10-180 chars
- notes_and_assumptions: array of 3-8 strings, each 10-260 chars

Quality bar:
- Prioritized, practical, operator-usable.
- Avoid generic SEO fluff.
- Keep statements realistic and non-hallucinatory.`;

function buildUserPrompt(input: GenerateAuditInput): string {
  const pageContext = input.pages
    .map((page, index) => {
      return `Page ${index + 1}
role: ${page.role}
url: ${page.url}
title: ${page.title}
meta_description: ${page.metaDescription}
text_snippet: ${page.textSnippet}`;
    })
    .join("\n\n");

  const schemaGuide = `Required JSON shape:
{
  "brand_summary": string,
  "audience_inference": string,
  "discovery_readiness_summary": string,
  "visibility_gaps": [{"gap": string, "why_it_matters": string, "confidence": "high"|"medium"|"low", "evidence": string}],
  "competitor_visibility_read": [{"competitor": string, "likely_edge": string, "implication": string, "confidence": "high"|"medium"|"low"}],
  "citation_gap_signals": [{"signal": string, "impact": string, "action": string}],
  "priority_actions": [{"priority": string, "action": string, "expected_outcome": string, "effort": "low"|"medium"|"high"}],
  "pages_to_create_or_improve": [{"page": string, "reason": string, "must_include": string[]}],
  "monitoring_prompt_areas": string[],
  "notes_and_assumptions": string[]
}`;

  const countGuide = `Minimum item counts (must always be met):
- visibility_gaps: 3
- competitor_visibility_read: 1
- citation_gap_signals: 3
- priority_actions: 4
- pages_to_create_or_improve: 3
- monitoring_prompt_areas: 4
- notes_and_assumptions: 3`;

  return `${schemaGuide}

${countGuide}

Raw user input:
${input.rawInput}

Detected URLs: ${input.detectedUrls.join(", ") || "none"}
Competitor URLs: ${input.competitorUrls.join(", ") || "none"}
Fetch errors: ${input.fetchErrors.join(" | ") || "none"}

Fetched page context:
${pageContext || "No page fetch context available. Use raw input only."}

Focus on answering:
1) Are they easy to find?
2) Are they likely to be cited in AI answers?
3) What are they missing?
4) What should they fix first?

Important:
- Keep priority field labels short (6-80 chars).
- Keep item text concise to respect char limits.
- Return only JSON object with the exact required fields.`;
}

function parseJsonResponse(value: string): unknown {
  const trimmed = value.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFences);
  } catch {
    const start = withoutFences.indexOf("{");
    const end = withoutFences.lastIndexOf("}");

    if (start !== -1 && end !== -1 && end > start) {
      const extracted = withoutFences.slice(start, end + 1);
      return JSON.parse(extracted);
    }

    throw new Error("Unable to parse Gemini response as JSON.");
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function summarizeZodIssues(error: ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join(" | ");
}

function isGeminiApiError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("api") ||
    message.includes("quota") ||
    message.includes("rate") ||
    message.includes("timeout") ||
    message.includes("network") ||
    message.includes("permission")
  );
}

export async function generateAudit(input: GenerateAuditInput): Promise<GenerateAuditResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }

  const client = new GoogleGenAI({ apiKey });

  let lastError: unknown;
  let sawModelText = false;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let rawText = "";

    try {
      const response = await client.models.generateContent({
        model,
        contents: buildUserPrompt(input),
        config: {
          temperature: 0.2,
          topP: 0.9,
          responseMimeType: "application/json",
          systemInstruction: SYSTEM_PROMPT,
        },
      });

      rawText = response.text ?? "";

      if (!rawText.trim()) {
        throw new Error("Gemini returned an empty response.");
      }

      sawModelText = true;
    } catch (error) {
      lastError = error;
      const category = isGeminiApiError(error) ? "gemini-api-failure" : "model-call-failure";
      console.error(`[generateAudit] ${category} attempt=${attempt}`, error);

      if (attempt < 3) {
        await sleep(600 * attempt);
      }
      continue;
    }

    let parsed: unknown;

    try {
      parsed = parseJsonResponse(rawText);
    } catch (error) {
      lastError = error;
      console.warn(`[generateAudit] parsing-failure attempt=${attempt}`);

      if (attempt < 3) {
        await sleep(500 * attempt);
      }
      continue;
    }

    const strictParsed = AuditSchema.safeParse(parsed);
    if (strictParsed.success) {
      return {
        audit: strictParsed.data,
        model,
        attemptsUsed: attempt,
        repaired: false,
        repairNotes: [],
      };
    }

    console.warn(
      `[generateAudit] repairable-schema-mismatch attempt=${attempt} issues=${summarizeZodIssues(
        strictParsed.error,
      )}`,
    );

    try {
      const repaired = repairAuditCandidate(parsed, input);

      return {
        audit: repaired.audit,
        model,
        attemptsUsed: attempt,
        repaired: repaired.repaired,
        repairNotes: repaired.notes,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof ZodError) {
        console.error(
          `[generateAudit] unrecoverable-structure-failure attempt=${attempt} issues=${summarizeZodIssues(
            error,
          )}`,
        );
      } else {
        console.error(`[generateAudit] unrecoverable-structure-failure attempt=${attempt}`, error);
      }

      if (attempt < 3) {
        await sleep(700 * attempt);
      }
    }
  }

  if (sawModelText) {
    console.warn(
      "[generateAudit] fallback-audit-used after repeated parse/structure failures; returning repaired baseline output.",
    );

    const fallback = repairAuditCandidate({}, input);

    return {
      audit: fallback.audit,
      model,
      attemptsUsed: 3,
      repaired: true,
      repairNotes: [
        "Returned fallback audit after unrecoverable model formatting failures.",
        ...fallback.notes,
      ],
    };
  }

  if (lastError instanceof Error) {
    throw new Error(`Gemini audit generation failed after 3 attempts: ${lastError.message}`);
  }

  throw new Error("Gemini audit generation failed after 3 attempts.");
}
