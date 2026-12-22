import { describe, expect, it } from "vitest";

import {
  parseArenaEndoFromOcrText,
  parseArenaEndoFromStructuredOcr,
  parseArenaModifierFromOcrText,
} from "../../services/arenaEndoOcr";
import type { StructuredOcrResult } from "../../services/ocrServer";

function makeWord(text: string, left: number, top: number, width: number, height: number) {
  return { text, box: { left, top, width, height } };
}

function makeResult(
  lines: Array<Array<ReturnType<typeof makeWord>>>,
  text = "",
): StructuredOcrResult {
  return {
    text: text || lines.map((l) => l.map((w) => w.text).join(" ")).join("\n"),
    lines: lines.map((words) => ({
      text: words.map((w) => w.text).join(" "),
      box: words[0]?.box ?? { left: 0, top: 0, width: 0, height: 0 },
      words,
    })),
  };
}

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

describe("parseArenaEndoFromStructuredOcr", () => {
  it("extracts Endo anchored above the Endo label on 50% compact EoM layout", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 440, 420, 140, 16)],
      [makeWord("@@", 80, 460, 23, 23), makeWord("18,800", 110, 464, 66, 19)],
      [makeWord("@@", 260, 460, 23, 23), makeWord("4,100", 290, 464, 54, 19)],
      [makeWord("Endo", 316, 600, 42, 18)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4100 });
  });

  it("extracts Endo on 75% expanded EoM layout with fuzzy Élhdo label", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 440, 60, 140, 16)],
      [makeWord("28,854", 110, 105, 66, 18)],
      [makeWord("4,000", 290, 105, 54, 18)],
      [makeWord("Élhdo", 314, 238, 44, 21)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4000 });
  });

  it("falls back to IMPORTANCE row and strips merged checkmark symbol (€4,190)", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 440, 60, 140, 16)],
      [makeWord("28,800", 110, 105, 66, 18)],
      [makeWord("€4,190", 260, 101, 83, 23)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4190 });
  });

  it("returns retryCrop above Endo label when number is missed in Pass 1", () => {
    const res = makeResult([
      [makeWord("28,800", 110, 105, 66, 18)],
      [makeWord("Endo", 316, 241, 43, 18)],
    ]);
    const parsed = parseArenaEndoFromStructuredOcr(res);
    expect(parsed.endoTotal).toBeNull();
    expect(parsed.retryCrop).toEqual({
      left: 248,
      top: 70,
      width: 180,
      height: 63,
    });
  });

  it("returns retryCrop to the right of Credits when only IMPORTANCE + Credits are read", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 440, 60, 140, 16)],
      [makeWord("28,800", 110, 105, 66, 18)],
    ]);
    const parsed = parseArenaEndoFromStructuredOcr(res);
    expect(parsed.endoTotal).toBeNull();
    expect(parsed.retryCrop).toEqual({
      left: 216,
      top: 86,
      width: 192,
      height: 56,
    });
  });

  it("extracts Endo on 3440x1440 21:9 100% layout with truncated ndo label", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 1289, 75, 186, 22)],
      [makeWord("9,400", 126, 135, 71, 26), makeWord("4,160", 365, 135, 72, 26)],
      [makeWord("ndo", 401, 317, 45, 24)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4160 });
  });

  it("extracts Endo on 3440x1440 21:9 100% layout with accented Éndo label and extra row drops", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 1289, 76, 186, 22)],
      [
        makeWord("28,800", 126, 136, 88, 26),
        makeWord("4,420", 365, 136, 72, 26),
        makeWord("500", 1080, 136, 42, 22),
      ],
      [makeWord("Éndo", 401, 318, 57, 24)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4420 });
  });

  it("falls back to IMPORTANCE row on 3440x1440 21:9 100% when 18,800 Credits drops leading digit", () => {
    const res = makeResult([
      [makeWord("IMPORTANCE", 1289, 76, 186, 22)],
      [makeWord("8,800", 143, 136, 71, 26), makeWord("4,740", 365, 136, 72, 26)],
    ]);
    expect(parseArenaEndoFromStructuredOcr(res)).toEqual({ endoTotal: 4740 });
  });
});
