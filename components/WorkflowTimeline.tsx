"use client";

import { useEffect, useState } from "react";
import { WORKFLOW_STAGES, type WorkflowStageId } from "@/lib/constants";

export interface TimelineStage {
  id: WorkflowStageId;
  status: "pending" | "active" | "completed" | "error";
  detail?: string;
}

interface WorkflowTimelineProps {
  stages: TimelineStage[];
  isRunning: boolean;
  compactWhenComplete?: boolean;
}

function statusStyles(status: TimelineStage["status"]) {
  if (status === "completed") {
    return "border-amber-300 bg-amber-100 text-amber-900";
  }

  if (status === "active") {
    return "border-yellow-300 bg-yellow-50 text-amber-800";
  }

  if (status === "error") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }

  return "border-zinc-200 bg-zinc-50 text-zinc-500";
}

function indicator(status: TimelineStage["status"]) {
  if (status === "completed") return "✓";
  if (status === "active") return "●";
  if (status === "error") return "!";
  return "○";
}

export function WorkflowTimeline({
  stages,
  isRunning,
  compactWhenComplete,
}: WorkflowTimelineProps) {
  const [dotIndex, setDotIndex] = useState(0);
  const completedCount = stages.filter((stage) => stage.status === "completed").length;
  const hasError = stages.some((stage) => stage.status === "error");
  const hasActive = stages.some((stage) => stage.status === "active");
  const hasStarted = stages.some((stage) => stage.status !== "pending");
  const isComplete = hasStarted && !hasActive;
  const loadingDots = [".", "..", "..."][dotIndex];

  useEffect(() => {
    if (!hasActive) return;

    const timer = window.setInterval(() => {
      setDotIndex((current) => (current + 1) % 3);
    }, 420);

    return () => window.clearInterval(timer);
  }, [hasActive]);

  if (compactWhenComplete && isComplete && !isRunning) {
    return (
      <section className="rounded-3xl border border-amber-200/70 bg-white/90 p-5 shadow-[0_10px_24px_rgba(193,115,22,0.07)] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold tracking-tight text-zinc-900">Workflow run summary</h3>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide ${
              hasError ? "bg-rose-100 text-rose-700" : "bg-amber-200 text-amber-900"
            }`}
          >
            {hasError ? "Attention needed" : "Completed"}
          </span>
        </div>

        <p className="mt-2 text-xs text-zinc-600">
          {completedCount}/{WORKFLOW_STAGES.length} stages completed. Stage details remain visible below.
        </p>

        <details
          open
          className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5"
        >
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-zinc-700 marker:text-amber-700">
            Stage details
          </summary>
          <ol className="mt-3 space-y-2.5">
            {WORKFLOW_STAGES.map((stage) => {
              const current = stages.find((item) => item.id === stage.id);
              const status = current?.status ?? "pending";
              return (
                <li
                  key={stage.id}
                  className={`rounded-xl border px-3 py-2 text-xs transition ${statusStyles(status)}`}
                >
                  <div className="flex items-start gap-2">
                    <span className="font-semibold">{indicator(status)}</span>
                    <div>
                      <p className="font-semibold">
                        {stage.label}
                        {status === "active" ? <span className="ml-0.5">{loadingDots}</span> : null}
                      </p>
                      <p className="opacity-85">{current?.detail || stage.description}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </details>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-amber-200/70 bg-white/90 p-6 shadow-[0_14px_36px_rgba(193,115,22,0.08)] sm:p-8">
      <div className="mb-5 flex items-center justify-between">
        <h3 className="text-lg font-semibold tracking-tight text-zinc-900">Agentic run workflow</h3>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            isRunning ? "bg-amber-200 text-amber-900" : "bg-zinc-100 text-zinc-600"
          }`}
        >
          {isRunning ? "Processing" : "Idle"}
        </span>
      </div>

      <ol className="space-y-3">
        {WORKFLOW_STAGES.map((stage) => {
          const current = stages.find((item) => item.id === stage.id);
          const status = current?.status ?? "pending";

          return (
            <li
              key={stage.id}
              className={`rounded-2xl border px-4 py-3 transition ${statusStyles(status)}`}
            >
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold">{indicator(status)}</span>
                <div>
                  <p className="text-sm font-semibold">
                    {stage.label}
                    {status === "active" ? <span className="ml-0.5">{loadingDots}</span> : null}
                  </p>
                  <p className="text-xs opacity-80">{current?.detail || stage.description}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
