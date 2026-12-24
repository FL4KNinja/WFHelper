import fs from "node:fs";
import path from "node:path";

let labByItemName: Map<string, string> | null = null;

function dojoCandidateFiles(): string[] {
  const parts = ["src", "data", "dojoResearch.json"];
  return [
    path.resolve(__dirname, "..", ...parts),
    path.resolve(__dirname, "..", "..", ...parts),
    path.resolve(process.cwd(), ...parts),
  ];
}

export function loadDojoLabMap(): ReadonlyMap<string, string> {
  if (labByItemName) return labByItemName;
  labByItemName = new Map();
  for (const file of dojoCandidateFiles()) {
    try {
      if (!fs.existsSync(file)) continue;
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as { entries?: unknown };
      if (!Array.isArray(parsed.entries)) return labByItemName;
      for (const raw of parsed.entries) {
        const entry = raw as { item?: unknown; lab?: unknown };
        if (typeof entry.item !== "string" || typeof entry.lab !== "string") continue;
        const item = entry.item.trim().toLowerCase();
        const lab = entry.lab.trim();
        if (item && lab && !labByItemName.has(item)) labByItemName.set(item, lab);
      }
      return labByItemName;
    } catch {
      return labByItemName;
    }
  }
  return labByItemName;
}

export function inferDojoLab(recipeKey: string, itemName?: string): string {
  const labs = loadDojoLabMap();
  if (itemName) {
    const trimmed = itemName.trim().toLowerCase();
    const direct = labs.get(`${trimmed} blueprint`) ?? labs.get(trimmed);
    if (direct) return direct;
  }
  if (/\/Bio\//i.test(recipeKey)) return "Bio Lab";
  if (/\/Chemical\//i.test(recipeKey)) return "Chem Lab";
  if (/\/Energy\//i.test(recipeKey)) return "Energy Lab";
  if (/DebuffKey/i.test(recipeKey)) return "Orokin Lab";
  if (/Dagath/i.test(recipeKey)) return "Dagath's Hollow";
  if (/Hoverboard|Ghoulsaw|GrnGhoul/i.test(recipeKey)) return "Ventkids' Bash Lab";
  if (/LisetAirSupport/i.test(recipeKey)) return "Tenno Lab";
  return "Tenno Lab";
}
