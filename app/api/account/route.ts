import { getChatGPTUser } from "../../chatgpt-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ user: null }, { status: 401 });
  return Response.json({
    user: {
      displayName: user.displayName,
      email: user.email,
    },
  });
}
