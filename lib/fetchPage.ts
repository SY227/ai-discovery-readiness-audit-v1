import * as cheerio from "cheerio";

export type PageRole = "primary" | "supplemental" | "competitor";

export interface PageDigest {
  url: string;
  role: PageRole;
  title: string;
  metaDescription: string;
  textSnippet: string;
}

export interface FetchContextResult {
  detectedUrls: string[];
  competitorUrls: string[];
  pages: PageDigest[];
  fetchErrors: string[];
}

const URL_REGEX = /(https?:\/\/[^\s<>"]+)/gi;
const COMPETITOR_HINT_REGEX = /(competitor|alternative|vs\.?|compare|better than)/i;

const PRIORITY_PATH_HINTS = [
  "features",
  "pricing",
  "solutions",
  "about",
  "product",
  "platform",
  "case",
  "customers",
  "use-case",
  "why",
];

function cleanUrl(raw: string): string {
  return raw.replace(/[),.;!?]+$/, "");
}

export function extractUrls(input: string): string[] {
  const matches = input.match(URL_REGEX) ?? [];
  const urls = matches
    .map(cleanUrl)
    .filter((value, index, array) => array.indexOf(value) === index);

  return urls.filter((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  });
}

export function extractCompetitorUrls(input: string, urls: string[]): string[] {
  const lines = input
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const competitors = new Set<string>();

  for (const line of lines) {
    if (!COMPETITOR_HINT_REGEX.test(line)) continue;
    const lineUrls = line.match(URL_REGEX) ?? [];
    lineUrls.map(cleanUrl).forEach((url) => {
      if (urls.includes(url)) competitors.add(url);
    });
  }

  return [...competitors];
}

async function fetchHtml(url: string, timeoutMs = 12000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; AIDiscoveryAuditBot/1.0; +https://vercel.com)",
      },
      redirect: "follow",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    return html.slice(0, 600_000);
  } finally {
    clearTimeout(timer);
  }
}

function toSnippet(value: string, maxLength = 3600): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function isUsefulSameDomainLink(base: URL, href: string): string | null {
  try {
    const resolved = new URL(href, base);
    if (resolved.hostname !== base.hostname) return null;
    if (!["http:", "https:"].includes(resolved.protocol)) return null;
    const path = resolved.pathname.toLowerCase();
    if (path === "/" || path.length < 2) return null;

    const looksUseful = PRIORITY_PATH_HINTS.some((hint) => path.includes(hint));
    if (!looksUseful) return null;

    resolved.hash = "";
    return resolved.toString();
  } catch {
    return null;
  }
}

function parsePage(url: string, role: PageRole, html: string): {
  digest: PageDigest;
  sameDomainCandidates: string[];
} {
  const $ = cheerio.load(html);

  $("script, style, noscript, svg, iframe, form").remove();

  const title = toSnippet($("title").first().text(), 180) || "Untitled page";
  const metaDescription =
    toSnippet($("meta[name='description']").attr("content") ?? "", 260) ||
    "No meta description found.";

  const bodyText = toSnippet($("body").text(), 4200);

  const base = new URL(url);
  const candidateSet = new Set<string>();

  $("a[href]").each((_, element) => {
    const href = $(element).attr("href");
    if (!href) return;
    const resolved = isUsefulSameDomainLink(base, href);
    if (resolved) candidateSet.add(resolved);
  });

  return {
    digest: {
      url,
      role,
      title,
      metaDescription,
      textSnippet: bodyText || "Unable to extract meaningful body text.",
    },
    sameDomainCandidates: [...candidateSet],
  };
}

async function fetchSinglePage(url: string, role: PageRole): Promise<{
  digest: PageDigest;
  sameDomainCandidates: string[];
}> {
  const html = await fetchHtml(url);
  return parsePage(url, role, html);
}

export async function gatherInputContext(input: string): Promise<FetchContextResult> {
  const detectedUrls = extractUrls(input);
  const competitorUrls = extractCompetitorUrls(input, detectedUrls);
  const primaryUrls = detectedUrls.filter((url) => !competitorUrls.includes(url));

  const pages: PageDigest[] = [];
  const fetchErrors: string[] = [];

  const fetched = new Set<string>();

  for (const url of primaryUrls.slice(0, 3)) {
    try {
      const result = await fetchSinglePage(url, "primary");
      pages.push(result.digest);
      fetched.add(url);

      if (pages.filter((page) => page.role === "supplemental").length < 2) {
        for (const candidate of result.sameDomainCandidates) {
          if (fetched.has(candidate)) continue;
          if (pages.filter((page) => page.role === "supplemental").length >= 2) {
            break;
          }

          try {
            const supplemental = await fetchSinglePage(candidate, "supplemental");
            pages.push(supplemental.digest);
            fetched.add(candidate);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            fetchErrors.push(`Supplemental fetch failed for ${candidate}: ${message}`);
          }
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fetchErrors.push(`Primary fetch failed for ${url}: ${message}`);
    }
  }

  for (const competitorUrl of competitorUrls.slice(0, 2)) {
    if (fetched.has(competitorUrl)) continue;

    try {
      const competitorPage = await fetchSinglePage(competitorUrl, "competitor");
      pages.push(competitorPage.digest);
      fetched.add(competitorUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fetchErrors.push(`Competitor fetch failed for ${competitorUrl}: ${message}`);
    }
  }

  return {
    detectedUrls,
    competitorUrls,
    pages,
    fetchErrors,
  };
}
