/**
 * Header account slot. Reads the session cookie, so the header wraps this
 * in Suspense and the rest of the page can still render.
 */

import Link from "next/link";
import { logout } from "@/lib/auth-actions";
import { getCurrentUser } from "@/lib/current-user";

export async function AccountMenu() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <Link href="/login" className="text-sm text-amber-200 hover:text-white">
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <Link href="/account" className="text-sm text-zinc-300 hover:text-white">
        {user.name}
      </Link>
      <form action={logout}>
        <button type="submit" className="text-sm text-zinc-400 hover:text-white">
          Sign out
        </button>
      </form>
    </div>
  );
}
