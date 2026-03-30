import type { AuditResult } from "@/lib/schema";

interface OutputCardsProps {
  audit: AuditResult;
  onCopySection: (title: string, value: string) => void;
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
      className={`rounded-3xl border border-amber-200/70 bg-white/95 p-6 shadow-[0_12px_30px_rgba(193,115,22,0.08)] sm:p-7 ${className ?? ""}`}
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
  return (
    <section className="space-y-6">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="What this brand/product appears to be about"
          onCopy={() => onCopySection("Brand summary", audit.brand_summary)}
        >
          <p>{audit.brand_summary}</p>
        </Card>

        <Card
          title="Discovery readiness summary"
          onCopy={() =>
            onCopySection(
              "Discovery readiness summary",
              `${audit.discovery_readiness_summary}\n\nAudience inference: ${audit.audience_inference}`,
            )
          }
        >
          <p>{audit.discovery_readiness_summary}</p>
          <p className="mt-4 rounded-xl bg-amber-50/80 px-3 py-2 text-sm text-amber-900">
            <span className="font-semibold">Audience inference:</span> {audit.audience_inference}
          </p>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="Where visibility is likely weak"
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
          <ul className="space-y-4">
            {audit.visibility_gaps.map((item, index) => (
              <li key={`${item.gap}-${index}`} className="rounded-2xl bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.gap}</p>
                <p className="mt-1 text-zinc-700">{item.why_it_matters}</p>
                <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
                  Confidence: {item.confidence}
                </p>
                <p className="mt-1 text-sm text-zinc-600">Evidence: {item.evidence}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Competitor visibility read"
          onCopy={() =>
            onCopySection(
              "Competitor visibility read",
              audit.competitor_visibility_read
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.competitor}\n- Likely edge: ${item.likely_edge}\n- Implication: ${item.implication}\n- Confidence: ${item.confidence}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-4">
            {audit.competitor_visibility_read.map((item, index) => (
              <li key={`${item.competitor}-${index}`} className="rounded-2xl bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.competitor}</p>
                <p className="mt-1 text-zinc-700">{item.likely_edge}</p>
                <p className="mt-1 text-sm text-zinc-600">{item.implication}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="Answer/citation gap signals"
          onCopy={() =>
            onCopySection(
              "Citation gap signals",
              audit.citation_gap_signals
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.signal}\n- Impact: ${item.impact}\n- Action: ${item.action}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-4">
            {audit.citation_gap_signals.map((item, index) => (
              <li key={`${item.signal}-${index}`} className="rounded-2xl bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.signal}</p>
                <p className="mt-1 text-zinc-700">{item.impact}</p>
                <p className="mt-1 text-sm text-zinc-600">{item.action}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Priority actions to take first"
          onCopy={() =>
            onCopySection(
              "Priority actions",
              audit.priority_actions
                .map(
                  (item, index) =>
                    `${index + 1}. ${item.priority}\n- Action: ${item.action}\n- Expected outcome: ${item.expected_outcome}\n- Effort: ${item.effort}`,
                )
                .join("\n\n"),
            )
          }
        >
          <ul className="space-y-4">
            {audit.priority_actions.map((item, index) => (
              <li key={`${item.priority}-${index}`} className="rounded-2xl bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.priority}</p>
                <p className="mt-1 text-zinc-700">{item.action}</p>
                <p className="mt-1 text-sm text-zinc-600">Outcome: {item.expected_outcome}</p>
                <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">Effort: {item.effort}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card
          title="Pages/content to create or improve"
          className="xl:col-span-2"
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
          <ul className="space-y-4">
            {audit.pages_to_create_or_improve.map((item, index) => (
              <li key={`${item.page}-${index}`} className="rounded-2xl bg-zinc-50 px-4 py-3">
                <p className="font-semibold text-zinc-900">{item.page}</p>
                <p className="mt-1 text-zinc-700">{item.reason}</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-600">
                  {item.must_include.map((line, lineIndex) => (
                    <li key={`${line}-${lineIndex}`}>{line}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Suggested prompt/query areas to monitor next"
          onCopy={() =>
            onCopySection(
              "Monitoring prompt areas",
              audit.monitoring_prompt_areas.map((item, index) => `${index + 1}. ${item}`).join("\n"),
            )
          }
        >
          <ul className="list-disc space-y-2 pl-5">
            {audit.monitoring_prompt_areas.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </Card>

        <Card
          title="Notes and assumptions"
          onCopy={() =>
            onCopySection(
              "Notes and assumptions",
              audit.notes_and_assumptions.map((item, index) => `${index + 1}. ${item}`).join("\n"),
            )
          }
        >
          <ul className="list-disc space-y-2 pl-5">
            {audit.notes_and_assumptions.map((item, index) => (
              <li key={`${item}-${index}`}>{item}</li>
            ))}
          </ul>
        </Card>
      </div>
    </section>
  );
}
