import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { safeNext, withNext } from "@/lib/safe-next";
import { getUser } from "@/server/auth/service";
import { getTexts } from "@/server/language";
import { authTexts } from "@/texts/auth";
import { AuthPage } from "../auth-page";
import { SignUpForm } from "./sign-up-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(authTexts)).createAnAccount };
}

export default async function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  const next = safeNext((await searchParams).next);
  if (await getUser()) redirect(next);

  const t = await getTexts(authTexts);
  return (
    <AuthPage title={t.createAnAccount} description={t.signUpDescription}>
      <SignUpForm next={next} />
      <p className="text-sm text-muted-foreground">
        {t.hasAccount}{" "}
        <Link className="underline" href={withNext("/sign-in", next)}>
          {t.signIn}
        </Link>
      </p>
    </AuthPage>
  );
}
