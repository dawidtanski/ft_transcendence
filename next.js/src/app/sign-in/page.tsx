import styles from "@/components/auth/auth.module.css";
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
  searchParams: Promise<{ error?: string | string[]; mode?: string | string[] }>;
}) {
  if (await getCurrentUser()) redirect("/account");
  const { error, mode } = await searchParams;
  const registering = mode === "register";
  return <section className={styles.card}>
    <h1>{registering ? "Create an account" : "Sign in"}</h1>
    {typeof error === "string" && <p role="alert">{Object.hasOwn(errors, error) ? errors[error] : errors.oauth}</p>}
    {registering ? <RegisterForm /> : <PasswordLoginForm />}
    <a className={styles.google} href="/api/auth/google">Continue with Google</a>
    <p className={styles.switchMode}>
      {registering ? "Already have an account? " : "New here? "}
      <a href={registering ? "/sign-in" : "/sign-in?mode=register"}>
        {registering ? "Sign in" : "Create an account"}
      </a>
    </p>
  </section>;
}
