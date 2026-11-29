import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  return NextResponse.json({ configured: true, provider: "External assistant", mode: "mcp", connectionPath: "/settings/ai-connections" }, { headers: { "Cache-Control": "no-store" } });
}