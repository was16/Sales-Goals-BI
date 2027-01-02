import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormMessage } from "@/components/form";
import { safeNext, withNext } from "@/lib/safe-next";
import { getUser } from "@/server/auth/service";
import { getTexts } from "@/server/language";
import { authTexts } from "@/texts/auth";
import { AuthPage } from "../auth-page";
import { SignInForm } from "./sign-in-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTexts(authTexts)).signIn };
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getUser()) redirect(next);

  const t = await getTexts(authTexts);
  return (
    <AuthPage title={t.signInTitle} description={t.signInDescription}>
      {params.error === "confirmation" && (
        <FormMessage>{t.badConfirmation}</FormMessage>
      )}
      <SignInForm next={next} />
      <p className="text-sm text-muted-foreground">
        {t.newHere}{" "}
        <Link className="underline" href={withNext("/sign-up", next)}>
          {t.createAnAccount}
        </Link>
      </p>
    </AuthPage>
  );
}
