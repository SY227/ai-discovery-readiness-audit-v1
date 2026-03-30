"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { InputPanel } from "@/components/InputPanel";
import {
  WorkflowTimeline,
  type TimelineStage,
} from "@/components/WorkflowTimeline";
import { OutputCards } from "@/components/OutputCards";
import {
  APP_NAME,
  EMPTY_STATE_COPY,
  HERO_HEADLINE,
  HERO_SUPPORT,
  SAMPLE_INPUT,
  WORKFLOW_STAGES,
} from "@/lib/constants";
import type { AuditResult } from "@/lib/schema";

interface GenerateMeta {
  model: string;
  attemptsUsed: number;
  repaired?: boolean;
  repairNotes?: string[];
  detectedUrls: string[];
  pagesFetched: number;
  fetchErrors: string[];
}

interface GenerateResponse {
  audit?: AuditResult;
  workflow?: TimelineStage[];
  meta?: GenerateMeta;
  error?: string;
}

const INITIAL_TIMELINE: TimelineStage[] = WORKFLOW_STAGES.map((stage) => ({
  id: stage.id,
  status: "pending",
}));

function createMarkdown(audit: AuditResult, meta?: GenerateMeta): string {
  const lines: string[] = [
    `# ${APP_NAME}`,
    "",
    "## What this brand/product appears to be about",
    audit.brand_summary,
    "",
    "## Discovery readiness summary",
    audit.discovery_readiness_summary,
    "",
    `**Audience inference:** ${audit.audience_inference}`,
    "",
    "## Where visibility is likely weak",
    ...audit.visibility_gaps.flatMap((item, index) => [
      `${index + 1}. **${item.gap}**`,
      `   - Why it matters: ${item.why_it_matters}`,
      `   - Confidence: ${item.confidence}`,
      `   - Evidence: ${item.evidence}`,
    ]),
    "",
    "## Competitor visibility read",
    ...audit.competitor_visibility_read.flatMap((item, index) => [
      `${index + 1}. **${item.competitor}**`,
      `   - Likely edge: ${item.likely_edge}`,
      `   - Implication: ${item.implication}`,
      `   - Confidence: ${item.confidence}`,
    ]),
    "",
    "## Answer/citation gap signals",
    ...audit.citation_gap_signals.flatMap((item, index) => [
      `${index + 1}. **${item.signal}**`,
      `   - Impact: ${item.impact}`,
      `   - Action: ${item.action}`,
    ]),
    "",
    "## Priority actions to take first",
    ...audit.priority_actions.flatMap((item, index) => [
      `${index + 1}. **${item.priority}**`,
      `   - Action: ${item.action}`,
      `   - Expected outcome: ${item.expected_outcome}`,
      `   - Effort: ${item.effort}`,
    ]),
    "",
    "## Pages/content to create or improve",
    ...audit.pages_to_create_or_improve.flatMap((item, index) => [
      `${index + 1}. **${item.page}**`,
      `   - Reason: ${item.reason}`,
      `   - Must include: ${item.must_include.join(", ")}`,
    ]),
    "",
    "## Suggested prompt/query areas to monitor next",
    ...audit.monitoring_prompt_areas.map((item, index) => `${index + 1}. ${item}`),
    "",
    "## Notes and assumptions",
    ...audit.notes_and_assumptions.map((item, index) => `${index + 1}. ${item}`),
  ];

  if (meta) {
    lines.push(
      "",
      "---",
      `Model: ${meta.model}`,
      `Attempts used: ${meta.attemptsUsed}`,
      `Detected URLs: ${meta.detectedUrls.length ? meta.detectedUrls.join(", ") : "none"}`,
      `Pages fetched: ${meta.pagesFetched}`,
    );
  }

  return lines.join("\n");
}

function createText(audit: AuditResult, meta?: GenerateMeta): string {
  return createMarkdown(audit, meta)
    .replaceAll("# ", "")
    .replaceAll("## ", "")
    .replaceAll("**", "");
}

function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [input, setInput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [timeline, setTimeline] = useState<TimelineStage[]>(INITIAL_TIMELINE);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [meta, setMeta] = useState<GenerateMeta | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const intervalRef = useRef<number | null>(null);

  const clearTimelineAnimation = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startTimelineAnimation = useCallback(() => {
    setTimeline(INITIAL_TIMELINE);
    let currentIndex = 0;

    setTimeline((prev) =>
      prev.map((item, index) => {
        if (index === 0) return { ...item, status: "active" };
        return { ...item, status: "pending" };
      }),
    );

    intervalRef.current = window.setInterval(() => {
      currentIndex += 1;
      setTimeline((prev) =>
        prev.map((item, index) => {
          if (index < currentIndex) return { ...item, status: "completed" };
          if (index === currentIndex) return { ...item, status: "active" };
          return { ...item, status: "pending" };
        }),
      );

      if (currentIndex >= WORKFLOW_STAGES.length - 1) {
        clearTimelineAnimation();
      }
    }, 1100);
  }, [clearTimelineAnimation]);

  const runAudit = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    setIsRunning(true);
    startTimelineAnimation();

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input }),
      });

      const payload = (await response.json()) as GenerateResponse;

      if (!response.ok || !payload.audit) {
        throw new Error(payload.error || "Unable to generate audit.");
      }

      setAudit(payload.audit);
      setMeta(payload.meta);

      if (payload.workflow) {
        setTimeline(
          WORKFLOW_STAGES.map((stage) => {
            const apiStage = payload.workflow?.find((item) => item.id === stage.id);
            return {
              id: stage.id,
              status: apiStage?.status || "completed",
              detail: apiStage?.detail,
            } as TimelineStage;
          }),
        );
      }

      setStatusMessage("Audit ready. Copy sections or download to share.");
    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "Unknown error";
      setError(message);
      setStatusMessage(null);

      setTimeline((prev) => {
        const firstActiveIndex = prev.findIndex((item) => item.status === "active");
        if (firstActiveIndex === -1) return prev;
        return prev.map((item, index) => {
          if (index === firstActiveIndex) return { ...item, status: "error", detail: message };
          return item;
        });
      });
    } finally {
      clearTimelineAnimation();
      setIsRunning(false);
    }
  }, [clearTimelineAnimation, input, startTimelineAnimation]);

  const copySection = useCallback(async (title: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setStatusMessage(`${title} copied.`);
  }, []);

  const fullMarkdown = useMemo(() => {
    if (!audit) return "";
    return createMarkdown(audit, meta);
  }, [audit, meta]);

  const fullText = useMemo(() => {
    if (!audit) return "";
    return createText(audit, meta);
  }, [audit, meta]);

  return (
    <div className="min-h-screen bg-[linear-gradient(160deg,#FFF9EF_0%,#FFFDF8_42%,#FFFAF1_100%)] text-zinc-900">
      <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-10">
        <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)] xl:gap-8">
          <aside className="space-y-6 lg:sticky lg:top-7 lg:self-start">
            <section className="rounded-3xl border border-amber-200/70 bg-white/88 p-7 shadow-[0_18px_38px_rgba(193,115,22,0.1)] backdrop-blur">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-700">
                {APP_NAME}
              </p>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-[2rem] sm:leading-[1.2]">
                {HERO_HEADLINE}
              </h1>
              <p className="mt-4 text-sm leading-7 text-zinc-600">{HERO_SUPPORT}</p>
              <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-xs leading-6 text-amber-900">
                A focused AIO + SEO visibility audit for modern discovery workflows — not a giant SEO suite.
              </div>
            </section>

            <WorkflowTimeline
              stages={timeline}
              isRunning={isRunning}
              compactWhenComplete={!isRunning && Boolean(audit)}
            />
          </aside>

          <section className="space-y-6">
            <section className="rounded-3xl border border-amber-200/70 bg-white/92 p-3 shadow-[0_14px_34px_rgba(193,115,22,0.08)] sm:p-4">
              <InputPanel
                value={input}
                isRunning={isRunning}
                onChange={setInput}
                onUseSample={() => setInput(SAMPLE_INPUT)}
                onRun={runAudit}
              />
            </section>

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {error}
              </div>
            )}

            {statusMessage && (
              <div className="rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3 text-sm text-amber-900">
                {statusMessage}
              </div>
            )}

            {!audit ? (
              <section className="rounded-3xl border border-amber-200/70 bg-white/92 p-8 shadow-[0_14px_34px_rgba(193,115,22,0.08)] sm:p-10">
                <div className="grid gap-6 md:grid-cols-[1.2fr_0.8fr] md:items-start">
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight text-zinc-900">Ready when you are</h3>
                    <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-600">{EMPTY_STATE_COPY}</p>
                  </div>
                  <p className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 text-sm leading-7 text-amber-900">
                    Example use case: a founder pastes a homepage URL and three bullet points about audience +
                    competitor pressure, then gets an actionable first-pass discovery plan.
                  </p>
                </div>
              </section>
            ) : (
              <>
                <section className="flex flex-wrap gap-3 rounded-3xl border border-amber-200/70 bg-white/92 p-4 shadow-[0_12px_30px_rgba(193,115,22,0.08)]">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(fullMarkdown);
                      setStatusMessage("Full audit copied.");
                    }}
                    className="rounded-full border border-amber-200 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-50"
                  >
                    Copy full audit
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile("ai-discovery-audit.md", fullMarkdown, "text/markdown")}
                    className="rounded-full border border-amber-200 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-50"
                  >
                    Download Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile("ai-discovery-audit.txt", fullText, "text/plain")}
                    className="rounded-full border border-amber-200 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-50"
                  >
                    Download TXT
                  </button>
                  <button
                    type="button"
                    onClick={runAudit}
                    disabled={isRunning}
                    className="rounded-full border border-amber-300 bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Rebuild full audit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInput("");
                      setAudit(null);
                      setMeta(undefined);
                      setError(null);
                      setStatusMessage("Reset complete.");
                      setTimeline(INITIAL_TIMELINE);
                    }}
                    className="rounded-full border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100"
                  >
                    Reset
                  </button>
                </section>

                <OutputCards audit={audit} onCopySection={copySection} />
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
