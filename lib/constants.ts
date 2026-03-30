export const APP_NAME = "AI Discovery Readiness Audit";

export const HERO_HEADLINE =
  "Help brands understand whether they are discoverable, citable, and ready for modern search + AI answers.";

export const HERO_SUPPORT =
  "Paste a URL, product copy, audience notes, competitor notes, or rough launch context. The app will audit visibility, surface gaps, and suggest what to fix first.";

export const INPUT_LABEL = "Paste what you have";

export const INPUT_HELPER =
  "You can paste a URL, product copy, offer notes, audience notes, competitor notes, messaging, or rough launch context.";

export const SAMPLE_INPUT = `NimbusFlow.io\n
Team workflow software for 10-50 person agencies.\nMain pain: projects slip because updates live in email and Slack.\nAudience: operations leads and account managers.\nCompetitor note: Asana feels too broad for us.\nPlease audit discoverability + citation readiness and tell us what to fix first.`;

export const WORKFLOW_STAGES = [
  {
    id: "reading_inputs",
    label: "Reading inputs",
    description: "Parsing your context and detecting URLs or competitor clues.",
  },
  {
    id: "pulling_signals",
    label: "Pulling search and answer signals",
    description: "Fetching public page signals and extracting discovery context.",
  },
  {
    id: "comparing_competitors",
    label: "Comparing competitor visibility",
    description: "Reviewing competitor hints in your input and fetched pages.",
  },
  {
    id: "identifying_gaps",
    label: "Identifying gaps",
    description: "Finding likely visibility and citation weaknesses.",
  },
  {
    id: "prioritizing_actions",
    label: "Prioritizing next actions",
    description: "Ranking what to improve first for practical impact.",
  },
  {
    id: "packaging_audit",
    label: "Packaging the audit",
    description: "Structuring the final operator-ready audit output.",
  },
] as const;

export type WorkflowStageId = (typeof WORKFLOW_STAGES)[number]["id"];

export const EMPTY_STATE_COPY =
  "Drop in a homepage URL and a few lines about your audience, and get a focused first-pass audit of where discovery is weak and what to fix first.";
