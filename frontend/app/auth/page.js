"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

function PasswordField({ label, name, autoComplete, ...inputProps }) {
  const [visible, setVisible] = useState(false);
  const inputId = `auth-${name}`;

  return (
    <label htmlFor={inputId}>
      {label}
      <span className="auth-password-field">
        <input
          {...inputProps}
          autoComplete={autoComplete}
          id={inputId}
          name={name}
          type={visible ? "text" : "password"}
        />
        <button
          aria-controls={inputId}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="auth-password-toggle"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          <svg
            aria-hidden="true"
            fill="none"
            focusable="false"
            height="20"
            viewBox="0 0 24 24"
            width="20"
          >
            <path
              d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
            {!visible && (
              <path d="m4 4 16 16" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
            )}
          </svg>
        </button>
      </span>
    </label>
  );
}

export default function Auth() {
  const [join, setJoin] = useState(false), [msg, setMsg] = useState("");
  const [mode, setMode] = useState("login");
  const [setupToken, setSetupToken] = useState({ uid: "", token: "" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const passwordMode = params.get("mode");
    if (passwordMode === "set-password" || passwordMode === "reset-password") {
      setMode(passwordMode);
      setSetupToken({ uid: params.get("uid") || "", token: params.get("token") || "" });
      window.history.replaceState(null, "", "/auth");
    }
  }, []);

  async function send(e) {
    e.preventDefault(); const body = Object.fromEntries(new FormData(e.target));
    try {
      const user = await api("auth/" + (join ? "register" : "login"), { method: "POST", body });
      if (join) { setJoin(false); setMsg("Account created. Sign in now."); }
      else location.href = (user.access_profile || user.role) === "superadmin" ? "/admin" : "/dashboard";
    } catch (x) { setMsg(x.message); }
  }

  async function setPassword(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    if (body.new_password !== body.confirm_password) {
      setMsg("The passwords do not match.");
      return;
    }
    try {
      const result = await api("auth/set-password", {
        method: "POST",
        body: { ...setupToken, new_password: body.new_password },
      });
      setMode("login");
      setMsg(result.detail);
    } catch (x) { setMsg(x.message); }
  }

  const resettingPassword = mode === "reset-password";
  const settingPassword = mode === "set-password" || resettingPassword;
  return (
    <main className="auth-page">
      <section className="auth-visual">
        <div className="auth-visual-content">
          <p className="eyebrow eyebrow--light">River Research Institute</p>
          <h2>Good science travels further together.</h2>
          <p>
            Join a community sharing ideas and building a more resilient
            future for rivers and the people who depend on them.
          </p>
          <a className="text-link text-link--light" href="/about">
            Get to know RRI <span aria-hidden="true">↗</span>
          </a>
        </div>
        <span className="auth-visual-caption">Independent thinking for a water-secure world</span>
      </section>
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <p className="eyebrow">{settingPassword ? "Secure your account" : join ? "Be part of the conversation" : "Welcome back"}</p>
          <h1>{resettingPassword ? "Reset your password" : settingPassword ? "Set your password" : join ? "Create your account" : "Sign in to your workspace"}</h1>
          <p className="auth-intro">
            {resettingPassword
              ? "Choose a strong, unique password to secure your RRI workspace account."
              : settingPassword
              ? "Choose a strong, unique password to activate your RRI workspace account."
              : join
              ? "Create an account to share research and take part in the community."
              : "Continue to your research and conference workspace."}
          </p>
          {msg && <p className="msg" role="status">{msg}</p>}
          {settingPassword ? (
            <form className="auth-form" onSubmit={setPassword} key="set-password">
              <PasswordField
                autoComplete="new-password"
                label="New password"
                minLength={8}
                name="new_password"
                required
              />
              <PasswordField
                autoComplete="new-password"
                label="Confirm new password"
                minLength={8}
                name="confirm_password"
                required
              />
              <button className="button button--dark" type="submit">
                {resettingPassword ? "Update password" : "Set password"} <span aria-hidden="true">↗</span>
              </button>
            </form>
          ) : (
          <form className="auth-form" onSubmit={send} key={String(join)}>
            {join && (
              <>
                <label>
                  Full name
                  <input name="full_name" autoComplete="name" placeholder="Your name" required />
                </label>
                <label>
                  I’m joining as
                  <select name="role">
                    <option value="author">Author</option>
                    <option value="participant">Participant</option>
                  </select>
                </label>
              </>
            )}
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
            </label>
            <PasswordField
              autoComplete={join ? "new-password" : "current-password"}
              label="Password"
              minLength={join ? 8 : undefined}
              name="password"
              placeholder={join ? "At least 8 characters" : "Enter your password"}
              required
            />
            {/* {!join && (
              <label>
                Authenticator code <span className="optional-label">Optional</span>
                <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" />
              </label>
            )} */}
            <button className="button button--dark" type="submit">
              {join ? "Create account" : "Sign in"} <span aria-hidden="true">↗</span>
            </button>
          </form>
          )}
          {!settingPassword && <p className="auth-switch">
              {join ? "Already have an account?" : "New to the community?"}
              <button
                className="link-button"
                type="button"
                onClick={() => { setJoin(!join); setMsg(""); }}
              >
                {join ? "Sign in" : "Create an account"}
              </button>
            </p>}
          <a className="auth-home-link" href="/">← Back to the homepage</a>
        </div>
      </section>
    </main>
  );
}
