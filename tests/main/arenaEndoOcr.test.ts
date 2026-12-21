import { describe, expect, it } from "vitest";

import {
  parseArenaEndoFromOcrText,
  parseArenaModifierFromOcrText,
} from "../../services/arenaEndoOcr";

describe("parseArenaModifierFromOcrText", () => {
  it("parses all real OCR reads from 2560x1440 Vodyanoi captures", () => {
    expect(parseArenaModifierFromOcrText("Modifie Ability Duration")).toBe("RAD");
    expect(parseArenaModifierFromOcrText("Modifier: Reduced Duration")).toBe("RAD");
    expect(parseArenaModifierFromOcrText("Modifier;Reduced Ability Duration")).toBe("RAD");
    expect(parseArenaModifierFromOcrText("Mo er Enemies")).toBe("TE");
    expect(parseArenaModifierFromOcrText("Modifi gher Enemies")).toBe("TE");
    expect(parseArenaModifierFromOcrText("Modifier: Tougher Enem")).toBe("TE");
  });

  it("recognizes the three SP Vodyanoi arena modifiers", () => {
    expect(parseArenaModifierFromOcrText("Modifier: Tougher Enemies")).toBe("TE");
    expect(parseArenaModifierFromOcrText("Modifier: Tough Enemies")).toBe("TE");
    expect(parseArenaModifierFromOcrText("Modifier: Reinforcements")).toBe("REIN");
  });

  it("ignores modifiers outside TE, RAD, and REIN", () => {
    expect(parseArenaModifierFromOcrText("Modifier: Half Energy")).toBeNull();
    expect(parseArenaModifierFromOcrText("Modifier: Half Health")).toBeNull();
    expect(parseArenaModifierFromOcrText("Modifier: Half Shields")).toBeNull();
    expect(parseArenaModifierFromOcrText("Modifier: Health Drain")).toBeNull();
    expect(parseArenaModifierFromOcrText("Modifier: Low Gravity")).toBeNull();
    expect(parseArenaModifierFromOcrText("Modifier: Speed Boost")).toBeNull();
  });

  it("returns null for empty or unrelated HUD text", () => {
    expect(parseArenaModifierFromOcrText("")).toBeNull();
    expect(parseArenaModifierFromOcrText("BEGIN!")).toBeNull();
    expect(parseArenaModifierFromOcrText("Round starting...")).toBeNull();
  });
});

describe("parseArenaEndoFromOcrText", () => {
  it("parses all real EoM Progression OCR reads", () => {
    expect(
      parseArenaEndoFromOcrText("@ 28.850 Cr dits @ 2.800 ndo Sharpened Claws Silent Battery Swip"),
    ).toBe(2800);
    expect(
      parseArenaEndoFromOcrText(
        "@ 28.882 Cr dits @ 3.400 Endo Silent Battery Nav Coordinate @ 46 Rubedo",
      ),
    ).toBe(3400);
    expect(parseArenaEndoFromOcrText("3,400 Endo")).toBe(3400);
    expect(parseArenaEndoFromOcrText("950 Endo")).toBe(950);
  });

  it("ignores non-progression screens and out-of-range numbers", () => {
    expect(parseArenaEndoFromOcrText("")).toBeNull();
    expect(parseArenaEndoFromOcrText("Executioner Zura Executioner Dok Thul")).toBeNull();
    expect(parseArenaEndoFromOcrText("77%")).toBeNull();
    expect(parseArenaEndoFromOcrText("28.850 Credits")).toBeNull();
    expect(parseArenaEndoFromOcrText("5 Endo")).toBeNull();
  });
});
