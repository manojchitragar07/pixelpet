const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");

function loadDotEnv() {
  const envPath = path.join(PROJECT_ROOT, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").trim();
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
  const secretKey = (process.env.SUPABASE_SECRET_KEY || "").trim();
  const jwksUrl = (process.env.SUPABASE_JWKS_URL || "").trim();

  const missing = [];
  if (!url) missing.push("SUPABASE_URL");
  if (!publishableKey) missing.push("SUPABASE_PUBLISHABLE_KEY");

  return {
    configured: missing.length === 0,
    missing,
    url,
    publishableKey,
    secretKey,
    jwksUrl,
  };
}

module.exports = { getSupabaseConfig, loadDotEnv };
