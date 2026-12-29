import { afterEach, describe, expect, it, vi } from "vitest";
import { modelFromEnv } from "@/reader/model";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("modelFromEnv", () => {
  it("uses RECIPE_MODEL when we know its price", () => {
    vi.stubEnv("RECIPE_MODEL", " claude-sonnet-5-6 ");
    expect(modelFromEnv()).toBe("claude-sonnet-5-6");
  });

  it.each([undefined, "", "  "])("falls back to Haiku when it is %j", (value) => {
    vi.stubEnv("RECIPE_MODEL", value);
    expect(modelFromEnv()).toBe("claude-haiku-5-5");
  });

  it("falls back to Haiku and warns when the model has no price", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("RECIPE_MODEL", "claude-haiku-9");
    expect(modelFromEnv()).toBe("claude-haiku-5-5");
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("claude-haiku-9"));
  });
});
