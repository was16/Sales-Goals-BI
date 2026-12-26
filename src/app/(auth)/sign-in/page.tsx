import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CenteredCard } from "@/components/centered-card";
import { FormMessage } from "@/components/form";
import { safeNext, withNext } from "@/lib/safe-next";
import { getUser } from "@/server/auth/service";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getUser()) redirect(next);

  return (
    <CenteredCard title="Sign in" description="Welcome back to Sales Goals BI.">
      {params.error === "confirmation" && (
        <FormMessage>
          This confirmation link is invalid or has expired. If you already confirmed your email, sign in.
        </FormMessage>
      )}
      <SignInForm next={next} />
      <p className="text-sm text-muted-foreground">
        New here?{" "}
        <Link className="underline" href={withNext("/sign-up", next)}>
          Create an account
        </Link>
      </p>
    </CenteredCard>
  );
}
