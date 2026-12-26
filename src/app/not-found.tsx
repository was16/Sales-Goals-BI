import Link from "next/link";
import { CenteredCard } from "@/components/centered-card";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <CenteredCard title="Page not found" description="It does not exist, or you do not have access to it.">
      <Button asChild>
        <Link href="/">Go to the home page</Link>
      </Button>
    </CenteredCard>
  );
}
