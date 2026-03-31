export const APP_NAME = "AI Discovery Readiness Audit";

export const HERO_HEADLINE =
  "Understand your SEO + AIO presence: how discoverable, citable, and answer-ready your brand looks across search + AI answers.";

export const HERO_SUPPORT =
  "Paste a URL, product copy, audience notes, competitor notes, or rough launch context. The app audits SEO/AIO visibility, answer presence, and citation readiness, then shows what to fix first.";

export const INPUT_LABEL = "Paste what you have";

export const INPUT_HELPER =
  "You can paste a URL, product copy, offer notes, audience notes, competitor notes, messaging, or rough launch context.";

export const SAMPLE_INPUT = `NimbusFlow.io helps small agencies keep projects from slipping when updates get lost across email and Slack.
Compare us with Asana and tell us what to fix first for SEO + AI answer visibility and citation readiness.`;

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
