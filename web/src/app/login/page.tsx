/**
 * Sign in. The session cookie is written by the login server action.
 */

import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Account</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Sign in</h1>
      <p className="mt-3 text-sm text-zinc-400">
        Your decks will be saved to this account.
      </p>
      <AuthForm mode="login" next={next} />
      <p className="mt-6 text-sm text-zinc-400">
        No account yet?{" "}
        <Link href="/signup" className="text-amber-200 hover:text-white">
          Create one
        </Link>
      </p>
    </div>
  );
}
