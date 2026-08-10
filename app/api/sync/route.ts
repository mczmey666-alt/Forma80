import { eq, sql } from "drizzle-orm";
import { getDb } from "../../../db";
import { userStates } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

export const dynamic = "force-dynamic";

const MAX_STATE_BYTES = 512 * 1024;

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "authentication required" }, { status: 401 });

  const [row] = await getDb()
    .select({ stateJson: userStates.stateJson, revision: userStates.revision, updatedAt: userStates.updatedAt })
    .from(userStates)
    .where(eq(userStates.userId, user.userId))
    .limit(1);

  if (!row) return Response.json({ state: null, revision: 0, updatedAt: null });

  try {
    return Response.json({ state: JSON.parse(row.stateJson), revision: row.revision, updatedAt: row.updatedAt });
  } catch {
    return Response.json({ error: "saved state is invalid" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "authentication required" }, { status: 401 });

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > MAX_STATE_BYTES) {
    return Response.json({ error: "state is too large" }, { status: 413 });
  }

  let payload: { state?: unknown };
  try {
    payload = JSON.parse(rawBody) as { state?: unknown };
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!payload.state || typeof payload.state !== "object" || Array.isArray(payload.state)) {
    return Response.json({ error: "state is required" }, { status: 400 });
  }

  const stateJson = JSON.stringify(payload.state);
  const db = getDb();
  await db
    .insert(userStates)
    .values({ userId: user.userId, email: user.email, stateJson })
    .onConflictDoUpdate({
      target: userStates.userId,
      set: {
        email: user.email,
        stateJson,
        revision: sql`${userStates.revision} + 1`,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      },
    });

  const [saved] = await db
    .select({ revision: userStates.revision, updatedAt: userStates.updatedAt })
    .from(userStates)
    .where(eq(userStates.userId, user.userId))
    .limit(1);

  return Response.json({ saved: true, revision: saved?.revision ?? 1, updatedAt: saved?.updatedAt ?? null });
}

export async function DELETE() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "authentication required" }, { status: 401 });
  await getDb().delete(userStates).where(eq(userStates.userId, user.userId));
  return Response.json({ deleted: true });
}
