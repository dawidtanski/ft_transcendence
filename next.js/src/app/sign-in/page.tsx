import PasswordLoginForm from "@/components/auth/PasswordLoginForm";
import RegisterForm from "@/components/auth/RegisterForm";
import { getCurrentUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const errors: Record<string, string> = {
  expired: "Your sign-in attempt expired. Please try again.",
  identity: "Could not verify your Google account.",
  email_in_use: "This email is already in use. Use your existing sign-in method.",
  oauth: "Google sign-in failed or was canceled. Please try again.",
};
export default async function SignInPage({ searchParams }: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (await getCurrentUser()) redirect("/account");
  const { error } = await searchParams;
  return <section className="mx-auto max-w-lg space-y-6 p-6">
    <h1>Sign in</h1>
    {typeof error === "string" && <p role="alert">{errors[error] ?? errors.oauth}</p>}
    <PasswordLoginForm />
    <a href="/api/auth/google">Continue with Google</a>
    <RegisterForm />
  </section>;
}
