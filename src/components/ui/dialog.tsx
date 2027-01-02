"use client"

import * as React from "react"
import { cn } from "cn"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { useTexts } from "@/components/language"
import { Button } from "@/components/ui/button"
import { commonTexts } from "@/texts/common"

function Dialog({ ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogContent({
  className,
  children,
  hasClose = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  /** Without the button in the corner. */
  hasClose?: boolean
}) {
  const texts = useTexts(commonTexts)
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        data-slot="dialog-overlay"
        className="fixed inset-0 z-50 bg-overlay duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-2xl bg-popover p-5 text-sm text-popover-foreground ring-1 ring-border outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        {hasClose && (
          <DialogPrimitive.Close data-slot="dialog-close" asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-4 right-3"
            >
              <XIcon aria-hidden />
              <span className="sr-only">{texts.close}</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/**
 * For a dialog with something to lose. A click outside does not close it, and nothing does while
 * it is saving, because the answer has to find it still there.
 */
function FormDialogContent({
  isBusy,
  onEscapeKeyDown,
  ...props
}: React.ComponentProps<typeof DialogContent> & { isBusy: boolean }) {
  const content = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    // The button that saves is off while saving, and would leave the focus outside the dialog. The
    // browser takes some time to notice it. Without dependencies, for a second form that saves.
    const focused = document.activeElement
    if (isBusy && (focused === document.body || focused?.matches(":disabled"))) {
      content.current?.focus()
    }
  })

  return (
    <DialogContent
      ref={content}
      hasClose={!isBusy}
      onInteractOutside={(event) => event.preventDefault()}
      onEscapeKeyDown={(event) => {
        if (isBusy) event.preventDefault()
        else onEscapeKeyDown?.(event)
      }}
      {...props}
    />
  )
}

export type OnPendingChange = (isPending: boolean) => void

/**
 * Tells the dialog of a form that it is saving, and when it ends. A form that leaves the page while
 * saving ends too. An idle one says nothing, so that several can be counted.
 */
function useReportPending(isPending: boolean, onPendingChange?: OnPendingChange) {
  // Before the browser paints, so that no key arrives between saving and the dialog knowing it.
  React.useLayoutEffect(() => {
    if (!isPending) return
    onPendingChange?.(true)
    return () => onPendingChange?.(false)
  }, [isPending, onPendingChange])
}

/** For a dialog with several forms: busy while any of them is saving. */
function useBusyCount() {
  const [count, setCount] = React.useState(0)
  const onPendingChange = React.useCallback<OnPendingChange>(
    (isPending) => setCount((previous) => previous + (isPending ? 1 : -1)),
    []
  )
  return { isBusy: count > 0, onPendingChange }
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "pr-8 font-heading text-base font-medium text-heading",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  FormDialogContent,
  useBusyCount,
  useReportPending,
}
