"use client";

import { useEffect, useState } from "react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

/* ==========================================================================
   LOGIN FORM
   Email + password, handled entirely by Supabase Auth. On success Supabase
   sets the session cookie, and a full page load takes the user into the app.
   Three modes share one card:
     signin  — email + password, with a resend link if the email is unconfirmed
     signup  — create an account; with email confirmation on, a link is sent
     reset   — request a password-reset email (always shown as "if an account
               exists", so it does not reveal which emails are registered)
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

  if (/you can only request this after|rate limit|too many/i.test(message)) {
    return "Too many attempts. Wait a moment and try again.";
  }

  if (/error sending|failed to send/i.test(message)) {
    return "We couldn't send the email right now. Please try again in a moment.";
  }

  if (/invalid email|unable to validate email/i.test(message)) {
    return "Please enter a valid email address.";
  }

  if (/signups not allowed/i.test(message)) {
    return "New sign-ups are turned off right now.";
  }

  return message || "Something went wrong. Please try again.";
}

function emailLinkRedirect() {
  return `${window.location.origin}/auth/callback`;
}

export default function LoginForm() {
  const [mode, setMode] = useState("signin"); // "signin" | "signup" | "reset"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [unconfirmedEmail, setUnconfirmedEmail] = useState("");

  const isSignIn = mode === "signin";
  const isSignUp = mode === "signup";
  const isReset = mode === "reset";

  // /auth/callback and /auth/reset send failed email links here.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get("error");

    if (!errorCode) {
      return;
    }

    setError(
      errorCode === "link_failed"
        ? "That email link is invalid or has expired. Try signing in, or request a new link."
        : "We couldn't complete that sign-in link. Please try again."
    );
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
    setUnconfirmedEmail("");
  }

  async function handleResend() {
    if (busy || !unconfirmedEmail) {
      return;
    }

    setError("");
    setNotice("");
    setBusy(true);

    try {
      const { error: resendError } = await getBrowserSupabaseClient().auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: { emailRedirectTo: emailLinkRedirect() }
      });

      if (resendError) {
        throw resendError;
      }

      setNotice("Confirmation email sent. Check your inbox and spam folder.");
    } catch (caught) {
      setError(describeAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (busy) {
      return;
    }

    setError("");
    setNotice("");
    setUnconfirmedEmail("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (!isReset && password.length < 8) {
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
            emailRedirectTo: emailLinkRedirect()
          }
        });

        if (signUpError) {
          throw signUpError;
        }

        // When email confirmation is on, there is no session yet.
        if (!data.session) {
          setNotice(
            "Account created. Check your email for a confirmation link (check spam too), then sign in."
          );
          setMode("signin");
          setPassword("");
          setBusy(false);
          return;
        }
      } else if (isReset) {
        const { error: resetError } =
          await supabase.auth.resetPasswordForEmail(trimmedEmail, {
            redirectTo: `${window.location.origin}/auth/reset`
          });

        if (resetError) {
          throw resetError;
        }

        setNotice(
          "If an account exists for that email, a reset link is on its way. Open it in this browser to choose a new password."
        );
        setBusy(false);
        return;
      } else {
        const { error: signInError } =
          await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password
          });

        if (signInError) {
          if (/email not confirmed/i.test(signInError.message || "")) {
            setUnconfirmedEmail(trimmedEmail);
          }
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

  const title = isReset
    ? "Reset your password"
    : isSignUp
      ? "Create your account"
      : "Welcome back";

  const copy = isReset
    ? "Enter your email and we'll send you a link to choose a new password."
    : isSignUp
      ? "Sign up to save your questions and pick up where you left off."
      : "Sign in to ask questions and revisit your saved research.";

  const submitLabel = busy
    ? isReset
      ? "Sending…"
      : isSignUp
        ? "Creating account…"
        : "Signing in…"
    : isReset
      ? "Send reset link"
      : isSignUp
        ? "Create account"
        : "Sign in";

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
          {title}
        </h1>
        <p className="auth-copy">{copy}</p>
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

        {!isReset ? (
          <>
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
                placeholder={
                  isSignUp ? "At least 8 characters" : "Your password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={busy}
                minLength={8}
                required
              />
            </div>

            {isSignIn ? (
              <p className="auth-forgot">
                <button
                  className="auth-switch-button"
                  type="button"
                  onClick={() => switchMode("reset")}
                  disabled={busy}
                >
                  Forgot password?
                </button>
              </p>
            ) : null}
          </>
        ) : null}

        {error ? (
          <p className="auth-message is-error" role="alert">
            {error}
          </p>
        ) : null}

        {unconfirmedEmail && isSignIn ? (
          <button
            className="auth-secondary"
            type="button"
            onClick={handleResend}
            disabled={busy}
          >
            Resend confirmation email
          </button>
        ) : null}

        {notice ? (
          <p className="auth-message is-notice" role="status">
            {notice}
          </p>
        ) : null}

        <button className="auth-submit" type="submit" disabled={busy}>
          {submitLabel}
        </button>
      </form>

      <p className="auth-switch">
        {isReset || isSignUp ? (
          <>
            Remembered your password?{" "}
            <button
              className="auth-switch-button"
              type="button"
              onClick={() => switchMode("signin")}
              disabled={busy}
            >
              Sign in
            </button>
          </>
        ) : (
          <>
            New to Mira?{" "}
            <button
              className="auth-switch-button"
              type="button"
              onClick={() => switchMode("signup")}
              disabled={busy}
            >
              Create one
            </button>
          </>
        )}
      </p>
    </section>
  );
}
