# AI Discovery Readiness Audit

A premium, low-friction web app for running a first-pass discovery readiness audit across modern search + AI answer workflows.

Paste what you have (URL, product copy, notes, competitor context, launch messaging), then run an operator-focused audit that highlights:

- how discoverable the brand/product is likely to be
- visibility and citation gaps
- competitor visibility read
- what pages/content to create or improve
- what to prioritize first

---

## Stack

- **Next.js** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **Gemini API** (`@google/genai`) on server routes only
- **Zod** for structured output validation
- **Cheerio** for URL page text extraction

---

## Environment Variables

Create a `.env.local` file from `.env.example`:

```bash
cp .env.example .env.local
```

Required:

- `GEMINI_API_KEY` — Gemini API key used server-side

Optional:

- `GEMINI_MODEL` — override default model (`gemini-2.5-flash`)

---

## Local Setup

```bash
cd /Users/sy1127/Desktop/ai-discovery-readiness-audit-v1
npm install
npm run dev
```

Open: `http://localhost:3000`

---

## Local Quality Commands

```bash
npm run lint
npm run build
```

---

## Deploy to Vercel

1. Push this folder to a Git repo.
2. Import the repo into Vercel.
3. Set environment variables in Vercel project settings:
   - `GEMINI_API_KEY`
   - optional `GEMINI_MODEL`
4. Deploy.

The app is Vercel-friendly and keeps Gemini usage server-side (no API key exposure on client).

---

## How the workflow works

When the user clicks **Run audit**:

1. **Reading inputs**
   - Parse freeform text context.
2. **Pulling search and answer signals**
   - Detect URLs.
   - Fetch public pages.
   - Optionally fetch up to 2 useful same-domain pages.
3. **Comparing competitor visibility**
   - Detect competitor URL hints and notes.
4. **Identifying gaps**
   - Send normalized context to Gemini with strict JSON output instructions.
5. **Prioritizing next actions**
   - Validate output against a strong Zod schema.
6. **Packaging the audit**
   - Return structured results to clean UI cards and utility actions.

Gemini reliability behavior:

- retries up to **3 total attempts**
- short backoff between retries
- server-side logging for failures
- graceful user-facing error after final failure

---

## Sample input (quick, realistic)

```text
NimbusFlow.io

Team workflow software for 10-50 person agencies.
Main pain: projects slip because updates live in email and Slack.
Audience: operations leads and account managers.
Competitor note: Asana feels too broad for us.
Please audit discoverability + citation readiness and tell us what to fix first.
```

---

## Main files

- `app/page.tsx` — one-page premium UI, input, workflow timeline, utilities, output rendering
- `app/api/generate/route.ts` — orchestration pipeline and response shaping
- `lib/fetchPage.ts` — URL detection + page fetching + same-domain supplemental page extraction
- `lib/model.ts` — Gemini prompt orchestration, retry logic, JSON parsing
- `lib/schema.ts` — Zod schema validation for strict audit structure
- `lib/constants.ts` — labels, workflow stage definitions, sample input
- `components/` — input panel, workflow timeline, and output cards
