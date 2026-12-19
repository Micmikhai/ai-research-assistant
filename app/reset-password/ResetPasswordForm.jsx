"use client";

import { useState } from "react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

/* ==========================================================================
   RESET PASSWORD FORM
   Reached only through a valid password-reset email link (the /auth/reset
   route exchanges its code and sets a session). Updates the password and
   sends the user into the workspace with a full page load.
   ========================================================================== */

function describeResetError(error) {
  const message = error?.message || "";

  if (/should be different from the old password/i.test(message)) {
    return "Choose a password that's different from your old one.";
  }

  if (/password should be at least|password is too short/i.test(message)) {
    return "Please use a password with at least 8 characters.";
  }

  if (/auth session missing|not authenticated|jwt expired/i.test(message)) {
    return "Your reset link has expired. Request a new one from the sign-in page.";
  }

  if (/rate limit|too many/i.test(message)) {
    return "Too many attempts. Wait a moment and try again.";
  }

  return message || "Couldn't update your password. Please try again.";
}

export default function ResetPasswordForm({ email }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) {
      return;
    }

    setError("");
    setNotice("");

    if (password.length < 8) {
      setError("Please use a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Those passwords don't match. Try typing them again.");
      return;
    }

    setBusy(true);

    try {
      const { error: updateError } =
        await getBrowserSupabaseClient().auth.updateUser({ password });

      if (updateError) {
        throw updateError;
      }

      setNotice("Password updated. Taking you to your workspace…");
      window.location.assign("/");
    } catch (caught) {
      setError(describeResetError(caught));
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="reset-heading">
      <div className="auth-brand">
        <span className="brand-avatar" aria-hidden="true">
          M
        </span>
        <div className="brand-copy">
          <p className="brand-name">Mira</p>
          <p className="brand-tagline">Your research partner</p>
        </div>
      </div>

      <div className="auth-heading">
        <p className="auth-kicker">Research, with receipts</p>
        <h1 className="auth-title" id="reset-heading">
          Choose a new password
        </h1>
        <p className="auth-copy">
          {email
            ? `Set a new password for ${email}.`
            : "Set a new password for your account."}
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label className="auth-label" htmlFor="reset-password">
            New password
          </label>
          <input
            id="reset-password"
            className="auth-input"
            type="password"
            name="new-password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            minLength={8}
            required
          />
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="reset-confirm">
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            className="auth-input"
            type="password"
            name="confirm-password"
            autoComplete="new-password"
            placeholder="Type it again"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={busy}
            minLength={8}
            required
          />
        </div>

        {error ? (
          <p className="auth-message is-error" role="alert">
            {error}
          </p>
        ) : null}

        {notice ? (
          <p className="auth-message is-notice" role="status">
            {notice}
          </p>
        ) : null}

        <button className="auth-submit" type="submit" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>

      <p className="auth-switch">
        <a className="auth-switch-button" href="/login">
          Back to sign in
        </a>
      </p>
    </section>
  );
}
