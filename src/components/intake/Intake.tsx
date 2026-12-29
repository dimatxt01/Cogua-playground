"use client";
import { MotionConfig } from "motion/react";
import { type SetStateAction, useEffect, useRef, useState } from "react";
import { blankDraft, type Draft, fromResult } from "@/intake/draft";
import { readRecipeText } from "@/intake/read";
import { loadKey, saveKey, saveRecipe, type SavedRecipe } from "@/intake/storage";
import type { Progress, ReadResult } from "@/reader/run";
import { SAMPLES } from "@/samples/recipes";
import savedResults from "@/samples/saved.json";
import { ErrorScreen, type Problem } from "./ErrorScreen";
import { KeySheet } from "./KeySheet";
import { PasteScreen } from "./PasteScreen";
import { ReadingScreen } from "./ReadingScreen";
import { ReviewScreen } from "./ReviewScreen";
import { SavedScreen } from "./SavedScreen";

type Screen =
  | { name: "paste" }
  | { name: "reading"; progress: Progress }
  | { name: "error"; problem: Problem }
  | { name: "review"; draft: Draft; isSavedResult: boolean }
  | { name: "saved"; recipe: SavedRecipe; justSaved: boolean };

/** Real answers from an earlier eval run, so the samples still work without a key or a budget. */
function savedResultFor(text: string): ReadResult | null {
  const id = SAMPLES.find((sample) => sample.text === text.trim())?.id;
  return id ? ((savedResults as unknown as Record<string, ReadResult>)[id] ?? null) : null;
}

export function Intake({ showPlantedDemo }: { showPlantedDemo: boolean }) {
  const [screen, setScreen] = useState<Screen>({ name: "paste" });
  const [text, setText] = useState("");
  const [ownKey, setOwnKey] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const request = useRef<AbortController | null>(null);
  const lastPlanted = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setOwnKey(loadKey());
  }, []);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, and React would call it as a cleanup.
    window.scrollTo(0, 0);
  }, [screen.name]);

  async function read(recipe: string, planted = false) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lastPlanted.current = planted;
    setText(recipe);
    setScreen({ name: "reading", progress: { step: "reading" } });
    try {
      const outcome = await readRecipeText({
        text: recipe, planted, ownKey, signal: controller.signal,
        onProgress: (progress) => setScreen({ name: "reading", progress }),
      });
      if (controller.signal.aborted) return;
      if (!outcome.ok) setScreen({ name: "error", problem: outcome.code });
      else if (outcome.result.status === "not_a_recipe") setScreen({ name: "error", problem: "not_a_recipe" });
      else setScreen({ name: "review", draft: fromResult(recipe.trim(), outcome.result), isSavedResult: false });
    } catch {
      // Cancelled: the paste screen is already showing.
    }
  }

  function edit() {
    request.current?.abort();
    setScreen({ name: "paste" });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function startOver() {
    setText("");
    setScreen({ name: "paste" });
  }

  const setDraft = (action: SetStateAction<Draft>) =>
    setScreen((current) => (current.name === "review" ? { ...current, draft: typeof action === "function" ? action(current.draft) : action } : current));

  const savedResult = savedResultFor(text);

  return (
    <MotionConfig reducedMotion="user">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-12">
        {screen.name === "paste" && (
          <PasteScreen
            text={text} inputRef={inputRef} hasOwnKey={ownKey !== null} showPlantedDemo={showPlantedDemo}
            onText={setText} onRead={read} onOpenKey={() => setKeyOpen(true)}
            onOpenSaved={(recipe) => setScreen({ name: "saved", recipe, justSaved: false })}
          />
        )}
        {screen.name === "reading" && <ReadingScreen text={text} progress={screen.progress} onCancel={edit} />}
        {screen.name === "error" && (
          <ErrorScreen
            problem={screen.problem} text={text} hasSavedResult={savedResult !== null}
            onRetry={() => read(text, lastPlanted.current)} onEdit={edit} onKey={() => setKeyOpen(true)}
            onSavedResult={() => savedResult && setScreen({ name: "review", draft: fromResult(text.trim(), savedResult), isSavedResult: true })}
            onByHand={() => setScreen({ name: "review", draft: blankDraft(text.trim()), isSavedResult: false })}
          />
        )}
        {screen.name === "review" && (
          <ReviewScreen
            draft={screen.draft} isSavedResult={screen.isSavedResult} setDraft={setDraft} onStartOver={startOver}
            onSave={() => setScreen({ name: "saved", recipe: saveRecipe(screen.draft), justSaved: true })}
          />
        )}
        {screen.name === "saved" && <SavedScreen recipe={screen.recipe} justSaved={screen.justSaved} onAnother={startOver} />}
      </main>
      <KeySheet
        open={keyOpen} current={ownKey} onClose={() => setKeyOpen(false)}
        onSave={(key) => {
          saveKey(key);
          setOwnKey(key || null);
          setKeyOpen(false);
        }}
      />
    </MotionConfig>
  );
}
