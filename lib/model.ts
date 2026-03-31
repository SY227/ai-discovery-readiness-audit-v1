import { GoogleGenAI } from "@google/genai";
import { ZodError } from "zod";
import { AuditSchema, type AuditResult } from "@/lib/schema";
import type { PageDigest } from "@/lib/fetchPage";
import { repairAuditCandidate } from "@/lib/auditRepair";
import { buildSourceCatalog } from "@/lib/sourceCatalog";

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

const SYSTEM_PROMPT = `You are an elite strategist for SEO + AIO presence benchmarking.
Return a practical first-pass operator benchmark as STRICT JSON only.

Hard requirements:
- Output ONLY valid JSON (no markdown, no code fences, no prose outside JSON).
- Stay conservative: no broad-market claims, no precise ranking certainty.
- If competitors are not explicitly provided, infer only a small set cautiously.
- Distinguish observed vs inferred clearly via basis field.
- Use source_ids that map to sources_used.
- If evidence is missing, say so in notes_and_assumptions.

Competitor benchmarking rules:
- Prefer user-provided competitor names/URLs.
- Use detected competitor URLs when available.
- If no explicit competitor is present, infer max 2 likely competitors and mark benchmark_basis as inferred.
- Do not fabricate confidence beyond available evidence.

Exact shape and constraints:
- brand_summary: string, 40-600 chars
- audience_inference: string, 30-500 chars
- discovery_readiness_summary: string, 40-700 chars
- benchmarked_against: array of 1-5 items
  - competitor: 2-80 chars
  - url: optional valid URL
  - benchmark_basis: provided|detected|inferred
  - basis: observed|inferred
  - source_ids: 1-4 ids, each in sources_used
  - benchmark_note: 12-220 chars
- sources_used: array of 1-10 items
  - source_id: numeric string id like "1", "2", "3"
  - title: 3-180 chars
  - url: 4-300 chars
  - role: primary|supporting|competitor|context
- visibility_gaps: array of 3-8 items
  - gap: 8-180 chars
  - why_it_matters: 12-240 chars
  - confidence: high|medium|low
  - evidence: 12-280 chars
  - basis: observed|inferred
  - source_ids: 1-4 ids
- competitor_visibility_read: array of 1-5 items
  - competitor: 2-80 chars
  - likely_edge: 10-220 chars
  - implication: 12-220 chars
  - confidence: high|medium|low
  - basis: observed|inferred
  - source_ids: 1-4 ids
- citation_gap_signals: array of 3-7 items
  - signal: 10-220 chars
  - impact: 12-220 chars
  - action: 10-220 chars
  - basis: observed|inferred
  - source_ids: 1-4 ids
- priority_actions: array of 4-8 items
  - priority: 6-80 chars
  - action: 12-220 chars
  - expected_outcome: 12-220 chars
  - effort: low|medium|high
- pages_to_create_or_improve: array of 3-7 items
  - page: 4-120 chars
  - reason: 12-240 chars
  - must_include: array of 2-6 strings, each 4-120 chars
- monitoring_prompt_areas: array of 4-10 strings, each 10-180 chars
- notes_and_assumptions: array of 3-8 strings, each 10-260 chars`;

function extractCompetitorHints(rawInput: string, competitorUrls: string[]): string[] {
  const hints: string[] = [];

  const lineHints = rawInput
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(competitor|alternative|vs\.?|compare)/i.test(line))
    .slice(0, 5);

  hints.push(...lineHints);

  if (competitorUrls.length > 0) {
    hints.push(`Competitor URLs detected: ${competitorUrls.join(", ")}`);
  }

  return hints;
}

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

  const sourceCatalog = buildSourceCatalog(input.pages);

  const sourceCatalogText = sourceCatalog
    .map(
      (source) =>
        `${source.source_id} | role=${source.role} | title=${source.title} | url=${source.url}`,
    )
    .join("\n");

  const competitorHints = extractCompetitorHints(input.rawInput, input.competitorUrls);

  return `Required JSON keys (no extras):
brand_summary, audience_inference, discovery_readiness_summary,
benchmarked_against, sources_used,
visibility_gaps, competitor_visibility_read, citation_gap_signals,
priority_actions, pages_to_create_or_improve,
monitoring_prompt_areas, notes_and_assumptions.

Minimum item counts:
- benchmarked_against: 1
- sources_used: 1
- visibility_gaps: 3
- competitor_visibility_read: 1
- citation_gap_signals: 3
- priority_actions: 4
- pages_to_create_or_improve: 3
- monitoring_prompt_areas: 4
- notes_and_assumptions: 3

Raw user input:
${input.rawInput}

Detected URLs: ${input.detectedUrls.join(", ") || "none"}
Explicit competitor URLs: ${input.competitorUrls.join(", ") || "none"}
Competitor hints from user text:
${competitorHints.join("\n") || "none"}
Fetch errors: ${input.fetchErrors.join(" | ") || "none"}

Available source catalog (prefer these source_ids):
${sourceCatalogText}

Fetched page context:
${pageContext || "No page fetch context available. Use raw input only."}

Attribution rules:
- Use basis=observed only when directly supported by sources_used.
- Use basis=inferred when combining signals or relying on user context.
- source_ids must reference source_id values present in sources_used.
- render source_ids as numeric refs that map cleanly to [1], [2], [3] style.
- For context-only claims, include the context source id.

Focus on:
1) discoverability for search + AI answer presence
2) citation readiness and supporting evidence gaps
3) explicit competitor benchmarking scope and implications
4) practical first-priority actions`;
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

function isInvalidApiKeyError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return message.includes("api_key_invalid") || message.includes("api key not valid");
}

export async function generateAudit(input: GenerateAuditInput): Promise<GenerateAuditResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error(
      "GEMINI_API_KEY_MISSING: Add a valid GEMINI_API_KEY in .env.local, then restart the dev server.",
    );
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
      if (isInvalidApiKeyError(error)) {
        throw new Error(
          "GEMINI_API_KEY_INVALID: The configured GEMINI_API_KEY is invalid. Update .env.local with a valid key and restart the dev server.",
        );
      }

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
