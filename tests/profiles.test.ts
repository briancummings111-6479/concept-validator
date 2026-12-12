import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureDbReady, resetDbForTests } from "@/db";
import { appSettings } from "@/db/schema";
import {
  deleteFounderProfilePreset,
  getFounderProfile,
  getFounderProfileById,
  getFounderProfilesState,
  renameFounderProfilePreset,
  saveFounderProfile,
  setActiveFounderProfile,
  upsertFounderProfilePreset,
} from "@/lib/settings";
import { DEFAULT_FOUNDER_PROFILE } from "@/lib/types";

beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  resetDbForTests(client);
  await ensureDbReady();
});

describe("multi-profile founder store", () => {
  it("bootstraps seamlessly from a legacy single founder_profile record", async () => {
    const db = await ensureDbReady();
    await db.insert(appSettings).values({
      key: "founder_profile",
      valueJson: JSON.stringify({
        ...DEFAULT_FOUNDER_PROFILE,
        name: "Brian Cummings",
        time_budget_hours_wk: 20,
      }),
      isEncrypted: false,
      updatedAt: Date.now(),
    });

    const store = await getFounderProfilesState();
    expect(store.profiles).toHaveLength(1);
    expect(store.activeProfileId).toBe(store.profiles[0].id);
    expect(store.profiles[0].name).toBe("Brian Cummings");
    expect(store.profiles[0].time_budget_hours_wk).toBe(20);
  });

  it("supports creating, updating, switching active, looking up by ID, and guarding last delete", async () => {
    const initial = await getFounderProfilesState();
    expect(initial.profiles).toHaveLength(1);
    const defaultId = initial.activeProfileId;

    // Cannot delete the only remaining profile
    await expect(deleteFounderProfilePreset(defaultId)).rejects.toThrow(
      /at least one/i
    );

    // Create a second preset and activate it
    const { store: afterCreate, saved: partnerProfile } =
      await upsertFounderProfilePreset({
        label: "Brian + Partner Co-Founder",
        profile: {
          ...DEFAULT_FOUNDER_PROFILE,
          name: "Brian & Partner",
          time_budget_hours_wk: 35,
          capital_budget_usd: 15000,
          sales_willingness: {
            ...DEFAULT_FOUNDER_PROFILE.sales_willingness,
            cold_outbound_sales: true,
          },
        },
        setAsActive: true,
      });

    expect(afterCreate.profiles).toHaveLength(2);
    expect(afterCreate.activeProfileId).toBe(partnerProfile.id);

    // Active default resolves to the newly activated preset
    const active = await getFounderProfile();
    expect(active.name).toBe("Brian & Partner");
    expect(active.capital_budget_usd).toBe(15000);

    // Specific lookup by ID returns the original profile even when inactive
    const originalById = await getFounderProfileById(defaultId);
    expect(originalById.name).toBe(DEFAULT_FOUNDER_PROFILE.name);

    // Unknown ID gracefully falls back to active profile
    const fallback = await getFounderProfileById("non-existent-id");
    expect(fallback.name).toBe("Brian & Partner");

    // Update existing preset in place
    const { saved: updatedPartner } = await upsertFounderProfilePreset({
      id: partnerProfile.id,
      label: "Brian + Partner (Updated)",
      profile: {
        ...active,
        time_budget_hours_wk: 40,
      },
    });
    expect(updatedPartner.id).toBe(partnerProfile.id);
    expect(updatedPartner.label).toBe("Brian + Partner (Updated)");
    expect(updatedPartner.time_budget_hours_wk).toBe(40);

    // Legacy saveFounderProfile updates the active preset cleanly
    await saveFounderProfile({
      ...active,
      time_budget_hours_wk: 42,
    });
    const afterLegacySave = await getFounderProfile();
    expect(afterLegacySave.time_budget_hours_wk).toBe(42);

    // Switch back to default profile
    const afterSwitch = await setActiveFounderProfile(defaultId);
    expect(afterSwitch.activeProfileId).toBe(defaultId);

    // Delete the active profile promotes the remaining profile to active
    const afterDelete = await deleteFounderProfilePreset(defaultId);
    expect(afterDelete.profiles).toHaveLength(1);
    expect(afterDelete.activeProfileId).toBe(partnerProfile.id);
  });

  it("renames a saved profile in place while preserving its settings and discovery preferences", async () => {
    const { saved: created } = await upsertFounderProfilePreset({
      label: "Brian — Default",
      profile: {
        ...DEFAULT_FOUNDER_PROFILE,
        name: "Brian Cummings",
        discovery_preferences: {
          ...DEFAULT_FOUNDER_PROFILE.discovery_preferences,
          preferred_product_shapes: ["niche_directory"],
          energized_domains: "Local niche directory websites",
        },
      },
      setAsActive: true,
    });

    const { store, saved: renamed } = await renameFounderProfilePreset(
      created.id,
      "Directory Websites Search"
    );

    expect(renamed.id).toBe(created.id);
    expect(renamed.label).toBe("Directory Websites Search");
    expect(renamed.discovery_preferences.preferred_product_shapes).toEqual([
      "niche_directory",
    ]);
    expect(renamed.discovery_preferences.energized_domains).toBe(
      "Local niche directory websites"
    );
    expect(store.profiles.find((p) => p.id === created.id)?.label).toBe(
      "Directory Websites Search"
    );

    await expect(renameFounderProfilePreset(created.id, "   ")).rejects.toThrow(
      /cannot be empty/i
    );
    await expect(
      renameFounderProfilePreset("missing-id", "Valid Name")
    ).rejects.toThrow(/not found/i);
  });
});
