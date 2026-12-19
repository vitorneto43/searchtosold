import { currentUser } from "@/lib/session";
import { toPublic } from "@/lib/users";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  return Response.json({ user: user ? await toPublic(user) : null });
}
