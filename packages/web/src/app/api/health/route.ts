import { health } from "@/server/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = await health();
  return Response.json(state, { status: state.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
