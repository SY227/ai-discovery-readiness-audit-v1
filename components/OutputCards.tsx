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

function concernLevel(score: number, inverse?: boolean) {
  const normalizedRisk = inverse ? score : 100 - score;

  if (normalizedRisk >= 60) {
    return {
      label: "High concern",
      className: "bg-amber-300 text-amber-950",
    };
  }

  if (normalizedRisk >= 38) {
    return {
      label: "Moderate concern",
      className: "bg-amber-200 text-amber-900",
    };
  }

  return {
    label: "Low concern",
    className: "bg-yellow-100 text-amber-800",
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

  const concern = concernLevel(score, inverse);

  return (
    <div className="rounded-2xl border border-amber-300/70 bg-amber-100/80 p-4 shadow-[0_10px_24px_rgba(180,100,18,0.12)]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-800">{title}</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold tracking-tight text-amber-950">{score}</p>
        <span className="rounded-full bg-amber-200 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
          {band}
        </span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-3">
        <p className="text-xs leading-5 text-amber-900/85">{helper}</p>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${concern.className}`}>
          {concern.label}
        </span>
      </div>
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
    <section className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card
          title="What to fix first (AIO + SEO action plan)"
          subtitle="Immediate actions to improve search visibility, AI answer presence, and citation readiness."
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
          title="Pages/content to improve first"
          subtitle="Highest-leverage coverage gaps for discovery visibility and answer citations."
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

      <Card
        title="AIO + SEO readiness snapshot"
        subtitle="Directional scoreboard for discoverability, search visibility, AI answer presence, and citation confidence."
        onCopy={() =>
          onCopySection(
            "AIO + SEO readiness snapshot",
            `Search visibility readiness: ${scores.discoveryReadiness}\nAI answer citation readiness: ${scores.citationReadiness}\nCompetitive visibility position: ${scores.competitivePosition}\nContent coverage readiness: ${scores.contentCoverage}\nExecution urgency: ${scores.urgency}`,
          )
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <ScoreCard
            title="Search visibility"
            score={scores.discoveryReadiness}
            helper="Likelihood current assets are discoverable for core SEO/AIO intent themes."
          />
          <ScoreCard
            title="Answer citation"
            score={scores.citationReadiness}
            helper="Readiness to appear in AI answers with citable, evidence-backed positioning."
          />
          <ScoreCard
            title="Competitive visibility"
            score={scores.competitivePosition}
            helper="How exposed your current position looks versus competitor answer/search framing."
          />
          <ScoreCard
            title="Coverage readiness"
            score={scores.contentCoverage}
            helper="Whether page coverage appears sufficient across key discovery and proof queries."
          />
          <ScoreCard
            title="Execution urgency"
            score={scores.urgency}
            helper="Higher score means higher urgency to close AIO/SEO visibility and citation gaps."
            inverse
          />
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          title="Brand + discoverability read"
          subtitle="How the offer likely reads to search and AI answer systems."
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
          title="SEO/AIO visibility gaps"
          subtitle="Likely blockers reducing discoverability and answer presence."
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
          title="Competitor + citation pressure"
          subtitle="Where rivals or citation signals may be outranking your narrative."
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
        <h4 className="text-base font-semibold tracking-tight text-zinc-900">Detailed analysis</h4>
        <p className="mt-1 text-xs text-zinc-500">
          Expand when you need full evidence lines and monitoring details.
        </p>

        <div className="mt-4 space-y-3">
          <details className="group rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-900 marker:text-amber-700">
              Full SEO/AIO visibility gap list
            </summary>
            <ul className="mt-3 space-y-2">
              {audit.visibility_gaps.map((item, index) => (
                <li key={`${item.gap}-${index}`} className="rounded-xl bg-white px-3 py-2">
                  <p className="text-sm font-medium text-zinc-900">{item.gap}</p>
                  <p className="text-xs text-zinc-600">Why it matters: {compact(item.why_it_matters, 150)}</p>
                  <p className="text-xs text-zinc-600">Evidence: {compact(item.evidence, 150)}</p>
                </li>
              ))}
            </ul>
          </details>

          <details className="group rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-zinc-900 marker:text-amber-700">
              Full competitor visibility read
            </summary>
            <ul className="mt-3 space-y-2">
              {audit.competitor_visibility_read.map((item, index) => (
                <li key={`${item.competitor}-${index}`} className="rounded-xl bg-white px-3 py-2">
                  <p className="text-sm font-medium text-zinc-900">{item.competitor}</p>
                  <p className="text-xs text-zinc-600">Likely edge: {compact(item.likely_edge, 150)}</p>
                  <p className="text-xs text-zinc-600">Implication: {compact(item.implication, 150)}</p>
                </li>
              ))}
            </ul>
          </details>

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
