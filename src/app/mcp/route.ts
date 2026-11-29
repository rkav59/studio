import { handleMcp } from "@/lib/mcp/protocol";
import { mcpAccess } from "@/lib/mcp/access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const POST = (request: Request) => handleMcp(request, mcpAccess);
export const GET = POST;
export const OPTIONS = POST;
export const DELETE = POST;
