"use client";

import { useState } from "react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

/* ==========================================================================
   LOGIN FORM
   Email + password, handled entirely by Supabase Auth. On success Supabase
   sets the session cookie, and a full page load takes the user into the app.
   ========================================================================== */

function describeAuthError(error) {
  const message = error?.message || "";

  if (/invalid login credentials/i.test(message)) {
    return "That email and password don't match. Please try again.";
  }

  if (/email not confirmed/i.test(message)) {
    return "Please confirm your email first. Check your inbox for the link.";
  }

  if (/already registered|already been registered/i.test(message)) {
    return "An account with this email already exists. Sign in instead.";
  }

  if (/password should be at least/i.test(message)) {
    return "Please use a longer password (at least 8 characters).";
  }

  if (/rate limit|too many/i.test(message)) {
    return "Too many attempts. Wait a moment and try again.";
  }

  if (/invalid email|unable to validate email/i.test(message)) {
    return "Please enter a valid email address.";
  }

  if (/signups not allowed/i.test(message)) {
    return "New sign-ups are turned off right now.";
  }

  return message || "Something went wrong. Please try again.";
}

export default function LoginForm() {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isSignUp = mode === "signup";

  function switchMode() {
    setMode(isSignUp ? "signin" : "signup");
    setError("");
    setNotice("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) {
      return;
    }

    setError("");
    setNotice("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (password.length < 8) {
      setError("Please use a password with at least 8 characters.");
      return;
    }

    setBusy(true);

    try {
      const supabase = getBrowserSupabaseClient();

      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`
          }
        });

        if (signUpError) {
          throw signUpError;
        }

        // When email confirmation is on, there is no session yet.
        if (!data.session) {
          setNotice(
            "Account created. Check your email for a confirmation link, then sign in."
          );
          setMode("signin");
          setPassword("");
          return;
        }
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password
          });

        if (signInError) {
          throw signInError;
        }
      }

      // Full navigation so the server sees the fresh session cookies.
      window.location.assign("/");
    } catch (caught) {
      setError(describeAuthError(caught));
      setBusy(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-heading">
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
        <h1 className="auth-title" id="auth-heading">
          {isSignUp ? "Create your account" : "Welcome back"}
        </h1>
        <p className="auth-copy">
          {isSignUp
            ? "Sign up to save your questions and pick up where you left off."
            : "Sign in to ask questions and revisit your saved research."}
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-field">
          <label className="auth-label" htmlFor="auth-email">
            Email
          </label>
          <input
            id="auth-email"
            className="auth-input"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
            required
          />
        </div>

        <div className="auth-field">
          <label className="auth-label" htmlFor="auth-password">
            Password
          </label>
          <input
            id="auth-password"
            className="auth-input"
            type="password"
            name="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            placeholder={isSignUp ? "At least 8 characters" : "Your password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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
          {busy
            ? isSignUp
              ? "Creating account…"
              : "Signing in…"
            : isSignUp
              ? "Create account"
              : "Sign in"}
        </button>
      </form>

      <p className="auth-switch">
        {isSignUp ? "Already have an account?" : "New to Mira?"}{" "}
        <button
          className="auth-switch-button"
          type="button"
          onClick={switchMode}
          disabled={busy}
        >
          {isSignUp ? "Sign in" : "Create one"}
        </button>
      </p>
    </section>
  );
}
