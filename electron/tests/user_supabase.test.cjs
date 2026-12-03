const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { SessionStore } = require("../sessionStore.cjs");
const { SupabaseService } = require("../supabaseService.cjs");
const { validateName } = require("../validators.cjs");

function createTempSessionStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pixel-pet-user-"));
  const file = path.join(dir, "user.dat");
  return {
    dir,
    store: new SessionStore(file),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test("Name validator rejects empty/whitespace names and accepts valid names", () => {
  assert.equal(validateName("").ok, false);
  assert.equal(validateName("   ").ok, false);
  assert.equal(validateName("x".repeat(81)).ok, false);
  assert.equal(validateName("Mochi").ok, true);
  assert.equal(validateName("  Mochi Friend  ").value, "Mochi Friend");
});

test("Live Supabase Users: enterWorld, restoreUser without duplicate, profile update, pets & RLS isolation", async () => {
  const s1 = createTempSessionStore();
  const s2 = createTempSessionStore();
  const svcA = new SupabaseService({ sessionStore: s1.store });
  const svcB = new SupabaseService({ sessionStore: s2.store });

  if (!svcA.config.configured) {
    s1.cleanup();
    s2.cleanup();
    assert.fail("Supabase credentials not configured in .env for live user test.");
  }

  let userAId = null;
  let userBId = null;

  try {
    // 1. User A enters world with a name
    const enterA = await svcA.enterWorld({ name: "Tester Alpha" });
    assert.equal(enterA.ok, true, `enterWorld failed: ${enterA.error}`);
    assert.equal(enterA.entered, true);
    assert.equal(enterA.schemaMissing, false, "users table must be migrated");
    assert.equal(enterA.user.name, "Tester Alpha");
    userAId = enterA.user.id;
    assert.ok(userAId, "User A should have a generated UUID");

    // 2. Refresh / return visit restores the exact same user ID without creating a duplicate
    const svcARestored = new SupabaseService({ sessionStore: s1.store });
    const restoredA = await svcARestored.restoreUser();
    assert.equal(restoredA.ok, true);
    assert.equal(restoredA.entered, true);
    assert.equal(restoredA.user.id, userAId);
    assert.equal(restoredA.user.name, "Tester Alpha");

    // 3. Update display name & preferences
    const renamed = await svcARestored.updateProfile({ name: "Tester Prime" });
    assert.equal(renamed.ok, true);
    assert.equal(renamed.user.name, "Tester Prime");

    const prefsRes = await svcARestored.updateUserPreferences({
      theme: "pastel-mint",
      applicationPreferences: { restorePetsOnLogin: true },
    });
    assert.equal(prefsRes.ok, true);
    assert.equal(prefsRes.preferences.theme, "pastel-mint");

    // 4. Create User B and verify RLS isolation via x-pixel-user-id header
    const enterB = await svcB.enterWorld({ name: "Tester Beta" });
    assert.equal(enterB.ok, true);
    userBId = enterB.user.id;
    assert.notEqual(userBId, userAId);

    const savedPet = await svcARestored.savePet({
      petName: "Mochi",
      species: "mochi",
      personality: { traitLabel: "Calm & Curious" },
    });
    assert.equal(savedPet.ok, true);
    const petIdA = savedPet.pet.id;

    // User B must NOT see User A's pet
    const bundleB = await svcB.loadUserBundle();
    assert.equal(
      bundleB.pets.some((p) => p.id === petIdA),
      false,
      "RLS must isolate User A's pets from User B"
    );

    // User B must NOT be able to delete User A's pet
    await svcB.deletePet(petIdA);
    const bundleAAfter = await svcARestored.loadUserBundle();
    assert.equal(
      bundleAAfter.pets.some((p) => p.id === petIdA),
      true,
      "User B must not be able to delete User A's pet"
    );

    // Owner deletes pet cleanly
    await svcARestored.deletePet(petIdA);

    // 5. Switch user clears local user state
    await svcARestored.switchUser();
    const afterSwitch = await svcARestored.restoreUser();
    assert.equal(afterSwitch.entered, false);
  } finally {
    // Cleanup test user rows (cascades to user_preferences & pets)
    if (userAId) {
      try {
        const dbA = svcA._getDbClient(userAId);
        await dbA?.from("users").delete().eq("id", userAId);
      } catch {}
    }
    if (userBId) {
      try {
        const dbB = svcB._getDbClient(userBId);
        await dbB?.from("users").delete().eq("id", userBId);
      } catch {}
    }
    s1.cleanup();
    s2.cleanup();
  }
});
