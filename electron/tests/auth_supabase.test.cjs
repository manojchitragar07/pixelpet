const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { SessionStore } = require("../sessionStore.cjs");
const { SupabaseService } = require("../supabaseService.cjs");
const { validateRegistration } = require("../validators.cjs");

function createTempSessionStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pixel-pet-auth-"));
  const file = path.join(dir, "session.dat");
  return {
    dir,
    store: new SessionStore(file),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test("Registration input validator enforces email, password strength, and match", () => {
  assert.equal(
    validateRegistration({
      fullName: "A",
      email: "a@b.com",
      password: "Password1",
      confirmPassword: "Password1",
    }).ok,
    false
  );
  assert.equal(
    validateRegistration({
      fullName: "Mochi User",
      email: "not-an-email",
      password: "Password1",
      confirmPassword: "Password1",
    }).ok,
    false
  );
  assert.equal(
    validateRegistration({
      fullName: "Mochi User",
      email: "mochi@example.com",
      password: "weak",
      confirmPassword: "weak",
    }).ok,
    false
  );
  assert.equal(
    validateRegistration({
      fullName: "Mochi User",
      email: "mochi@example.com",
      password: "Password1!",
      confirmPassword: "Password2!",
    }).ok,
    false
  );
  assert.equal(
    validateRegistration({
      fullName: "Mochi User",
      email: "mochi@example.com",
      password: "Password1!",
      confirmPassword: "Password1!",
    }).ok,
    true
  );
});

test("Live Supabase Auth: signup, duplicate check, login, session persistence, password update, isolation, and deleteAccount", async () => {
  const s1 = createTempSessionStore();
  const s2 = createTempSessionStore();
  const svcA = new SupabaseService({ sessionStore: s1.store });
  const svcB = new SupabaseService({ sessionStore: s2.store });

  if (!svcA.config.configured || !svcA._adminClient) {
    s1.cleanup();
    s2.cleanup();
    assert.fail("Supabase credentials not configured in .env for live auth test.");
  }

  const stamp = Date.now();
  const emailA = `pixelpet.test.a.${stamp}@gmail.com`;
  const emailB = `pixelpet.test.b.${stamp}@gmail.com`;
  const password = "PixelPetTest123!";
  const newPassword = "PixelPetNew456!";

  let userAId = null;
  let userBId = null;

  try {
    // 1. Register User A (gracefully falls back to admin.createUser if free-tier SMTP rate limit is active)
    const regA = await svcA.register({
      fullName: "Tester Alpha",
      email: emailA,
      password,
      confirmPassword: password,
    });

    if (regA.ok) {
      const { data: list1 } = await svcA._adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 100,
      });
      const foundA = list1.users.find((u) => u.email === emailA);
      assert.ok(foundA, "Registered User A should exist in Supabase Auth");
      userAId = foundA.id;

      if (!foundA.email_confirmed_at) {
        await svcA._adminClient.auth.admin.updateUserById(userAId, {
          email_confirm: true,
        });
      }
    } else if (String(regA.error || "").includes("Too many attempts")) {
      const { data: createdA, error: errA } =
        await svcA._adminClient.auth.admin.createUser({
          email: emailA,
          password,
          email_confirm: true,
          user_metadata: { full_name: "Tester Alpha" },
        });
      assert.ifError(errA);
      userAId = createdA.user.id;
    } else {
      assert.fail(`Unexpected registration failure: ${regA.error}`);
    }

    // 2. Duplicate account check (either rejects as duplicate or hits email rate limit cleanly without creating duplicate)
    const dupA = await svcA.register({
      fullName: "Tester Alpha",
      email: emailA,
      password,
      confirmPassword: password,
    });
    assert.equal(dupA.ok, false);

    // 3. Invalid credentials rejection
    const badLogin = await svcA.login({ email: emailA, password: "WrongPassword99!" });
    assert.equal(badLogin.ok, false);

    // 4. Valid login for User A
    const loginA = await svcA.login({ email: emailA, password });
    assert.equal(loginA.ok, true);
    assert.equal(loginA.authenticated, true);
    assert.equal(loginA.profile.email, emailA);

    // 5. Session persistence across fresh SupabaseService instance
    const svcARestored = new SupabaseService({ sessionStore: s1.store });
    const restored = await svcARestored.restoreSession();
    assert.equal(restored.authenticated, true);
    assert.equal(restored.profile.email, emailA);

    // 6. Create User B for multi-user isolation test
    const { data: createdB, error: errB } =
      await svcA._adminClient.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
        user_metadata: { full_name: "Tester Beta" },
      });
    assert.ifError(errB);
    userBId = createdB.user.id;

    const loginB = await svcB.login({ email: emailB, password });
    assert.equal(loginB.authenticated, true);

    // 7. If DB migration 001_initial_schema.sql has been applied, test RLS & pet persistence!
    if (!loginA.schemaMissing) {
      const savedPet = await svcARestored.savePet({
        petName: "Mochi",
        species: "mochi",
        personality: { traitLabel: "Calm & Curious" },
      });
      assert.equal(savedPet.ok, true);
      const petIdA = savedPet.pet.id;

      // User B must NOT see User A's pet (RLS isolation)
      const bundleB = await svcB.loadUserBundle();
      assert.equal(
        bundleB.pets.some((p) => p.id === petIdA),
        false,
        "RLS must isolate User A's pets from User B"
      );

      // User B attempting to delete User A's pet must not remove it
      await svcB.deletePet(petIdA);
      const bundleAAfter = await svcARestored.loadUserBundle();
      assert.equal(
        bundleAAfter.pets.some((p) => p.id === petIdA),
        true,
        "User B must not be able to delete User A's pet"
      );

      // Clean remove by owner
      await svcARestored.deletePet(petIdA);
    } else {
      console.log(
        "NOTE: Supabase Auth & Session tests passed live; DB tables await running supabase/migrations/001_initial_schema.sql."
      );
    }

    // 8. Change password & re-login
    const pwRes = await svcARestored.changePassword({
      newPassword,
      confirmPassword: newPassword,
    });
    assert.equal(pwRes.ok, true);

    await svcARestored.logout();
    const afterLogout = await svcARestored.restoreSession();
    assert.equal(afterLogout.authenticated, false);

    const relogin = await svcARestored.login({ email: emailA, password: newPassword });
    assert.equal(relogin.authenticated, true);

    // 9. Account deletion confirmation check & actual deletion
    const badDel = await svcARestored.deleteAccount({ confirmText: "NO" });
    assert.equal(badDel.ok, false);

    const goodDel = await svcARestored.deleteAccount({ confirmText: "DELETE" });
    assert.equal(goodDel.ok, true);
    assert.equal(goodDel.deleted, true);
    userAId = null; // Already deleted

    const loginDeleted = await svcARestored.login({
      email: emailA,
      password: newPassword,
    });
    assert.equal(loginDeleted.ok, false);
  } finally {
    // Cleanup any remaining test accounts
    if (userAId) {
      await svcA._adminClient.auth.admin.deleteUser(userAId).catch(() => {});
    }
    if (userBId) {
      await svcA._adminClient.auth.admin.deleteUser(userBId).catch(() => {});
    }
    s1.cleanup();
    s2.cleanup();
  }
});
