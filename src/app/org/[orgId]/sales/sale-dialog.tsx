"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { LIST_HEADING_ID } from "./list-heading";

/**
 * A sale over the list. Closing it goes back in the history: only a navigation inside the app opens
 * it, so there is always a page to go back to.
 */
export function SaleDialog({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [address] = useState(pathname);
  const [lastPathname, setLastPathname] = useState(pathname);
  // Its own state, so that it closes at once and only goes back once.
  const [isOpen, setIsOpen] = useState(true);
  const opener = useRef<Element | null>(null);

  if (pathname !== lastPathname) {
    // Going forward to its address opens it again.
    setLastPathname(pathname);
    setIsOpen(pathname === address);
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open || !isOpen) return;
        setIsOpen(false);
        router.back();
      }}
    >
      <DialogContent
        className="max-w-xl"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          opener.current = document.activeElement;
          (event.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(event) => {
          // Without a trigger, the dialog does not know where the focus goes back to.
          event.preventDefault();
          const element = opener.current;
          const target =
            element instanceof HTMLElement && element.isConnected && element !== document.body
              ? element
              : document.getElementById(LIST_HEADING_ID);
          target?.focus();
        }}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
