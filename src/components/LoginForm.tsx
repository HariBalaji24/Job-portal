"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="mt-6">
      <label>
        Password
        <input name="password" type="password" required autoComplete="current-password" className="field" />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-bad">
          {error}
        </p>
      )}
      <button disabled={pending} className="btn btn-main mt-4 w-full">
        Sign in
      </button>
    </form>
  );
}
