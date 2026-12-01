import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  return NextResponse.json({ configured: Boolean(process.env.OPENAI_API_KEY?.trim()) && process.env.OPENAI_API_ENABLED === "true", provider: "OpenAI", mode: "api", connectionPath: "/settings/ai-connections" }, { headers: { "Cache-Control": "no-store" } });
}
