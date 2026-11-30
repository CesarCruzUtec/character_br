import { NextRequest, NextResponse } from "next/server";
import { RosterSchema } from "@/lib/types";

const PASTEBIN_ID = /^[a-zA-Z0-9]{1,32}$/;

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id")?.trim();

  if (!id) {
    return NextResponse.json(
      { error: "Missing Pastebin ID parameter" },
      { status: 400 }
    );
  }

  // Reject (rather than silently rewrite) anything that isn't a plain Pastebin ID
  if (!PASTEBIN_ID.test(id)) {
    return NextResponse.json(
      { error: "Invalid Pastebin ID — use only the letters and numbers after pastebin.com/" },
      { status: 400 }
    );
  }

  try {
    const response = await fetch(`https://pastebin.com/raw/${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Failed to fetch from Pastebin: ${response.status}` },
        { status: 502 }
      );
    }

    const text = await response.text();

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json(
        { error: "Pastebin content is not valid JSON" },
        { status: 422 }
      );
    }

    const result = RosterSchema.safeParse(data);

    if (!result.success) {
      return NextResponse.json(
        {
          error: "JSON validation failed",
          details: result.error.issues.map(
            (i) => `${i.path.join(".")}: ${i.message}`
          ),
        },
        { status: 422 }
      );
    }

    return NextResponse.json(result.data);
  } catch (error) {
    // Log details server-side; don't leak internal errors to the client
    console.error("fetch-roster failed:", error);
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      { error: timedOut ? "Pastebin took too long to respond" : "Failed to fetch roster" },
      { status: timedOut ? 504 : 500 }
    );
  }
}
