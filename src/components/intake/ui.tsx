"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Drawer } from "vaul";
import { findQuote } from "@/reader/quote";

const LOOKS = {
  primary:
    "min-h-15 bg-lemon px-5 text-button font-medium text-night hover:bg-lemon-light active:bg-lemon-light disabled:bg-raised disabled:text-soft",
  outline: "min-h-14 border border-edge px-3 text-button hover:bg-panel active:bg-panel",
  waiting: "min-h-15 bg-raised px-5 text-button font-medium text-soft",
  quiet: "min-h-12 px-3 text-lg hover:text-lemon active:text-lemon",
  link: "min-h-11 text-lg underline decoration-edge underline-offset-[0.3em] hover:text-cream active:text-cream",
};

export function Button({
  look = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS }) {
  return (
    <button
      type="button"
      className={`rounded-control py-2 leading-tight transition-colors ${LOOKS[look]} ${className}`}
      {...props}
    />
  );
}

/** Pinned to the bottom, where a thumb already is. Whatever scrolls behind it fades into the dark. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-7 mt-auto grid gap-1 bg-night px-7 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-1.125rem_1.5rem_var(--color-night)]">
      {children}
    </div>
  );
}

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  hideTitle?: boolean;
  children: ReactNode;
};

export function Sheet({ open, onClose, title, hideTitle = false, children }: SheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-20 bg-[#0a0b08]/70" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-sheet bg-panel outline-none lg:right-0 lg:left-1/2"
        >
          <div aria-hidden className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-edge" />
          <div className="overflow-y-auto px-7 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Drawer.Title
              className={hideTitle ? "sr-only" : "headline mb-3 text-[2rem] leading-tight"}
            >
              {title}
            </Drawer.Title>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** The recipe as pasted, fading into the dark at the top of a screen. */
export function PastedText({
  text,
  className = "",
  children,
}: {
  text: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`relative -mx-7 overflow-hidden px-7 pt-10 ${className}`}>
      <p className="break-words whitespace-pre-wrap">{text}</p>
      {children}
      <div
        aria-hidden
        className="absolute inset-0 bg-linear-to-t from-night from-5% to-transparent to-65%"
      />
    </div>
  );
}

/** The recipe as pasted, with the words an ingredient came from marked. */
export function SourceText({ source, quote }: { source: string; quote?: string | null }) {
  const span = quote ? findQuote(source, quote) : null;
  return (
    <p className="break-words whitespace-pre-wrap text-soft">
      {span ? source.slice(0, span.start) : source}
      {span && (
        <mark className="rounded-[0.2em] bg-lemon px-0.5 text-night">
          {source.slice(span.start, span.end)}
        </mark>
      )}
      {span && source.slice(span.end)}
    </p>
  );
}

const icon = (path: ReactNode) =>
  function Icon({ className = "size-5" }: { className?: string }) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        {path}
      </svg>
    );
  };
export const Check = icon(<path d="m4 10.5 4 4 8-9" />);
export const Chevron = icon(<path d="m4 7.5 6 6 6-6" />);
export const Plus = icon(<path d="M10 3.5v13M3.5 10h13" />);
export const Minus = icon(<path d="M3.5 10h13" />);
export const Key = icon(
  <>
    <circle cx="6.5" cy="13.5" r="3" />
    <path d="m9 11 7-7m-2.5 2.5 2 2" />
  </>,
);
