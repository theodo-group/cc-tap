"use client"

import * as React from "react"
import { Command as CommandPrimitive } from "cmdk"

import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { VisuallyHidden } from "radix-ui"

function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandDialog({
  children,
  filter,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  filter?: React.ComponentProps<typeof CommandPrimitive>["filter"]
}) {
  return (
    <Dialog {...props}>
      <DialogContent
        className="gap-0 overflow-hidden rounded-md bg-popover p-0 sm:max-w-xl"
        showCloseButton={false}
      >
        <VisuallyHidden.Root>
          <DialogTitle>Command Palette</DialogTitle>
        </VisuallyHidden.Root>
        <Command filter={filter} className="rounded-none font-mono">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4" cmdk-input-wrapper="">
      <span aria-hidden className="select-none text-sm font-bold text-primary">❯</span>
      <CommandPrimitive.Input
        className={cn(
          "flex h-12 w-full bg-transparent text-sm caret-primary outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      />
    </div>
  )
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      className={cn("max-h-[min(60vh,460px)] scroll-py-8 overflow-y-auto overflow-x-hidden pb-2", className)}
      {...props}
    />
  )
}

function CommandEmpty({
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      className="px-4 py-8 text-sm text-muted-foreground"
      {...props}
    />
  )
}

function CommandGroup({
  className,
  heading,
  hint,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group> & { hint?: string }) {
  return (
    <CommandPrimitive.Group
      heading={
        heading && (
          <span className="flex items-center gap-3">
            {heading}
            <span aria-hidden className="h-px flex-1 bg-border" />
            {hint && <span className="normal-case tracking-normal">{hint}</span>}
          </span>
        )
      }
      className={cn(
        "text-foreground [&_[cmdk-group-heading]]:px-4 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-4 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.2em] [&_[cmdk-group-heading]]:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

function CommandItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        "group flex cursor-pointer select-none items-center gap-3 px-4 py-1.5 text-sm outline-none",
        "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        "data-[selected=true]:bg-foreground data-[selected=true]:text-background",
        className
      )}
      {...props}
    >
      {children}
      <span aria-hidden className="invisible w-3 text-xs group-data-[selected=true]:visible">↵</span>
    </CommandPrimitive.Item>
  )
}

function CommandMeta({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "ml-auto shrink-0 text-xs text-muted-foreground group-data-[selected=true]:text-background/70",
        className
      )}
      {...props}
    />
  )
}

function CommandKbd({
  className,
  ...props
}: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[3px] border border-current/25 px-1 font-mono text-[10px] leading-none",
        className
      )}
      {...props}
    />
  )
}

export {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandKbd,
  CommandList,
  CommandMeta,
}
