import { WORKFLOW_STAGES, type WorkflowStageId } from "@/lib/constants";

export interface TimelineStage {
  id: WorkflowStageId;
  status: "pending" | "active" | "completed" | "error";
  detail?: string;
}

interface WorkflowTimelineProps {
  stages: TimelineStage[];
  isRunning: boolean;
}

function statusStyles(status: TimelineStage["status"]) {
  if (status === "completed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (status === "active") {
    return "border-amber-300 bg-amber-50 text-amber-700";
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

export function WorkflowTimeline({ stages, isRunning }: WorkflowTimelineProps) {
  return (
    <section className="rounded-3xl border border-amber-200/70 bg-white/90 p-6 shadow-[0_14px_36px_rgba(193,115,22,0.08)] sm:p-8">
      <div className="mb-5 flex items-center justify-between">
        <h3 className="text-lg font-semibold tracking-tight text-zinc-900">Agentic run workflow</h3>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            isRunning ? "bg-amber-100 text-amber-800" : "bg-zinc-100 text-zinc-600"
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
                  <p className="text-sm font-semibold">{stage.label}</p>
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
