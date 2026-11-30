import { NextRequest, NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

/** True for loopback, private, link-local, CGNAT, multicast and other non-public ranges. */
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // multicast + reserved
    );
  }
  const lower = ip.toLowerCase();
  // IPv4-mapped IPv6 (::ffff:a.b.c.d)
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  return (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") || // unique local
    lower.startsWith("fe8") ||
    lower.startsWith("fe9") ||
    lower.startsWith("fea") ||
    lower.startsWith("feb") || // link-local
    lower.startsWith("ff") // multicast
  );
}

/** Validates protocol and that the host resolves only to public addresses. */
async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ProxyError("Only http/https URLs are supported", 400);
  }
  if (url.username || url.password) {
    throw new ProxyError("Credentials in URL are not allowed", 400);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => {
        throw new ProxyError("Could not resolve host", 400);
      });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new ProxyError("Host is not allowed", 403);
  }
}

class ProxyError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("url");
  if (!raw) {
    return new NextResponse("Missing url parameter", { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return new NextResponse("Invalid URL", { status: 400 });
  }

  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response | null = null;

    // Follow redirects manually so every hop is re-validated.
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublicUrl(target);
      response = await fetch(target, {
        redirect: "manual",
        signal,
        cache: "no-store",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; TournamentSummaryBot/1.0)" },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) break;
        target = new URL(location, target);
        response = null;
        continue;
      }
      break;
    }

    if (!response) {
      return new NextResponse("Too many redirects", { status: 502 });
    }
    if (!response.ok) {
      return new NextResponse("Upstream error", { status: 502 });
    }

    const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    // Only real raster/vector images; SVG is excluded because it can carry script.
    if (!contentType.startsWith("image/") || contentType === "image/svg+xml") {
      return new NextResponse("Upstream resource is not an image", { status: 415 });
    }

    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_BYTES) {
      return new NextResponse("Image too large", { status: 413 });
    }

    // Stream with a hard cap in case content-length is missing or wrong.
    const reader = response.body?.getReader();
    if (!reader) return new NextResponse("Empty upstream body", { status: 502 });
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return new NextResponse("Image too large", { status: 413 });
      }
      chunks.push(value);
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(total),
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (err) {
    if (err instanceof ProxyError) {
      return new NextResponse(err.message, { status: err.status });
    }
    return new NextResponse("Failed to fetch upstream image", { status: 502 });
  }
}
