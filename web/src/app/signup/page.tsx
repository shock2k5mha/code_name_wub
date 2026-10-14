/**
 * Create an account, then sign in with the same session cookie.
 */

import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";

export default function SignupPage() {
  return (
    <div className="mx-auto max-w-md">
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Account</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
        Create an account
      </h1>
      <p className="mt-3 text-sm text-zinc-400">
        Use an email and a password of at least 8 characters.
      </p>
      <AuthForm mode="signup" />
      <p className="mt-6 text-sm text-zinc-400">
        Already have an account?{" "}
        <Link href="/login" className="text-amber-200 hover:text-white">
          Sign in
        </Link>
      </p>
    </div>
  );
}
