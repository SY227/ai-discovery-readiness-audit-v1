import { NextResponse } from "next/server";
import { GenerateRequestSchema } from "@/lib/schema";
import { gatherInputContext } from "@/lib/fetchPage";
import { generateAudit } from "@/lib/model";
import { WORKFLOW_STAGES, type WorkflowStageId } from "@/lib/constants";

export const runtime = "nodejs";

interface WorkflowItem {
  id: WorkflowStageId;
  label: string;
  status: "pending" | "active" | "completed" | "error";
  detail?: string;
  startedAt?: string;
  completedAt?: string;
}

function initializeWorkflow(): WorkflowItem[] {
  return WORKFLOW_STAGES.map((stage) => ({
    id: stage.id,
    label: stage.label,
    status: "pending",
  }));
}

function markStage(
  workflow: WorkflowItem[],
  stageId: WorkflowStageId,
  status: WorkflowItem["status"],
  detail?: string,
): void {
  const target = workflow.find((item) => item.id === stageId);
  if (!target) return;

  target.status = status;
  if (detail) target.detail = detail;

  const now = new Date().toISOString();

  if (status === "active") {
    target.startedAt = now;
  }

  if (status === "completed" || status === "error") {
    target.completedAt = now;
    if (!target.startedAt) target.startedAt = now;
  }
}

export async function POST(request: Request) {
  const workflow = initializeWorkflow();

  try {
    const body = await request.json();
    const parsed = GenerateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Please paste a bit more context so the audit has enough signal to work from.",
          workflow,
        },
        { status: 400 },
      );
    }

    markStage(workflow, "reading_inputs", "active");
    const input = parsed.data.input.trim();
    markStage(
      workflow,
      "reading_inputs",
      "completed",
      `Input received (${input.length} characters).`,
    );

    markStage(workflow, "pulling_signals", "active");
    const context = await gatherInputContext(input);

    const fetchDetail =
      context.detectedUrls.length > 0
        ? `Detected ${context.detectedUrls.length} URL(s), fetched ${context.pages.length} page(s).`
        : "No URLs found; proceeding with text-only context.";

    markStage(workflow, "pulling_signals", "completed", fetchDetail);

    markStage(workflow, "comparing_competitors", "active");
    markStage(
      workflow,
      "comparing_competitors",
      "completed",
      context.competitorUrls.length > 0
        ? `Found ${context.competitorUrls.length} competitor URL hint(s).`
        : "No explicit competitor URL detected; using competitor notes from text if present.",
    );

    markStage(workflow, "identifying_gaps", "active");

    const generation = await generateAudit({
      rawInput: input,
      pages: context.pages,
      detectedUrls: context.detectedUrls,
      competitorUrls: context.competitorUrls,
      fetchErrors: context.fetchErrors,
    });

    markStage(workflow, "identifying_gaps", "completed", "Gap analysis complete.");

    markStage(workflow, "prioritizing_actions", "active");
    markStage(
      workflow,
      "prioritizing_actions",
      "completed",
      `${generation.audit.priority_actions.length} prioritized actions produced.`,
    );

    markStage(workflow, "packaging_audit", "active");
    markStage(workflow, "packaging_audit", "completed", "Audit packaged for operator use.");

    return NextResponse.json({
      audit: generation.audit,
      workflow,
      meta: {
        model: generation.model,
        attemptsUsed: generation.attemptsUsed,
        repaired: generation.repaired,
        repairNotes: generation.repairNotes,
        detectedUrls: context.detectedUrls,
        pagesFetched: context.pages.length,
        fetchErrors: context.fetchErrors,
      },
    });
  } catch (error) {
    console.error("[api/generate] failed", error);

    const message = error instanceof Error ? error.message : "Unexpected failure";
    const isKeyIssue =
      message.includes("GEMINI_API_KEY_MISSING") ||
      message.includes("GEMINI_API_KEY_INVALID") ||
      message.toLowerCase().includes("api key not valid");

    const activeStage = workflow.find((stage) => stage.status === "active");
    if (activeStage) {
      markStage(
        workflow,
        activeStage.id,
        "error",
        isKeyIssue
          ? "Gemini API key is missing or invalid in local environment."
          : message,
      );
    }

    return NextResponse.json(
      {
        error: isKeyIssue
          ? "Gemini API key is missing or invalid. Add a valid GEMINI_API_KEY to .env.local and restart the dev server."
          : "The audit engine hit a problem this run. Please try again in a few seconds.",
        workflow,
      },
      { status: isKeyIssue ? 400 : 500 },
    );
  }
}
