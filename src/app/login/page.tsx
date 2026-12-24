import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function Login() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="title">CareerRadar</h1>
      <p className="mt-2 text-mute">This is a private app. Enter the password to open it.</p>
      <LoginForm />
    </main>
  );
}
