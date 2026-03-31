import { z } from "zod";

const ConfidenceSchema = z.enum(["high", "medium", "low"]);
const EffortSchema = z.enum(["low", "medium", "high"]);
const BasisSchema = z.enum(["observed", "inferred"]);
const BenchmarkBasisSchema = z.enum(["provided", "detected", "inferred"]);
const SourceRoleSchema = z.enum(["primary", "supporting", "competitor", "context"]);
const NumericSourceIdSchema = z.string().regex(/^\d+$/);

const SourceRefSchema = z.array(NumericSourceIdSchema).min(1).max(4);

export const AuditSchema = z.object({
  brand_summary: z
    .string()
    .min(40)
    .max(600)
    .describe("What this brand/product appears to be about."),
  audience_inference: z
    .string()
    .min(30)
    .max(500)
    .describe("Likely audience and buying context inferred from the inputs."),
  discovery_readiness_summary: z
    .string()
    .min(40)
    .max(700)
    .describe("Practical summary of current discovery readiness."),
  benchmarked_against: z
    .array(
      z.object({
        competitor: z.string().min(2).max(80),
        url: z.string().url().max(280).optional(),
        benchmark_basis: BenchmarkBasisSchema,
        basis: BasisSchema,
        source_ids: SourceRefSchema,
        benchmark_note: z.string().min(12).max(220),
      }),
    )
    .min(1)
    .max(5),
  sources_used: z
    .array(
      z.object({
        source_id: NumericSourceIdSchema,
        title: z.string().min(3).max(180),
        url: z.string().min(4).max(300),
        role: SourceRoleSchema,
      }),
    )
    .min(1)
    .max(10),
  visibility_gaps: z
    .array(
      z.object({
        gap: z.string().min(8).max(180),
        why_it_matters: z.string().min(12).max(240),
        confidence: ConfidenceSchema,
        evidence: z.string().min(12).max(280),
        basis: BasisSchema,
        source_ids: SourceRefSchema,
      }),
    )
    .min(3)
    .max(8),
  competitor_visibility_read: z
    .array(
      z.object({
        competitor: z.string().min(2).max(80),
        likely_edge: z.string().min(10).max(220),
        implication: z.string().min(12).max(220),
        confidence: ConfidenceSchema,
        basis: BasisSchema,
        source_ids: SourceRefSchema,
      }),
    )
    .min(1)
    .max(5),
  citation_gap_signals: z
    .array(
      z.object({
        signal: z.string().min(10).max(220),
        impact: z.string().min(12).max(220),
        action: z.string().min(10).max(220),
        basis: BasisSchema,
        source_ids: SourceRefSchema,
      }),
    )
    .min(3)
    .max(7),
  priority_actions: z
    .array(
      z.object({
        priority: z.string().min(6).max(80),
        action: z.string().min(12).max(220),
        expected_outcome: z.string().min(12).max(220),
        effort: EffortSchema,
      }),
    )
    .min(4)
    .max(8),
  pages_to_create_or_improve: z
    .array(
      z.object({
        page: z.string().min(4).max(120),
        reason: z.string().min(12).max(240),
        must_include: z.array(z.string().min(4).max(120)).min(2).max(6),
      }),
    )
    .min(3)
    .max(7),
  monitoring_prompt_areas: z.array(z.string().min(10).max(180)).min(4).max(10),
  notes_and_assumptions: z.array(z.string().min(10).max(260)).min(3).max(8),
});

export type AuditResult = z.infer<typeof AuditSchema>;

export const GenerateRequestSchema = z.object({
  input: z.string().min(20).max(16000),
});
