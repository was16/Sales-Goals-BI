"use client";

import Link from "next/link";
import { CenteredCard } from "@/components/centered-card";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { commonTexts } from "@/texts/common";

// In the browser, because the 404 page can be under /tv, where the server must not ask who is signed in.
export default function NotFound() {
  const texts = useTexts(commonTexts);
  return (
    <CenteredCard title={texts.notFoundTitle} description={texts.notFoundDescription}>
      <Button asChild>
        <Link href="/">{texts.goHome}</Link>
      </Button>
    </CenteredCard>
  );
}
