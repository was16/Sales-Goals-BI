"use client";

import { CenteredCard } from "@/components/centered-card";
import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <CenteredCard title="Something went wrong" description="Please try again in a moment.">
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </CenteredCard>
  );
}
