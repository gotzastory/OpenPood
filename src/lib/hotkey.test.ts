import { describe, expect, it } from "vitest";
import { keycapLabel } from "./hotkey";

describe("keycapLabel", () => {
  it("shows Control as Ctrl (display only)", () => {
    expect(keycapLabel("Control")).toBe("Ctrl");
    expect(keycapLabel(" Control ")).toBe("Ctrl");
  });

  it("keeps every other key as saved", () => {
    expect("Control+Alt+T".split("+").map(keycapLabel)).toEqual(["Ctrl", "Alt", "T"]);
    expect(keycapLabel("Space")).toBe("Space");
    expect(keycapLabel("Super")).toBe("Super");
  });
});
