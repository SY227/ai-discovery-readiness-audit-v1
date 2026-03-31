import type { PageDigest } from "@/lib/fetchPage";
import { AuditSchema, type AuditResult } from "@/lib/schema";
import { buildSourceCatalog, type SourceCatalogItem } from "@/lib/sourceCatalog";

export interface AuditRepairContext {
  rawInput: string;
  pages: PageDigest[];
  detectedUrls: string[];
  competitorUrls: string[];
  fetchErrors: string[];
}

export interface AuditRepairResult {
  audit: AuditResult;
  notes: string[];
  repaired: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function clipText(value: string, max: number): string {
  if (value.length <= max) return value;
  const clipped = value.slice(0, max);
  const lastSpace = clipped.lastIndexOf(" ");
  if (lastSpace > Math.floor(max * 0.6)) {
    return clipped.slice(0, lastSpace).trim();
  }
  return clipped.trim();
}

function fitText(
  value: unknown,
  options: {
    min: number;
    max: number;
    fallback: string;
    pad?: string;
  },
): string {
  const fallback = clipText(cleanText(options.fallback), options.max);
  let text = cleanText(typeof value === "string" ? value : String(value ?? ""));

  if (!text) {
    text = fallback;
  }

  if (text.length > options.max) {
    text = clipText(text, options.max);
  }

  if (text.length < options.min) {
    const pad = cleanText(
      options.pad || "based on available inputs and reasonable operator assumptions.",
    );
    const grown = cleanText(`${text} ${pad}`);
    text = grown.length >= options.min ? grown : fallback;
  }

  if (text.length < options.min) {
    text = fallback;
  }

  return clipText(text, options.max);
}

function normalizeConfidence(value: unknown): "high" | "medium" | "low" {
  const raw = cleanText(String(value ?? "")).toLowerCase();
  if (!raw) return "medium";
  if (raw.includes("high") || raw === "h") return "high";
  if (raw.includes("low") || raw === "l") return "low";
  return "medium";
}

function normalizeEffort(value: unknown): "low" | "medium" | "high" {
  const raw = cleanText(String(value ?? "")).toLowerCase();
  if (!raw) return "medium";

  if (
    raw.includes("low") ||
    raw.includes("quick") ||
    raw.includes("easy") ||
    raw.includes("fast")
  ) {
    return "low";
  }

  if (
    raw.includes("high") ||
    raw.includes("hard") ||
    raw.includes("heavy") ||
    raw.includes("complex")
  ) {
    return "high";
  }

  return "medium";
}

function normalizeBasis(value: unknown): "observed" | "inferred" {
  const raw = cleanText(String(value ?? "")).toLowerCase();
  if (raw.includes("observ")) return "observed";
  return "inferred";
}

function normalizeBenchmarkBasis(value: unknown): "provided" | "detected" | "inferred" {
  const raw = cleanText(String(value ?? "")).toLowerCase();
  if (raw.includes("provid")) return "provided";
  if (raw.includes("detect")) return "detected";
  return "inferred";
}

function normalizeSourceId(value: unknown, fallback: string): string {
  const text = cleanText(String(value ?? ""));
  if (!text) return fallback;

  const numeric = text.match(/^\d+$/);
  if (numeric) return numeric[0];

  const legacy = text.match(/^S(\d+)$/i);
  if (legacy?.[1]) return legacy[1];

  return fallback;
}

function normalizeSourceIds(
  value: unknown,
  allowedIds: string[],
  fallbackId: string,
): string[] {
  const ids = asArray(value)
    .map((item) => {
      const raw = cleanText(String(item ?? ""));
      if (/^\d+$/.test(raw)) return raw;
      const legacy = raw.match(/^S(\d+)$/i);
      return legacy?.[1] ?? raw;
    })
    .filter((id) => allowedIds.includes(id));

  const unique = [...new Set(ids)].slice(0, 4);

  if (unique.length > 0) return unique;
  return [fallbackId];
}

function optionalUrl(value: unknown): string | undefined {
  const text = cleanText(String(value ?? ""));
  if (!text) return undefined;
  try {
    const parsed = new URL(text);
    return parsed.toString().slice(0, 280);
  } catch {
    return undefined;
  }
}

function detectBrandName(context: AuditRepairContext): string {
  for (const url of context.detectedUrls) {
    try {
      const hostname = new URL(url).hostname.replace(/^www\./, "");
      const root = hostname.split(".")[0];
      if (root) {
        return root
          .replace(/[-_]/g, " ")
          .replace(/\b\w/g, (char) => char.toUpperCase())
          .trim();
      }
    } catch {
      // no-op
    }
  }

  const firstLine = context.rawInput
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 2);

  if (firstLine) return firstLine.slice(0, 40);
  return "This brand";
}

interface BenchmarkSeed {
  competitor: string;
  url?: string;
  benchmark_basis: "provided" | "detected" | "inferred";
}

function detectBenchmarkSeeds(context: AuditRepairContext): BenchmarkSeed[] {
  const seeds: BenchmarkSeed[] = [];

  for (const competitorUrl of context.competitorUrls.slice(0, 4)) {
    try {
      const hostname = new URL(competitorUrl).hostname.replace(/^www\./, "");
      const name = hostname.split(".")[0]
        ?.replace(/[-_]/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase())
        .trim();
      if (name) {
        seeds.push({
          competitor: name,
          url: competitorUrl,
          benchmark_basis: "provided",
        });
      }
    } catch {
      // no-op
    }
  }

  const lineMatches = context.rawInput
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(competitor|alternative|vs\.?|compare)/i.test(line))
    .slice(0, 4);

  for (const line of lineMatches) {
    const match = line.match(/(?:competitor|alternative|vs\.?|compare)\s*:?[\s-]*([^\n.,;|]+)/i);
    if (match?.[1]) {
      const name = match[1]
        .replace(/https?:\/\/[^\s]+/gi, "")
        .replace(/\b(too|for|our|us|and|the)\b/gi, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);

      if (name.length > 1) {
        seeds.push({
          competitor: name,
          benchmark_basis: "provided",
        });
      }
    }
  }

  if (seeds.length === 0) {
    const competitorPages = context.pages.filter((page) => page.role === "competitor");
    for (const page of competitorPages.slice(0, 2)) {
      try {
        const hostname = new URL(page.url).hostname.replace(/^www\./, "");
        const name = hostname.split(".")[0]
          ?.replace(/[-_]/g, " ")
          .replace(/\b\w/g, (char) => char.toUpperCase())
          .trim();
        if (name) {
          seeds.push({
            competitor: name,
            url: page.url,
            benchmark_basis: "detected",
          });
        }
      } catch {
        // no-op
      }
    }
  }

  const deduped: BenchmarkSeed[] = [];
  const seen = new Set<string>();

  for (const seed of seeds) {
    const key = seed.competitor.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(seed);
  }

  if (deduped.length > 0) {
    return deduped.slice(0, 5);
  }

  return [
    {
      competitor: "Likely category leader",
      benchmark_basis: "inferred",
    },
  ];
}

function buildFallbacks(context: AuditRepairContext) {
  const brand = detectBrandName(context);
  const hasFetchedPages = context.pages.length > 0;
  const sourceHint = hasFetchedPages
    ? "based on observed page copy and structure"
    : "based on raw input context only";

  const sourcesUsed = buildSourceCatalog(context.pages);
  const sourceIds = sourcesUsed.map((source) => source.source_id);
  const primarySourceId = sourceIds[0] ?? "1";

  const benchmarkSeeds = detectBenchmarkSeeds(context);

  return {
    sourcesUsed,
    sourceIds,
    primarySourceId,
    benchmarkedAgainst: benchmarkSeeds.map((seed) => ({
      competitor: seed.competitor,
      url: seed.url,
      benchmark_basis: seed.benchmark_basis,
      basis: seed.benchmark_basis === "inferred" ? ("inferred" as const) : ("observed" as const),
      source_ids: [primarySourceId],
      benchmark_note:
        seed.benchmark_basis === "inferred"
          ? "Inferred competitor reference from category context where explicit competitor URLs were not provided."
          : "Included from explicit competitor input or detected competitor page context in this run.",
    })),
    brandSummary:
      `${brand} appears to be positioned around a focused offer with a clear customer pain point, ` +
      `but current discovery signals suggest messaging and proof depth may need tightening for stronger findability and citation readiness.`,
    audienceInference:
      `Likely audience includes operators or decision-makers evaluating practical outcomes quickly, ` +
      `so concise problem-solution language, evidence, and role-specific pages should improve conversion-quality discovery.`,
    readinessSummary:
      `Current readiness appears promising but uneven: core positioning exists, yet visibility and citation resilience likely depend on ` +
      `clearer intent coverage, better supporting pages, and stronger evidence architecture ${sourceHint}.`,
    visibilityGaps: [
      {
        gap: "Intent coverage is likely too narrow across discovery queries",
        why_it_matters:
          "Limited page-level intent coverage reduces chances of appearing for varied high-intent searches and answer prompts.",
        confidence: "medium" as const,
        evidence:
          hasFetchedPages
            ? "Fetched content shows constrained topical breadth and limited role/use-case expansion."
            : "Input context mentions core positioning, but not a broader set of intent-specific page assets.",
        basis: hasFetchedPages ? ("observed" as const) : ("inferred" as const),
        source_ids: [primarySourceId],
      },
      {
        gap: "Proof and credibility signals look underdeveloped",
        why_it_matters:
          "AI answer and search systems favor claims supported by concrete details, examples, and transparent evidence.",
        confidence: "medium" as const,
        evidence:
          hasFetchedPages
            ? "Observed snippets show positioning language with limited quantified outcomes or customer proof references."
            : "No explicit proof assets or credibility artifacts were included in the provided context.",
        basis: hasFetchedPages ? ("observed" as const) : ("inferred" as const),
        source_ids: [primarySourceId],
      },
      {
        gap: "Entity clarity may be insufficient for reliable citation",
        why_it_matters:
          "When brand, product, and audience context are ambiguous, citation likelihood and answer confidence decline.",
        confidence: "medium" as const,
        evidence:
          "Current inputs suggest opportunities to tighten definitions, differentiators, and structured supporting context.",
        basis: "inferred" as const,
        source_ids: [primarySourceId],
      },
    ],
    competitorRead: benchmarkSeeds.map((seed) => ({
      competitor: seed.competitor,
      likely_edge:
        `${seed.competitor} may present clearer comparison-ready positioning and broader intent coverage across key buyer questions.`,
      implication:
        "If their pages align better to query variants and proof needs, they are more likely to earn both clicks and citations.",
      confidence: "medium" as const,
      basis: seed.benchmark_basis === "inferred" ? ("inferred" as const) : ("observed" as const),
      source_ids: [primarySourceId],
    })),
    citationSignals: [
      {
        signal: "Sparse evidence-backed claims in core messaging",
        impact:
          "Answer systems may avoid citing content when claims are not supported by concrete details or source-like context.",
        action:
          "Add quantified outcomes, concise proof points, and explicit sourcing context on core pages.",
        basis: hasFetchedPages ? ("observed" as const) : ("inferred" as const),
        source_ids: [primarySourceId],
      },
      {
        signal: "Insufficient comparison framing for category alternatives",
        impact:
          "Missing comparison language weakens answer relevance for users evaluating options in prompt-style queries.",
        action:
          "Publish balanced comparison and alternative pages with clear fit criteria and tradeoffs.",
        basis: "inferred" as const,
        source_ids: [primarySourceId],
      },
      {
        signal: "Weak role-specific explanation depth",
        impact:
          "Without role-context content, both search and AI systems struggle to match nuanced intent for targeted audiences.",
        action:
          "Create role- and use-case pages with problem statements, workflow examples, and expected outcomes.",
        basis: "inferred" as const,
        source_ids: [primarySourceId],
      },
    ],
    priorityActions: [
      {
        priority: "Clarify core entity framing",
        action:
          "Tighten homepage and product copy so category, audience, and differentiator are explicit in opening sections.",
        expected_outcome:
          "Higher relevance for core discovery queries and stronger baseline comprehension for citation workflows.",
        effort: "low" as const,
      },
      {
        priority: "Expand intent-specific pages",
        action:
          "Create pages mapped to primary buyer intents, including alternatives, comparisons, and implementation questions.",
        expected_outcome:
          "Broader discoverability across high-intent searches and prompt-style answer queries.",
        effort: "medium" as const,
      },
      {
        priority: "Strengthen proof architecture",
        action:
          "Add concrete outcomes, examples, and credibility markers to key pages where strategic claims are made.",
        expected_outcome:
          "Improved trust and greater probability of citation in AI-assisted answer surfaces.",
        effort: "medium" as const,
      },
      {
        priority: "Implement query monitoring loop",
        action:
          "Track recurring search and AI prompt patterns and refresh content where answer fit is weak.",
        expected_outcome:
          "Faster iteration on gaps and steadier gains in answer and search visibility.",
        effort: "low" as const,
      },
    ],
    pages: [
      {
        page: "Category + positioning page",
        reason:
          "A focused category-definition page improves entity clarity and supports high-level discovery intent.",
        must_include: [
          "Problem framing by audience",
          "Clear differentiator versus alternatives",
          "Practical outcomes and proof references",
        ],
      },
      {
        page: "Alternatives/comparison page",
        reason:
          "Comparison-ready content increases relevance for users evaluating options and supports citation-ready context.",
        must_include: [
          "Who this is best for",
          "Tradeoff table with plain-language criteria",
          "Implementation and switching guidance",
        ],
      },
      {
        page: "Use-case evidence page",
        reason:
          "Use-case depth with outcomes helps answer systems and search users trust that claims are grounded.",
        must_include: [
          "Role-specific scenarios",
          "Before/after outcomes",
          "Operational proof elements",
        ],
      },
    ],
    monitoring: [
      `${brand} alternative for [audience/problem]`,
      `${brand} vs [competitor] decision criteria`,
      `${brand} implementation timeline and effort`,
      `best tools for [pain point] for [audience role]`,
    ],
    notes: [
      hasFetchedPages
        ? "Findings blend fetched page observations with inference from the supplied context."
        : "No public URL fetch context was available, so findings are based on supplied text and structured assumptions.",
      "This benchmark is directional and prioritization-focused; it does not claim precise ranking positions.",
      context.fetchErrors.length > 0
        ? `Some fetch operations failed and may limit evidence depth: ${context.fetchErrors.slice(0, 2).join(" | ")}`
        : "Additional evidence depth would improve confidence, especially for competitor and citation analysis.",
    ],
  };
}

function normalizeSourcesUsed(
  value: unknown,
  fallbackSources: SourceCatalogItem[],
  notes: string[],
): SourceCatalogItem[] {
  const sourceArray = asArray(value);

  const normalized = sourceArray
    .map((item, index) => {
      const record = asRecord(item);
      const fallback = fallbackSources[index % fallbackSources.length];

      if (!record) {
        notes.push(`sources_used[${index}] was malformed and replaced.`);
      }

      return {
        source_id: normalizeSourceId(record?.source_id, fallback.source_id),
        title: fitText(record?.title, {
          min: 3,
          max: 180,
          fallback: fallback.title,
        }),
        url: fitText(record?.url, {
          min: 4,
          max: 300,
          fallback: fallback.url,
        }),
        role: (["primary", "supporting", "competitor", "context"] as const).includes(
          String(record?.role) as never,
        )
          ? (record?.role as "primary" | "supporting" | "competitor" | "context")
          : fallback.role,
      };
    })
    .slice(0, 10);

  while (normalized.length < 1) {
    normalized.push(fallbackSources[normalized.length % fallbackSources.length]);
    notes.push("sources_used padded to minimum count.");
  }

  const deduped: SourceCatalogItem[] = [];
  const seen = new Set<string>();

  for (const source of normalized) {
    if (seen.has(source.source_id)) continue;
    seen.add(source.source_id);
    deduped.push(source);
  }

  if (deduped.length === 0) {
    return [fallbackSources[0]];
  }

  return deduped;
}

export function repairAuditCandidate(
  candidate: unknown,
  context: AuditRepairContext,
): AuditRepairResult {
  const notes: string[] = [];
  const source = asRecord(candidate) ?? {};
  const fallback = buildFallbacks(context);

  if (!asRecord(candidate)) {
    notes.push("Top-level response was not a JSON object; fallback structure applied.");
  }

  const sources_used = normalizeSourcesUsed(source.sources_used, fallback.sourcesUsed, notes);
  const sourceIds = sources_used.map((item) => item.source_id);
  const defaultSourceId = sourceIds[0] ?? "1";

  const brand_summary = fitText(source.brand_summary, {
    min: 40,
    max: 600,
    fallback: fallback.brandSummary,
  });

  const audience_inference = fitText(source.audience_inference, {
    min: 30,
    max: 500,
    fallback: fallback.audienceInference,
  });

  const discovery_readiness_summary = fitText(source.discovery_readiness_summary, {
    min: 40,
    max: 700,
    fallback: fallback.readinessSummary,
  });

  const benchmarked_against = asArray(source.benchmarked_against)
    .map((item, index) => {
      const record = asRecord(item);
      const fallbackItem =
        fallback.benchmarkedAgainst[index % fallback.benchmarkedAgainst.length];

      if (!record) {
        notes.push(`benchmarked_against[${index}] was malformed and replaced.`);
      }

      return {
        competitor: fitText(record?.competitor, {
          min: 2,
          max: 80,
          fallback: fallbackItem.competitor,
        }),
        url: optionalUrl(record?.url) ?? fallbackItem.url,
        benchmark_basis: normalizeBenchmarkBasis(
          record?.benchmark_basis ?? fallbackItem.benchmark_basis,
        ),
        basis: normalizeBasis(record?.basis ?? fallbackItem.basis),
        source_ids: normalizeSourceIds(record?.source_ids, sourceIds, defaultSourceId),
        benchmark_note: fitText(record?.benchmark_note, {
          min: 12,
          max: 220,
          fallback: fallbackItem.benchmark_note,
        }),
      };
    })
    .slice(0, 5);

  while (benchmarked_against.length < 1) {
    benchmarked_against.push(fallback.benchmarkedAgainst[0]);
    notes.push("benchmarked_against padded to minimum count.");
  }

  const visibility_gaps = asArray(source.visibility_gaps)
    .map((item, index) => {
      const record = asRecord(item);
      const defaultItem = fallback.visibilityGaps[index % fallback.visibilityGaps.length];

      if (!record) {
        notes.push(`visibility_gaps[${index}] was malformed and replaced.`);
      }

      return {
        gap: fitText(record?.gap, {
          min: 8,
          max: 180,
          fallback: defaultItem.gap,
        }),
        why_it_matters: fitText(record?.why_it_matters, {
          min: 12,
          max: 240,
          fallback: defaultItem.why_it_matters,
        }),
        confidence: normalizeConfidence(record?.confidence ?? defaultItem.confidence),
        evidence: fitText(record?.evidence, {
          min: 12,
          max: 280,
          fallback: defaultItem.evidence,
        }),
        basis: normalizeBasis(record?.basis ?? defaultItem.basis),
        source_ids: normalizeSourceIds(record?.source_ids, sourceIds, defaultSourceId),
      };
    })
    .slice(0, 8);

  while (visibility_gaps.length < 3) {
    visibility_gaps.push(
      fallback.visibilityGaps[visibility_gaps.length % fallback.visibilityGaps.length],
    );
    notes.push("visibility_gaps padded to minimum count.");
  }

  const competitor_visibility_read = asArray(source.competitor_visibility_read)
    .map((item, index) => {
      const record = asRecord(item);
      const defaultItem = fallback.competitorRead[index % fallback.competitorRead.length];

      if (!record) {
        notes.push(`competitor_visibility_read[${index}] was malformed and replaced.`);
      }

      return {
        competitor: fitText(record?.competitor, {
          min: 2,
          max: 80,
          fallback: defaultItem.competitor,
        }),
        likely_edge: fitText(record?.likely_edge, {
          min: 10,
          max: 220,
          fallback: defaultItem.likely_edge,
        }),
        implication: fitText(record?.implication, {
          min: 12,
          max: 220,
          fallback: defaultItem.implication,
        }),
        confidence: normalizeConfidence(record?.confidence ?? defaultItem.confidence),
        basis: normalizeBasis(record?.basis ?? defaultItem.basis),
        source_ids: normalizeSourceIds(record?.source_ids, sourceIds, defaultSourceId),
      };
    })
    .slice(0, 5);

  while (competitor_visibility_read.length < 1) {
    competitor_visibility_read.push(
      fallback.competitorRead[competitor_visibility_read.length % fallback.competitorRead.length],
    );
    notes.push("competitor_visibility_read padded to minimum count.");
  }

  const citation_gap_signals = asArray(source.citation_gap_signals)
    .map((item, index) => {
      const record = asRecord(item);
      const defaultItem = fallback.citationSignals[index % fallback.citationSignals.length];

      if (!record) {
        notes.push(`citation_gap_signals[${index}] was malformed and replaced.`);
      }

      return {
        signal: fitText(record?.signal, {
          min: 10,
          max: 220,
          fallback: defaultItem.signal,
        }),
        impact: fitText(record?.impact, {
          min: 12,
          max: 220,
          fallback: defaultItem.impact,
        }),
        action: fitText(record?.action, {
          min: 10,
          max: 220,
          fallback: defaultItem.action,
        }),
        basis: normalizeBasis(record?.basis ?? defaultItem.basis),
        source_ids: normalizeSourceIds(record?.source_ids, sourceIds, defaultSourceId),
      };
    })
    .slice(0, 7);

  while (citation_gap_signals.length < 3) {
    citation_gap_signals.push(
      fallback.citationSignals[citation_gap_signals.length % fallback.citationSignals.length],
    );
    notes.push("citation_gap_signals padded to minimum count.");
  }

  const priority_actions = asArray(source.priority_actions)
    .map((item, index) => {
      const record = asRecord(item);
      const defaultItem = fallback.priorityActions[index % fallback.priorityActions.length];

      if (!record) {
        notes.push(`priority_actions[${index}] was malformed and replaced.`);
      }

      const priorityRaw = fitText(record?.priority, {
        min: 2,
        max: 80,
        fallback: defaultItem.priority,
      });

      const priority = fitText(priorityRaw.length < 6 ? `Priority: ${priorityRaw}` : priorityRaw, {
        min: 6,
        max: 80,
        fallback: defaultItem.priority,
      });

      return {
        priority,
        action: fitText(record?.action, {
          min: 12,
          max: 220,
          fallback: defaultItem.action,
        }),
        expected_outcome: fitText(record?.expected_outcome, {
          min: 12,
          max: 220,
          fallback: defaultItem.expected_outcome,
        }),
        effort: normalizeEffort(record?.effort ?? defaultItem.effort),
      };
    })
    .slice(0, 8);

  while (priority_actions.length < 4) {
    priority_actions.push(fallback.priorityActions[priority_actions.length % fallback.priorityActions.length]);
    notes.push("priority_actions padded to minimum count.");
  }

  const pages_to_create_or_improve = asArray(source.pages_to_create_or_improve)
    .map((item, index) => {
      const record = asRecord(item);
      const defaultItem = fallback.pages[index % fallback.pages.length];

      if (!record) {
        notes.push(`pages_to_create_or_improve[${index}] was malformed and replaced.`);
      }

      const mustInclude = asArray(record?.must_include)
        .map((line) =>
          fitText(line, {
            min: 4,
            max: 120,
            fallback: defaultItem.must_include[0],
          }),
        )
        .slice(0, 6);

      while (mustInclude.length < 2) {
        mustInclude.push(defaultItem.must_include[mustInclude.length % defaultItem.must_include.length]);
        notes.push(`pages_to_create_or_improve[${index}] must_include padded.`);
      }

      return {
        page: fitText(record?.page, {
          min: 4,
          max: 120,
          fallback: defaultItem.page,
        }),
        reason: fitText(record?.reason, {
          min: 12,
          max: 240,
          fallback: defaultItem.reason,
        }),
        must_include: mustInclude,
      };
    })
    .slice(0, 7);

  while (pages_to_create_or_improve.length < 3) {
    pages_to_create_or_improve.push(
      fallback.pages[pages_to_create_or_improve.length % fallback.pages.length],
    );
    notes.push("pages_to_create_or_improve padded to minimum count.");
  }

  const monitoring_prompt_areas = asArray(source.monitoring_prompt_areas)
    .map((item, index) =>
      fitText(item, {
        min: 10,
        max: 180,
        fallback: fallback.monitoring[index % fallback.monitoring.length],
      }),
    )
    .slice(0, 10);

  while (monitoring_prompt_areas.length < 4) {
    monitoring_prompt_areas.push(
      fallback.monitoring[monitoring_prompt_areas.length % fallback.monitoring.length],
    );
    notes.push("monitoring_prompt_areas padded to minimum count.");
  }

  const notes_and_assumptions = asArray(source.notes_and_assumptions)
    .map((item, index) =>
      fitText(item, {
        min: 10,
        max: 260,
        fallback: fallback.notes[index % fallback.notes.length],
      }),
    )
    .slice(0, 8);

  while (notes_and_assumptions.length < 3) {
    notes_and_assumptions.push(fallback.notes[notes_and_assumptions.length % fallback.notes.length]);
    notes.push("notes_and_assumptions padded to minimum count.");
  }

  const normalizedCandidate = {
    brand_summary,
    audience_inference,
    discovery_readiness_summary,
    benchmarked_against,
    sources_used,
    visibility_gaps,
    competitor_visibility_read,
    citation_gap_signals,
    priority_actions,
    pages_to_create_or_improve,
    monitoring_prompt_areas,
    notes_and_assumptions,
  };

  const parsed = AuditSchema.parse(normalizedCandidate);

  return {
    audit: parsed,
    repaired: notes.length > 0,
    notes,
  };
}
