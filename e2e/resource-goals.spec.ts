import { expect, test } from "@playwright/test";

import {
  closeElectronTestHarness,
  launchElectronTestHarness,
  openView,
  type ElectronTestHarness,
} from "./electronTestHarness";

const FERRITE = "/Lotus/Types/Items/MiscItems/Ferrite";

test("resource goals tracks the default goal and a saved config with extra", async () => {
  test.setTimeout(180_000);
  let harness: ElectronTestHarness | undefined;
  try {
    harness = await launchElectronTestHarness("wfh-resource-goals-", {
      inventory: {
        Suits: [],
        MiscItems: [{ ItemType: FERRITE, ItemCount: 100 }],
        RegularCredits: 50_000,
      },
    });
    const { page } = harness;
    await openView(page, "goals");

    const view = page.locator("[data-resource-goals-view]");
    await expect(view).toBeVisible({ timeout: 60_000 });
    await expect(view.locator("[data-goal-default-note]")).toBeVisible();
    const ferrite = view.locator(`[data-goal-row="${FERRITE}"]`);
    await expect(ferrite).toBeVisible({ timeout: 60_000 });
    const defaultTarget = Number(
      (await ferrite.locator("td").nth(2).innerText()).replace(/[^\d]/g, ""),
    );
    expect(defaultTarget).toBeGreaterThan(100);

    await view.locator("[data-goal-new-name]").fill("Double");
    await view.getByRole("button", { name: "Save as new config" }).click();
    await expect(view.locator("[data-goal-config-select]")).toHaveValue(/^goal-/);

    const multiplier = view.locator("[data-goal-multiplier]");
    await multiplier.fill("2");
    await multiplier.blur();
    await expect
      .poll(async () =>
        Number((await ferrite.locator("td").nth(2).innerText()).replace(/[^\d]/g, "")),
      )
      .toBe(defaultTarget * 2);

    await view.locator('[data-goals-tab="catalog"]').click();
    await expect(view.locator("[data-catalog-tab]")).toBeVisible();

    await view.locator('[data-goals-tab="tree"]').click();
    await expect(view.locator("[data-crafting-tree-tab]")).toBeVisible();
  } finally {
    await closeElectronTestHarness(harness);
  }
});
