"use client";

import { useCallback, useRef, useState } from "react";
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

export default function Home() {
  const [input, setInput] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [timeline, setTimeline] = useState<TimelineStage[]>(INITIAL_TIMELINE);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);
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
    if (input.trim().length < 20) {
      setError("Please paste a URL or a few notes first so the audit has something to work from.");
      return;
    }

    setError(null);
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


    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "Unknown error";
      setError(message);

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

  const copySection = useCallback(async (_title: string, value: string) => {
    await navigator.clipboard.writeText(value);
  }, []);

  return (
    <div className="min-h-screen bg-[linear-gradient(160deg,#FFF9EF_0%,#FFFDF8_42%,#FFFAF1_100%)] text-zinc-900">
      <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-10">
        <section className="grid gap-3 lg:grid-cols-3 xl:gap-4">
          <section className="rounded-3xl border border-amber-200/70 bg-white/88 p-7 shadow-[0_18px_38px_rgba(193,115,22,0.1)] backdrop-blur">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-700">
              {APP_NAME} • SEO + AIO Presence
            </p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-[2rem] sm:leading-[1.2]">
              {HERO_HEADLINE}
            </h1>
            <p className="mt-4 text-sm leading-7 text-zinc-600">{HERO_SUPPORT}</p>
            <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-xs leading-6 text-amber-900">
              A focused AIO + SEO visibility audit for modern discovery workflows — not a giant SEO suite.
            </div>
          </section>

          <InputPanel
            value={input}
            isRunning={isRunning}
            onChange={setInput}
            onUseSample={() => setInput(SAMPLE_INPUT)}
            onRun={runAudit}
          />

          <WorkflowTimeline
            stages={timeline}
            isRunning={isRunning}
            compactWhenComplete={!isRunning && Boolean(audit)}
          />
        </section>

        <section className="mt-3 space-y-3">
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {!audit ? (
            <section className="rounded-3xl border border-amber-200/70 bg-white/92 p-8 shadow-[0_14px_34px_rgba(193,115,22,0.08)] sm:p-10">
              <div className="grid gap-3 md:grid-cols-[1.2fr_0.8fr] md:items-start">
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
              <OutputCards audit={audit} onCopySection={copySection} />
            </>
          )}
        </section>
      </main>
    </div>
  );
}
