"use client";

import { MenuIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Brand } from "@/components/brand";
import { useTexts } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { organizationTexts } from "@/texts/organization";
import { Menu, type MenuProps } from "./menu";

/** The menu on narrow screens, behind a button. */
export function MenuBar(menu: MenuProps) {
  const t = useTexts(organizationTexts);
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  useEffect(() => {
    // The breakpoint "lg", where the menu is always visible. Left open, this one would keep the page locked.
    const wide = matchMedia("(min-width: 64rem)");
    const onChange = () => setIsOpen(false);
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  return (
    <div
      // globals.css leaves room for it when a field gets the focus.
      data-menu-bar
      className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 lg:hidden"
    >
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={t.openMenu}>
            <MenuIcon aria-hidden />
          </Button>
        </SheetTrigger>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle className="sr-only">{t.menu}</SheetTitle>
          <Menu {...menu} onNavigate={close} />
        </SheetContent>
      </Sheet>
      <Brand />
    </div>
  );
}
