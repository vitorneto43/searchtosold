import { currentUser } from "@/lib/session";
import { toPublic, touchUser } from "@/lib/users";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (user) await touchUser(user);
  return Response.json({ user: user ? await toPublic(user) : null });
}
