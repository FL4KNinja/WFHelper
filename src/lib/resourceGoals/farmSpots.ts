import spots from "../../data/resourceFarmSpots.json";

/** "meta" is the fastest known farm, "casual" a simpler one that needs less gear. */
type FarmStyle = "meta" | "casual";

export interface FarmSpot {
  place: string;
  method: string;
  style: FarmStyle;
}

// Location and method only. Drop rates stay out until they are measured.
const FARM_SPOTS = spots as Record<string, FarmSpot[]>;

export function farmSpotsFor(uniqueName: string): readonly FarmSpot[] {
  return FARM_SPOTS[uniqueName] ?? [];
}
