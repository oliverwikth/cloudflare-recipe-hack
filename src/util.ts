export class HttpError extends Error {
  status: number;
  details: Record<string, unknown>;

  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

export function normalizeRecipeUrl(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new HttpError(400, "URL required");
  }

  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new HttpError(400, "Invalid URL");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new HttpError(400, "Only http and https URLs allowed");
  }

  if (isBlockedHost(parsed.hostname)) {
    throw new HttpError(400, "Local and private hosts are blocked");
  }

  parsed.hash = "";
  return parsed.toString();
}

export function websiteFromUrl(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

export function clampText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength)}\n\n[TRUNCATED]`;
}

export function decodeBase64(value: string): Uint8Array {
  const clean = value.includes(",") ? value.split(",").pop() ?? "" : value;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function parseMinutes(...values: string[]): number | null {
  let total = 0;
  for (const value of values) {
    total += parseDuration(value) ?? 0;
  }
  return total > 0 ? total : null;
}

export function parseDuration(value: string): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;

  const iso = text.match(/^p(?:t)?(?:(\d+)h)?(?:(\d+)m)?$/i);
  if (iso) {
    return Number(iso[1] ?? 0) * 60 + Number(iso[2] ?? 0);
  }

  let minutes = 0;
  const hours = text.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hr|hour|hours|tim|timmar)/);
  const mins = text.match(/(\d+)\s*(?:m|min|minute|minutes|minuter)/);
  if (hours) minutes += Math.round(Number(hours[1].replace(",", ".")) * 60);
  if (mins) minutes += Number(mins[1]);
  if (!hours && !mins) {
    const plain = text.match(/^(\d+)$/);
    if (plain) minutes = Number(plain[1]);
  }
  return minutes > 0 ? minutes : null;
}

export function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "::1" || host === "0:0:0:0:0:0:0:1" || host === "0.0.0.0") return true;

  const parts = host.split(".").map(Number);
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    if (a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  return false;
}
