"use client";
import { useState } from "react";
import { Button, Sheet } from "./ui";

export function KeySheet({
  open,
  current,
  onClose,
  onSave,
}: {
  open: boolean;
  current: string | null;
  onClose: () => void;
  onSave: (key: string) => void;
}) {
  const [key, setKey] = useState("");
  const save = (next: string) => {
    onSave(next.trim());
    setKey("");
  };
  return (
    <Sheet open={open} onClose={onClose} title="Use your own key">
      <p className="text-soft">
        Reads are paid for by your Anthropic key instead of ours. It stays in this tab, goes along
        with each read, and is never stored on our server.
      </p>
      {current && <p className="mt-4 font-medium">Using your key ending in {current.slice(-4)}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (key.trim()) save(key);
        }}
      >
        <label className="mt-5 block font-medium" htmlFor="key">
          Anthropic API key
        </label>
        <input
          id="key"
          type="password"
          autoComplete="off"
          value={key}
          onChange={(event) => setKey(event.target.value)}
          placeholder="sk-ant-…"
          className="mt-2 min-h-14 w-full rounded-control border border-edge bg-night px-4"
        />
        <Button type="submit" className="mt-4 w-full" disabled={!key.trim()}>
          Save key
        </Button>
        {current && (
          <Button look="quiet" className="mt-1 w-full text-tomato" onClick={() => save("")}>
            Remove my key
          </Button>
        )}
      </form>
    </Sheet>
  );
}
