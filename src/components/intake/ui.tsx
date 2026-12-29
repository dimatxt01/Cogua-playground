"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Drawer } from "vaul";
import { findQuote } from "@/reader/quote";

const LOOKS = {
  primary: "bg-cobalt text-white active:bg-cobalt-deep",
  secondary: "bg-white text-cobalt shadow-[inset_0_0_0_1.5px_var(--color-line)] active:bg-cobalt-wash",
  quiet: "text-cobalt active:bg-cobalt-wash",
  danger: "text-tomato active:bg-enamel",
};

export function Button({ look = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS }) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-control px-4 py-2.5 font-semibold transition-colors disabled:bg-line disabled:text-soft ${LOOKS[look]} ${className}`}
      {...props}
    />
  );
}

/** Pinned to the bottom, where a thumb already is. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-auto bg-linear-to-t from-enamel from-75% to-transparent px-5 pt-8 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-20 bg-ink/45" />
        <Drawer.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-plate bg-white outline-none"
        >
          <div aria-hidden className="mx-auto mt-3 h-1.5 w-11 shrink-0 rounded-full bg-line" />
          <div className="overflow-y-auto px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <Drawer.Title className="mb-4 text-2xl font-bold">{title}</Drawer.Title>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** The recipe as pasted, with the words an ingredient came from marked. */
export function SourceText({ source, quote }: { source: string; quote?: string | null }) {
  const span = quote ? findQuote(source, quote) : null;
  if (!span) return <p className="quoted whitespace-pre-wrap text-soft">{source}</p>;
  return (
    <p className="quoted whitespace-pre-wrap text-soft">
      {source.slice(0, span.start)}
      <mark className="rounded-[0.2em] bg-butter px-0.5 text-ink">{source.slice(span.start, span.end)}</mark>
      {source.slice(span.end)}
    </p>
  );
}

const icon = (path: ReactNode) =>
  function Icon({ className = "size-5" }: { className?: string }) {
    return (
      <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        {path}
      </svg>
    );
  };
export const Check = icon(<path d="m4 10.5 4 4 8-9" />);
export const Chevron = icon(<path d="m5 7.5 5 5 5-5" />);
export const Plus = icon(<path d="M10 4v12M4 10h12" />);
export const Minus = icon(<path d="M4 10h12" />);
export const Key = icon(<><circle cx="6.5" cy="13.5" r="3" /><path d="m9 11 7-7m-2.5 2.5 2 2" /></>);
