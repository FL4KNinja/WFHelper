export type DojoRecipeKind = "research" | "fabrication" | "room" | "deco";

export interface DojoCatalogIngredient {
  uniqueName: string;
  count: number;
}

export interface DojoCatalogEntry {
  key: string;
  kind: DojoRecipeKind;
  resultType?: string;
  name: string;
  displayName?: string;
  iconUrl: string | null;
  iconFallbackUrl: string | null;
  price: number;
  replicatePrice?: number;
  time: number;
  ingredients: DojoCatalogIngredient[];
  lab?: string;
  colourHex?: string;
  theme?: string;
  isPigment?: true;
  isBackdrop?: true;
}

export interface DojoCatalogPayload {
  entries: DojoCatalogEntry[];
  colourCount: number;
  backdropCount: number;
}
