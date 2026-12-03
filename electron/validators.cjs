function validateName(name) {
  const clean = String(name || "").trim();
  if (!clean) {
    return { ok: false, error: "Please enter your name to continue." };
  }
  if (clean.length > 80) {
    return { ok: false, error: "Name must be 80 characters or fewer." };
  }
  return { ok: true, value: clean };
}

module.exports = {
  validateName,
};
