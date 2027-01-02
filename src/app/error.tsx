"use client";

import { CenteredCard } from "@/components/centered-card";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { commonTexts } from "@/texts/common";

export default function ErrorPage() {
  const texts = useTexts(commonTexts);
  return (
    <CenteredCard title={texts.errorTitle} description={texts.errorDescription}>
      <Button onClick={() => window.location.reload()}>{texts.tryAgain}</Button>
    </CenteredCard>
  );
}
