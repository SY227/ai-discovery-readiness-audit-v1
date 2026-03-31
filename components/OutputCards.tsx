import type { AuditResult } from "@/lib/schema";

interface OutputCardsProps {
  audit: AuditResult;
  onCopySection: (title: string, value: string) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function compact(value: string, max = 160): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function refs(sourceIds: string[]): string {
  return sourceIds.map((id) => `[${id}]`).join(" ");
}

function basisTone(basis: "observed" | "inferred") {
  return basis === "observed"
    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : "bg-zinc-100 text-zinc-700 border-zinc-200";
}

function confidenceValue(confidence: "high" | "medium" | "low") {
  if (confidence === "high") return 1;
  if (confidence === "medium") return 0.7;
  return 0.45;
}

function calculateScores(audit: AuditResult) {
  const visibilityRisk =
    audit.visibility_gaps.reduce((sum, item) => sum + confidenceValue(item.confidence), 0) /
    Math.max(1, audit.visibility_gaps.length);

  const competitorRisk =
    audit.competitor_visibility_read.reduce(
      (sum, item) => sum + confidenceValue(item.confidence),
      0,
    ) / Math.max(1, audit.competitor_visibility_read.length);

  const discoveryReadiness = Math.round(clamp(87 - visibilityRisk * 22, 34, 92));
  const citationReadiness = Math.round(
    clamp(86 - audit.citation_gap_signals.length * 4.8 - visibilityRisk * 6, 30, 90),
  );
  const competitivePosition = Math.round(clamp(83 - competitorRisk * 20, 28, 88));
  const contentCoverage = Math.round(
    clamp(
      90 - audit.pages_to_create_or_improve.length * 8.5 - audit.visibility_gaps.length * 2.5,
      26,
      90,
    ),
  );
  const urgency = Math.round(
    clamp(100 - (discoveryReadiness * 0.55 + citationReadiness * 0.45), 12, 94),
  );

  return {
    discoveryReadiness,
    citationReadiness,
    competitivePosition,
    contentCoverage,
    urgency,
  };
}

function bandClass(band: string) {
  if (band === "Strong") {
    return "border-emerald-200 bg-emerald-100 text-emerald-800";
  }

  if (band === "Fair" || band === "Moderate") {
    return "border-amber-200 bg-amber-100 text-amber-900";
  }

  return "border-orange-200 bg-orange-100 text-orange-900";
}

function ScoreCard({
  title,
  score,
  helper,
  inverse,
}: {
  title: string;
  score: number;
  helper: string;
  inverse?: boolean;
}) {
  const band = inverse
    ? score >= 65
      ? "High"
      : score >= 40
        ? "Moderate"
        : "Low"
    : score >= 75
      ? "Strong"
      : score >= 55
        ? "Fair"
        : "Weak";

  return (
    <div className="w-full rounded-2xl border border-amber-300/70 bg-amber-50/55 p-4 shadow-[0_10px_24px_rgba(180,100,18,0.12)] xl:mx-auto xl:max-w-[232px]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-800">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold tracking-tight text-amber-950">{score}</p>
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${bandClass(
            band,
          )}`}
        >
          {band}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-amber-900/85">{helper}</p>
    </div>
  );
}

function Card({
  title,
  subtitle,
  children,
  onCopy,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onCopy: () => void;
  className?: string;
}) {
  return (
    <article
      className={`rounded-3xl border border-amber-200/70 bg-white/95 p-5 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-6 ${className ?? ""}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold tracking-tight text-zinc-900">{title}</h4>
          {subtitle ? <p className="mt-1 text-xs text-zinc-500">{subtitle}</p> : null}
        </div>
        <button
          type="button"
          onClick={onCopy}
          className="rounded-full border border-amber-200 px-3 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-50"
        >
          Copy section
        </button>
      </div>
      <div className="text-sm leading-6 text-zinc-700">{children}</div>
    </article>
  );
}

export function OutputCards({ audit, onCopySection }: OutputCardsProps) {
  const scores = calculateScores(audit);

  return (
    <section className="space-y-2.5">
      <Card
        title="AIO + SEO readiness snapshot"
        subtitle="Directional scoreboard for SEO/AIO visibility, answer presence, and citation readiness."
        onCopy={() =>
          onCopySection(
            "AIO + SEO readiness snapshot",
            `Search visibility readiness: ${scores.discoveryReadiness}\nAI answer citation readiness: ${scores.citationReadiness}\nCompetitive visibility position: ${scores.competitivePosition}\nContent coverage readiness: ${scores.contentCoverage}\nExecution urgency: ${scores.urgency}`,
          )
        }
      >
        <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-5">
          <ScoreCard
            title="Search visibility"
            score={scores.discoveryReadiness}
            helper="How likely your current assets are discoverable for SEO/AIO intent themes."
          />
          <ScoreCard
            title="Answer citation"
            score={scores.citationReadiness}
            helper="Readiness to appear in AI answers with citable, evidence-backed positioning."
          />
          <ScoreCard
            title="Competitive visibility"
            score={scores.competitivePosition}
            helper="How exposed your position looks versus competitor search/answer presence."
          />
          <ScoreCard
            title="Coverage readiness"
            score={scores.contentCoverage}
            helper="Whether page coverage is sufficient across discovery and proof queries."
          />
          <ScoreCard
            title="Execution urgency"
            score={scores.urgency}
            helper="Higher score means faster action needed to close visibility and citation gaps."
            inverse
          />
        </div>
      </Card>

      <Card
        title="Benchmarked against"
        subtitle="Explicit benchmark scope for this run: provided, detected, or cautiously inferred competitors."
        onCopy={() =>
          onCopySection(
            "Benchmarked against",
            audit.benchmarked_against
              .map(
                (item, index) =>
                  `${index + 1}. ${item.competitor}${item.url ? ` (${item.url})` : ""}\n- Basis: ${item.benchmark_basis}\n- Observed vs inferred: ${item.basis}\n- Source refs: ${refs(item.source_ids)}\n- Note: ${item.benchmark_note}`,
              )
              .join("\n\n"),
          )
        }
      >
        <ul className="space-y-1.5">
          {audit.benchmarked_against.map((item, index) => (
            <li key={`${item.competitor}-${index}`} className="rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-zinc-900">{item.competitor}</p>
                <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-700">
                  {item.benchmark_basis}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${basisTone(item.basis)}`}>
                  {item.basis}
                </span>
              </div>
              {item.url ? <p className="text-xs text-zinc-600">{item.url}</p> : null}
              <p className="mt-1 text-xs text-zinc-700">{compact(item.benchmark_note, 150)}</p>
              <p className="mt-1 text-[11px] text-zinc-500">Sources: {refs(item.source_ids)}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title="Sources used"
        subtitle="Source-backed evidence list used for observations and inferred benchmark points."
        onCopy={() =>
          onCopySection(
            "Sources used",
            audit.sources_used
              .map(
                (source) =>
                  `[${source.source_id}] ${source.title}\n- URL: ${source.url}\n- Role: ${source.role}`,
              )
              .join("\n\n"),
          )
        }
      >
        <ul className="space-y-1.5">
          {audit.sources_used.map((source) => (
            <li key={source.source_id} className="rounded-xl bg-zinc-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-700">
                  [{source.source_id}]
                </span>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                  {source.role}
                </span>
                <p className="text-sm font-medium text-zinc-900">{compact(source.title, 120)}</p>
              </div>
              <p className="mt-1 text-xs text-zinc-600">{source.url}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title="Brand + discoverability read"
        subtitle="How your offer likely reads to search engines and AI answer systems."
        onCopy={() =>
          onCopySection(
            "Brand + discovery read",
            `Brand summary: ${audit.brand_summary}\n\nAudience inference: ${audit.audience_inference}\n\nDiscovery readiness summary: ${audit.discovery_readiness_summary}`,
          )
        }
      >
        <p className="text-sm text-zinc-700">{compact(audit.brand_summary, 240)}</p>
        <p className="mt-2 text-sm text-zinc-600">{compact(audit.audience_inference, 190)}</p>
        <p className="mt-3 rounded-xl bg-amber-50/70 px-3 py-2 text-sm text-amber-900">
          {compact(audit.discovery_readiness_summary, 210)}
        </p>
      </Card>

      <Card
        title="SEO/AIO visibility gaps"
        subtitle="Likely blockers reducing discoverability, answer presence, and citation confidence."
        onCopy={() =>
          onCopySection(
            "Visibility gaps",
            audit.visibility_gaps
              .map(
                (item, index) =>
                  `${index + 1}. ${item.gap}\n- Why it matters: ${item.why_it_matters}\n- Confidence: ${item.confidence}\n- Basis: ${item.basis}\n- Source refs: ${refs(item.source_ids)}\n- Evidence: ${item.evidence}`,
              )
              .join("\n\n"),
          )
        }
      >
        <ul className="space-y-1.5">
          {audit.visibility_gaps.slice(0, 4).map((item, index) => (
            <li key={`${item.gap}-${index}`} className="rounded-xl bg-zinc-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-zinc-900">{compact(item.gap, 110)}</p>
                <div className="flex items-center gap-1.5">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${basisTone(item.basis)}`}>
                    {item.basis}
                  </span>
                  <span className="rounded-full bg-zinc-200 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-700">
                    {item.confidence}
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs text-zinc-600">{compact(item.why_it_matters, 130)}</p>
              <p className="mt-1 text-[11px] text-zinc-500">{refs(item.source_ids)}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title="Competitor + citation pressure"
        subtitle="Where rivals or citation signals may be outranking your current narrative."
        onCopy={() =>
          onCopySection(
            "Competitor + citation signals",
            `Competitor visibility read:\n${audit.competitor_visibility_read
              .map(
                (item, index) =>
                  `${index + 1}. ${item.competitor}\n- Likely edge: ${item.likely_edge}\n- Implication: ${item.implication}\n- Basis: ${item.basis}\n- Source refs: ${refs(item.source_ids)}`,
              )
              .join("\n\n")}\n\nCitation gap signals:\n${audit.citation_gap_signals
              .map(
                (item, index) =>
                  `${index + 1}. ${item.signal}\n- Impact: ${item.impact}\n- Action: ${item.action}\n- Basis: ${item.basis}\n- Source refs: ${refs(item.source_ids)}`,
              )
              .join("\n\n")}`,
          )
        }
      >
        <div className="grid gap-1.5 xl:grid-cols-2">
          <ul className="space-y-1.5">
            {audit.competitor_visibility_read.slice(0, 3).map((item, index) => (
              <li key={`${item.competitor}-${index}`} className="rounded-xl bg-zinc-50 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-zinc-900">{item.competitor}</p>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${basisTone(item.basis)}`}>
                    {item.basis}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-600">{compact(item.likely_edge, 120)}</p>
                <p className="mt-1 text-[11px] text-zinc-500">{refs(item.source_ids)}</p>
              </li>
            ))}
          </ul>
          <ul className="space-y-1.5">
            {audit.citation_gap_signals.slice(0, 3).map((item, index) => (
              <li key={`${item.signal}-${index}`} className="rounded-xl border border-amber-100 bg-amber-50/65 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-amber-950">{compact(item.signal, 110)}</p>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${basisTone(item.basis)}`}>
                    {item.basis}
                  </span>
                </div>
                <p className="mt-1 text-xs text-amber-900/80">Action: {compact(item.action, 110)}</p>
                <p className="mt-1 text-[11px] text-amber-900/70">{refs(item.source_ids)}</p>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <div className="grid gap-2.5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card
          title="What to fix first (AIO + SEO action plan)"
          subtitle="Immediate actions to improve search visibility, answer presence, and citation readiness."
          onCopy={() =>
            onCopySection(
              "What to fix first",
              audit.priority_actions
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.priority}\n- Action: ${item.action}\n- Outcome: ${item.expected_outcome}\n- Effort: ${item.effort}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-1.5">
            {audit.priority_actions.map((item, index) => (
              <li key={`${item.priority}-${index}`} className="rounded-2xl border border-amber-100 bg-amber-50/55 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-zinc-900">{item.priority}</p>
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                    {item.effort} effort
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-zinc-700">{compact(item.action, 150)}</p>
                <p className="mt-1 text-xs text-zinc-500">Expected: {compact(item.expected_outcome, 130)}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Pages/content to improve first"
          subtitle="Highest-leverage content coverage gaps for search + AI answer presence."
          onCopy={() =>
            onCopySection(
              "Pages to create or improve",
              audit.pages_to_create_or_improve
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.page}\n- Reason: ${item.reason}\n- Must include: ${item.must_include.join(", ")}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-1.5">
            {audit.pages_to_create_or_improve.map((item, index) => (
              <li key={`${item.page}-${index}`} className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.page}</p>
                <p className="mt-1 text-sm text-zinc-700">{compact(item.reason, 140)}</p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Must include: {item.must_include.slice(0, 4).join(" • ")}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <section className="rounded-3xl border border-amber-200/70 bg-white/95 p-5 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-6">
        <h4 className="text-base font-semibold tracking-tight text-zinc-900">Detailed analysis</h4>
        <p className="mt-1 text-xs text-zinc-500">All sections are expanded for fast operator review.</p>

        <div className="mt-2 grid gap-2 xl:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <h5 className="text-sm font-semibold text-zinc-900">Full answer/citation gap signals</h5>
            <ul className="mt-2 space-y-2">
              {audit.citation_gap_signals.map((item, index) => (
                <li key={`${item.signal}-${index}`} className="rounded-xl bg-white px-3 py-2">
                  <p className="text-sm font-medium text-zinc-900">{item.signal}</p>
                  <p className="text-xs text-zinc-600">Impact: {compact(item.impact, 150)}</p>
                  <p className="text-xs text-zinc-600">Action: {compact(item.action, 150)}</p>
                  <p className="text-[11px] text-zinc-500">
                    {item.basis} • {refs(item.source_ids)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <h5 className="text-sm font-semibold text-zinc-900">Suggested prompt/query areas to monitor next</h5>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
              {audit.monitoring_prompt_areas.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 xl:col-span-2">
            <h5 className="text-sm font-semibold text-zinc-900">Notes and assumptions</h5>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
              {audit.notes_and_assumptions.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-amber-200/70 bg-white/95 p-5 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-6">
        <h4 className="text-base font-semibold tracking-tight text-zinc-900">Source appendix</h4>
        <p className="mt-1 text-xs text-zinc-500">
          Full reference list for inline citations used throughout this benchmark.
        </p>
        <ul className="mt-2 space-y-1.5">
          {audit.sources_used.map((source) => (
            <li key={`appendix-${source.source_id}`} className="rounded-xl bg-zinc-50 px-3 py-2.5 text-sm text-zinc-700">
              <span className="font-semibold text-zinc-900">[{source.source_id}]</span> {compact(source.title, 120)} — {source.url} — {source.role}
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
