import { GoogleGenAI } from "@google/genai";
import { AuditSchema, type AuditResult } from "@/lib/schema";
import type { PageDigest } from "@/lib/fetchPage";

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
}

const SYSTEM_PROMPT = `You are an elite discovery strategist for modern search + AI answer workflows.
Your job is to produce a practical first-pass operator audit.

Rules:
- Return strict JSON only.
- No markdown, no prose outside JSON.
- Be practical, specific, and prioritized.
- Do not claim precise rankings or traffic certainty.
- Distinguish inference from directly observed evidence.
- Use concise, grounded language.
- If data is missing, note assumptions in notes_and_assumptions.
- Avoid generic SEO platitudes.`;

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

  return `${schemaGuide}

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

Do not include fields outside the required JSON shape.`;
}

function parseJsonResponse(value: string): unknown {
  const trimmed = value.trim();
  const withoutFences = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  return JSON.parse(withoutFences);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateAudit(input: GenerateAuditInput): Promise<GenerateAuditResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY environment variable.");
  }

  const client = new GoogleGenAI({ apiKey });

  let lastError: unknown;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: buildUserPrompt(input),
        config: {
          temperature: 0.25,
          topP: 0.9,
          responseMimeType: "application/json",
          systemInstruction: SYSTEM_PROMPT,
        },
      });

      const rawText = response.text;
      if (!rawText) {
        throw new Error("Gemini returned an empty response.");
      }

      const parsed = parseJsonResponse(rawText);
      const audit = AuditSchema.parse(parsed);

      return {
        audit,
        model,
        attemptsUsed: attempt,
      };
    } catch (error) {
      lastError = error;
      console.error(`[generateAudit] attempt ${attempt} failed`, error);

      if (attempt < 3) {
        await sleep(600 * attempt);
      }
    }
  }

  if (lastError instanceof Error) {
    throw new Error(`Gemini audit generation failed after 3 attempts: ${lastError.message}`);
  }

  throw new Error("Gemini audit generation failed after 3 attempts.");
}
