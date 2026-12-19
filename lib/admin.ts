import { currentUser } from "./session";
import { isAdminEmail } from "./users";

export { isAdminEmail };

export async function requireAdmin() {
  const user = await currentUser();
  return user && isAdminEmail(user.email) ? user : null;
}
