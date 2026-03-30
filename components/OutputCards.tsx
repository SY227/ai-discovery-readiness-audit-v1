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
    clamp(90 - audit.pages_to_create_or_improve.length * 8.5 - audit.visibility_gaps.length * 2.5, 26, 90),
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
    <div className="rounded-2xl border border-amber-300/70 bg-amber-100/80 p-4 shadow-[0_10px_24px_rgba(180,100,18,0.12)]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-800">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold tracking-tight text-amber-950">{score}</p>
        <span className="rounded-full bg-amber-200 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
          {band}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-amber-900/85">{helper}</p>
    </div>
  );
}

function Card({
  title,
  children,
  onCopy,
  className,
}: {
  title: string;
  children: React.ReactNode;
  onCopy: () => void;
  className?: string;
}) {
  return (
    <article
      className={`rounded-3xl border border-amber-200/70 bg-white/95 p-5 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-6 ${className ?? ""}`}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h4 className="text-base font-semibold tracking-tight text-zinc-900">{title}</h4>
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
    <section className="space-y-5">
      <Card
        title="Executive readiness snapshot"
        onCopy={() =>
          onCopySection(
            "Executive readiness snapshot",
            `Discovery readiness: ${scores.discoveryReadiness}\nCitation readiness: ${scores.citationReadiness}\nCompetitive position: ${scores.competitivePosition}\nContent coverage: ${scores.contentCoverage}\nUrgency: ${scores.urgency}`,
          )
        }
      >
        <p className="mb-4 text-xs text-zinc-500">
          Directional audit scores inferred from model outputs and confidence signals. Use for prioritization,
          not as exact ranking truth.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <ScoreCard
            title="Discovery readiness"
            score={scores.discoveryReadiness}
            helper="How likely your current assets can be found for core intent themes."
          />
          <ScoreCard
            title="Citation readiness"
            score={scores.citationReadiness}
            helper="How likely your content can support answer-ready, citable statements."
          />
          <ScoreCard
            title="Competitive position"
            score={scores.competitivePosition}
            helper="Relative position signal against competitor framing in your category."
          />
          <ScoreCard
            title="Content coverage"
            score={scores.contentCoverage}
            helper="How complete your page coverage appears across key discovery needs."
          />
          <ScoreCard
            title="Urgency level"
            score={scores.urgency}
            helper="Higher score means higher urgency to close discovery and citation gaps."
            inverse
          />
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card
          title="What to fix first"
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
          <ul className="space-y-3">
            {audit.priority_actions.slice(0, 4).map((item, index) => (
              <li key={`${item.priority}-${index}`} className="rounded-2xl border border-amber-100 bg-amber-50/55 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-zinc-900">{item.priority}</p>
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                    {item.effort} effort
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-zinc-700">{compact(item.action, 130)}</p>
                <p className="mt-1 text-xs text-zinc-500">Expected: {compact(item.expected_outcome, 115)}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Pages/content to create or improve"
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
          <ul className="space-y-3">
            {audit.pages_to_create_or_improve.slice(0, 3).map((item, index) => (
              <li key={`${item.page}-${index}`} className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.page}</p>
                <p className="mt-1 text-sm text-zinc-700">{compact(item.reason, 120)}</p>
                <p className="mt-1.5 text-xs text-zinc-500">Must include: {item.must_include.slice(0, 3).join(" • ")}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          title="Brand + discovery read"
          onCopy={() =>
            onCopySection(
              "Brand + discovery read",
              `Brand summary: ${audit.brand_summary}\n\nAudience inference: ${audit.audience_inference}\n\nDiscovery readiness summary: ${audit.discovery_readiness_summary}`,
            )
          }
        >
          <p className="text-sm text-zinc-700">{compact(audit.brand_summary, 220)}</p>
          <p className="mt-2 text-sm text-zinc-600">{compact(audit.audience_inference, 180)}</p>
          <p className="mt-3 rounded-xl bg-amber-50/70 px-3 py-2 text-sm text-amber-900">
            {compact(audit.discovery_readiness_summary, 190)}
          </p>
        </Card>

        <Card
          title="Visibility gaps"
          onCopy={() =>
            onCopySection(
              "Visibility gaps",
              audit.visibility_gaps
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.gap}\n- Why it matters: ${item.why_it_matters}\n- Confidence: ${item.confidence}\n- Evidence: ${item.evidence}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-2.5">
            {audit.visibility_gaps.slice(0, 3).map((item, index) => (
              <li key={`${item.gap}-${index}`} className="rounded-xl bg-zinc-50 px-3 py-2.5">
                <p className="text-sm font-semibold text-zinc-900">{compact(item.gap, 90)}</p>
                <p className="mt-1 text-xs text-zinc-600">{compact(item.why_it_matters, 100)}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Competitor + citation signals"
          onCopy={() =>
            onCopySection(
              "Competitor + citation signals",
              `Competitor visibility read:\n${audit.competitor_visibility_read
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.competitor}\n- Likely edge: ${item.likely_edge}\n- Implication: ${item.implication}`,
                )
                .join("\n\n")}\n\nCitation gap signals:\n${audit.citation_gap_signals
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.signal}\n- Impact: ${item.impact}\n- Action: ${item.action}`,
                )
                .join("\n\n")}`,
            )
          }
        >
          <ul className="space-y-2.5">
            {audit.competitor_visibility_read.slice(0, 2).map((item, index) => (
              <li key={`${item.competitor}-${index}`} className="rounded-xl bg-zinc-50 px-3 py-2.5">
                <p className="text-sm font-semibold text-zinc-900">{item.competitor}</p>
                <p className="mt-1 text-xs text-zinc-600">{compact(item.likely_edge, 105)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50/65 px-3 py-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">Top citation signal</p>
            <p className="mt-1 text-sm text-amber-950">{compact(audit.citation_gap_signals[0]?.signal ?? "", 120)}</p>
            <p className="mt-1 text-xs text-amber-900/80">
              Action: {compact(audit.citation_gap_signals[0]?.action ?? "", 115)}
            </p>
          </div>
        </Card>
      </div>

      <section className="rounded-3xl border border-amber-200/70 bg-white/95 p-5 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-6">
        <h4 className="text-base font-semibold tracking-tight text-zinc-900">Detailed sections</h4>
        <p className="mt-1 text-xs text-zinc-500">Open only when you need deeper operator detail.</p>

        <div className="mt-4 space-y-3">
          <details className="group rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-900 marker:text-amber-700">
              Full answer/citation gap signals
            </summary>
            <ul className="mt-3 space-y-2">
              {audit.citation_gap_signals.map((item, index) => (
                <li key={`${item.signal}-${index}`} className="rounded-xl bg-white px-3 py-2">
                  <p className="text-sm font-medium text-zinc-900">{item.signal}</p>
                  <p className="text-xs text-zinc-600">Impact: {compact(item.impact, 150)}</p>
                  <p className="text-xs text-zinc-600">Action: {compact(item.action, 150)}</p>
                </li>
              ))}
            </ul>
          </details>

          <details className="group rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-900 marker:text-amber-700">
              Suggested prompt/query areas to monitor next
            </summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
              {audit.monitoring_prompt_areas.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </details>

          <details className="group rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-900 marker:text-amber-700">
              Notes and assumptions
            </summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-700">
              {audit.notes_and_assumptions.map((item, index) => (
                <li key={`${item}-${index}`}>{item}</li>
              ))}
            </ul>
          </details>
        </div>
      </section>
    </section>
  );
}
