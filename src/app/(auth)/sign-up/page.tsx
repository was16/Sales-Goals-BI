import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CenteredCard } from "@/components/centered-card";
import { safeNext, withNext } from "@/lib/safe-next";
import { getUser } from "@/server/auth/service";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const next = safeNext((await searchParams).next);
  if (await getUser()) redirect(next);

  return (
    <CenteredCard title="Create an account" description="Track goals and sales with your team.">
      <SignUpForm next={next} />
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link className="underline" href={withNext("/sign-in", next)}>
          Sign in
        </Link>
      </p>
    </CenteredCard>
  );
}
