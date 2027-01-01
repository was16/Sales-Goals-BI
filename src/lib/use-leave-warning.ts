"use client";

import { useEffect } from "react";

const QUESTION = "Leave without saving? What you changed will be lost.";

/** The link that a click would open in this tab, or null. */
function openedLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[href]");
  if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return null;
  return link;
}

/**
 * While active, a reload, closing the page and a click on a link ask first. The back button does
 * not, because the browser has already gone back when the page hears about it.
 */
export function useLeaveWarning(isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    function onClick(event: MouseEvent) {
      if (!openedLink(event) || window.confirm(QUESTION)) return;
      // Before React hears about the click, so next/link does not navigate either.
      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, [isActive]);
}
