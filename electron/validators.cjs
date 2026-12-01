const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateEmail(email) {
  const clean = String(email || "").trim().toLowerCase();
  if (!clean) return { ok: false, error: "Email address is required." };
  if (!EMAIL_RE.test(clean)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  return { ok: true, value: clean };
}

function validatePasswordStrength(password) {
  const raw = String(password || "");
  if (raw.length < 8) {
    return {
      ok: false,
      error: "Password must be at least 8 characters long.",
    };
  }
  if (!/[A-Za-z]/.test(raw) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(raw)) {
    return {
      ok: false,
      error: "Password must include letters and at least one number or symbol.",
    };
  }
  return { ok: true, value: raw };
}

function validateFullName(fullName) {
  const clean = String(fullName || "").trim();
  if (clean.length < 2) {
    return { ok: false, error: "Full name must be at least 2 characters." };
  }
  if (clean.length > 80) {
    return { ok: false, error: "Full name must be 80 characters or fewer." };
  }
  return { ok: true, value: clean };
}

function validateRegistration({ fullName, email, password, confirmPassword }) {
  const nameRes = validateFullName(fullName);
  if (!nameRes.ok) return nameRes;

  const emailRes = validateEmail(email);
  if (!emailRes.ok) return emailRes;

  const passRes = validatePasswordStrength(password);
  if (!passRes.ok) return passRes;

  if (password !== confirmPassword) {
    return { ok: false, error: "Passwords do not match." };
  }

  return {
    ok: true,
    value: {
      fullName: nameRes.value,
      email: emailRes.value,
      password: passRes.value,
    },
  };
}

module.exports = {
  validateEmail,
  validatePasswordStrength,
  validateFullName,
  validateRegistration,
};
