"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import DismissibleAlert from "../../components/dismissible-alert";
import { api } from "../../lib/api";
import EditorialDashboard from "../../components/editorial-dashboard";
import SiteFooter from "../../components/site-footer";

const authorNavigation = [
  ["overview", "Overview"],
  ["submit", "Submit paper"],
  ["submissions", "My submissions"],
  ["conferences", "Conferences"],
  ["profile", "Profile"],
  ["password", "Password"],
];

function AuthorIcon({ name }) {
  const paths = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
    submit: <><path d="M12 16V4M7.5 8.5 12 4l4.5 4.5" /><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></>,
    submissions: <><path d="M7 3.75h7l4.25 4.3v12.2H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" /><path d="M14 4v5h5M9 13h6M9 16.5h6" /></>,
    conferences: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M13 13h2M8 16.5h2" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-1.5a7 7 0 0 1 14 0V20z" /></>,
    password: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  };

  return <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">{paths[name]}</svg>;
}

export default function Dashboard() {
  const [me, setMe] = useState(), [papers, setPapers] = useState([]), [confs, setConfs] = useState([]), [periods, setPeriods] = useState([]), [msg, setMsg] = useState(""), [secret, setSecret] = useState("");
  const [msgType, setMsgType] = useState("success");
  const [accountSaving, setAccountSaving] = useState(false);
  const [authorSection, setAuthorSection] = useState("overview");
  const [authorNavigationOpen, setAuthorNavigationOpen] = useState(false);
  const authorMobileMenuButtonRef = useRef(null);

  useEffect(() => {
    if (!authorNavigationOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setAuthorNavigationOpen(false);
        authorMobileMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [authorNavigationOpen]);

  async function load() {
    try {
      const u = await api("auth/me");
      if ((u.access_profile || u.role) === "superadmin") { location.replace("/admin"); return; }
      setMe(u);
      const accessProfile = u.access_profile || u.role;
      const [paperList, conferenceList] = await Promise.all([api("papers"), api("conferences")]);
      setPapers(paperList);
      setConfs(conferenceList);
      if (accessProfile === "author" || ["editor", "executive_editor", "editor_in_chief"].includes(accessProfile)) {
        setPeriods(await api("submission-periods"));
      } else {
        setPeriods([]);
      }
    } catch { location.href = "/auth"; }
  }
  useEffect(() => { load(); }, []);
  async function act(path, body, method = "POST") {
    try {
      const d = await api(path, { method, body });
      setMsg(d?.email_sent === false ? `Saved. ${d.email_error}` : "Saved.");
      setMsgType(d?.email_sent === false ? "error" : "success");
      await load();
      return d;
    }
    catch (x) { setMsg(x.message); setMsgType("error"); }
  }
  const submit = (path, multipart) => async e => {
    e.preventDefault(); const f = e.target, data = new FormData(f);
    if (path === "papers" && !data.get("conference")) data.delete("conference");
    if (await act(path, multipart ? data : Object.fromEntries(data)) !== undefined) f.reset();
  };
  if (!me) return <main className="dashboard-page"><p className="eyebrow">Loading your workspace</p></main>;
  const accessRole = me.access_profile || me.role;
  if (["reviewer", "editor", "executive_editor", "editor_in_chief"].includes(accessRole)) {
    return <EditorialDashboard conferences={confs} me={me} onRefresh={load} papers={papers} periods={periods} />;
  }
  const staff = ["editor", "superadmin"].includes(accessRole);
  if (accessRole === "author") {
    const inReview = papers.filter((paper) => paper.status === "under_review").length;
    const needsRevision = papers.filter((paper) => paper.status === "revision").length;
    const accepted = papers.filter((paper) => paper.status === "accepted").length;
    const authorTitle = authorNavigation.find(([id]) => id === authorSection)?.[1] || "Overview";
    const authorInitials = me.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("");
    const renderOverview = () => (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Author workspace</p>
            <h1>Welcome back, {me.full_name.split(" ")[0]}.</h1>
            <p>Keep your research moving and follow every submission from one place.</p>
          </div>
          <button className="admin-primary-button" onClick={() => selectAuthorSection("submit")} type="button">
            <span aria-hidden="true">＋</span> Submit a paper
          </button>
        </div>
        <section className="author-dashboard-banner" aria-label="Author workspace introduction">
          <div className="author-banner-copy">
            <span className="author-banner-label">Research with impact</span>
            <h2>Your next discovery<br />starts here.</h2>
            <p>Share your work with a global community shaping the future of river science.</p>
            <button className="author-banner-link" onClick={() => selectAuthorSection("submit")} type="button">
              Start a submission <span aria-hidden="true">→</span>
            </button>
          </div>
          <div className="author-banner-aside" aria-hidden="true">
            <span className="author-banner-mark">RRI</span>
            <span>Independent thinking<br />for a water-secure world</span>
          </div>
        </section>
        <section className="author-stat-grid" aria-label="Submission overview">
          <article className="author-stat-card"><span className="author-stat-label">Total submissions</span><strong>{papers.length}</strong><span className="author-stat-detail">Your research in the system</span></article>
          <article className="author-stat-card"><span className="author-stat-label">In review</span><strong>{inReview}</strong><span className="author-stat-detail">Currently with reviewers</span></article>
          <article className="author-stat-card"><span className="author-stat-label">Needs attention</span><strong>{needsRevision}</strong><span className="author-stat-detail">Revision requested</span></article>
          <article className="author-stat-card"><span className="author-stat-label">Accepted</span><strong>{accepted}</strong><span className="author-stat-detail">Ready to make an impact</span></article>
        </section>
        <div className="author-overview-grid">
          <section className="admin-panel author-overview-panel">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">Your research</p><h2>Recent submissions</h2></div>
              <button className="admin-text-button" onClick={() => selectAuthorSection("submissions")} type="button">View all</button>
            </div>
            {papers.length ? (
              <div className="author-overview-papers">
                {papers.slice(0, 3).map((paper) => (
                  <button className="author-overview-paper" key={paper.id} onClick={() => selectAuthorSection("submissions")} type="button">
                    <span><strong>{paper.title}</strong><small>{confs.find((conference) => conference.id === paper.conference)?.title || "RRI conference"}</small></span>
                    <span className={`author-status author-status--${paper.status}`}>{paper.status.replace(/_/g, " ")}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="author-overview-empty"><p>You haven’t submitted a paper yet.</p><button className="admin-secondary-button" onClick={() => selectAuthorSection("submit")} type="button">Make your first submission</button></div>
            )}
          </section>
          <section className="admin-panel author-overview-panel author-overview-next">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">Upcoming opportunities</p><h2>Conferences</h2></div></div>
            {confs.slice(0, 2).map((conference) => (
              <div className="author-overview-conference" key={conference.id}>
                <span>{conference.start_date} · Deadline {conference.deadline}</span>
                <strong>{conference.title}</strong>
              </div>
            ))}
            {!confs.length && <p className="author-overview-empty-copy">Conference opportunities will appear here.</p>}
            <button className="admin-text-button" onClick={() => selectAuthorSection("conferences")} type="button">Explore conferences →</button>
          </section>
        </div>
      </>
    );
    const renderSubmit = () => (
      <>
        <div className="admin-page-heading">
          <div><p className="admin-eyebrow">Share your work</p><h1>Submit a paper</h1>          <p>Submit your manuscript during an open RRI submission period.</p></div>
        </div>
        <section className="author-submit-layout">
          <div className="card author-submit-card">
            <div className="author-section-heading"><div><p className="eyebrow">New submission</p><h2>Paper details</h2><p>Complete each field and upload your manuscript as a PDF.</p></div></div>
            <form onSubmit={submit("papers", true)}>
              <label>Submission period
                <select name="submission_period" required disabled={!periods.length} defaultValue="">
                  <option value="" disabled>{periods.length ? "Choose an open period" : "No submission periods are open"}</option>
                  {periods.map((period) => <option key={period.id} value={period.id}>{period.title}</option>)}
                </select>
              </label>
              <label>Related conference <span>Optional</span>
                <select name="conference" defaultValue="">
                  <option value="">Independent journal submission</option>
                  {confs.map((conference) => <option key={conference.id} value={conference.id}>{conference.title}</option>)}
                </select>
              </label>
              <label>Paper title<input name="title" placeholder="Enter the title of your research" required /></label>
              <label>Abstract<textarea name="abstract" placeholder="Briefly describe your research, approach and key findings" rows="5" required /></label>
              <label className="author-file-field">Paper file <span>PDF, up to 10 MB</span><input name="file" type="file" accept="application/pdf" required /></label>
              <button className="button button--dark" type="submit" disabled={!periods.length}>Submit for review <span aria-hidden="true">↗</span></button>
            </form>
          </div>
          <aside className="author-guidance-card">
            <span className="author-guidance-icon" aria-hidden="true">✦</span>
            <p className="eyebrow">A smooth submission</p><h2>Before you submit</h2>
            <ul><li>Choose an open submission period.</li><li>Make sure your abstract is clear and ready to share.</li><li>Upload your manuscript as a PDF under 10 MB.</li></ul>
            {!periods.length && <p className="author-period-empty">There are no open submission periods right now.</p>}
            <a className="text-link" href="/conferences">Explore conferences <span aria-hidden="true">→</span></a>
          </aside>
        </section>
      </>
    );
    const renderSubmissions = () => (
      <>
        <div className="admin-page-heading">
          <div><p className="admin-eyebrow">Your research</p><h1>My submissions</h1><p>Track manuscript status and respond to revision requests.</p></div>
          <span className="author-paper-count">{papers.length} {papers.length === 1 ? "paper" : "papers"}</span>
        </div>
        {!papers.length ? (
          <div className="author-empty-state">
            <span className="author-empty-mark" aria-hidden="true">↗</span>
            <h3>Your research journey starts here</h3><p>Submit your first paper to see its review progress and updates here.</p>
            <button className="button button--dark" onClick={() => selectAuthorSection("submit")} type="button">Submit a paper</button>
          </div>
        ) : (
          <div className="author-paper-list">
            {papers.map((paper) => {
              const conference = confs.find((item) => item.id === paper.conference);
              return (
                <article className="author-paper-card" key={paper.id}>
                  <div className="author-paper-main">
                    <div className="author-paper-meta"><span className={`author-status author-status--${paper.status}`}>{paper.status.replace(/_/g, " ")}</span>{conference && <span>{conference.title}</span>}{paper.submission_period_title && <span>{paper.submission_period_title}</span>}</div>
                    <h3>{paper.title}</h3><p className="author-paper-abstract">{paper.abstract}</p>
                    {paper.reviews?.length > 0 && <div className="author-review-notes"><strong>Editorial feedback</strong>{paper.reviews.map((review, index) => <p key={index}>{review.version_number && <span>Version {review.version_number} · </span>}{review.recommendation && <span>{review.recommendation.replace(/_/g, " ")}. </span>}{review.score != null && <span>Score: {review.score}. </span>}{review.comments || "Your review has been updated."}</p>)}</div>}
                    {paper.activity?.length > 0 && <div className="author-paper-history"><strong>Submission history</strong><ol>{paper.activity.map((event, index) => <li key={`${event.event_type}-${index}`}><span>{event.message}</span><time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time></li>)}</ol></div>}
                  </div>
                  <div className="author-paper-actions">
                    {paper.versions?.length > 0 ? paper.versions.map((version) => <a className="author-download-link" href={`/api/papers/${paper.id}/download?version=${version.number}`} key={version.number}>Download version {version.number} <span aria-hidden="true">↗</span></a>) : <a className="author-download-link" href={`/api/papers/${paper.id}/download`}>Download paper <span aria-hidden="true">↗</span></a>}
                    {paper.status === "revision" && <form onSubmit={submit(`papers/${paper.id}/revise`, true)}><label>Upload revised PDF<input name="file" type="file" accept="application/pdf" required /></label><button className="button button--dark" type="submit">Upload revision</button></form>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </>
    );
    const renderConferences = () => (
      <>
        <div className="admin-page-heading"><div><p className="admin-eyebrow">Connect and collaborate</p><h1>Conferences</h1><p>Find an event and connect with the river research community.</p></div></div>
        {confs.length ? (
          <div className="author-conference-list">
            {confs.map((conference) => (
              <article className="author-conference-card" key={conference.id}>
                <div><span className="author-conference-date">{conference.start_date} · Deadline {conference.deadline}</span><h3>{conference.title}</h3><p>{conference.venue}</p></div>
                <button className="button button--outline" onClick={() => act(`conferences/${conference.id}/join`, {})}>Register</button>
              </article>
            ))}
          </div>
        ) : <p className="author-empty-conferences">New conference opportunities will appear here.</p>}
      </>
    );
    async function saveAuthorProfile(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const fullName = String(new FormData(form).get("full_name") || "").trim();
      if (!fullName) {
        setMsg("Enter your full name.");
        setMsgType("error");
        return;
      }

      setAccountSaving(true);
      try {
        const updatedUser = await api("auth/profile", {
          method: "PATCH",
          body: { full_name: fullName },
        });
        setMe(updatedUser);
        setMsg("Profile updated.");
        setMsgType("success");
      } catch (error) {
        setMsg(error.message);
        setMsgType("error");
      } finally {
        setAccountSaving(false);
      }
    }

    async function changeAuthorPassword(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      if (values.get("new_password") !== values.get("confirm_password")) {
        setMsg("New password and confirmation do not match.");
        setMsgType("error");
        return;
      }

      setAccountSaving(true);
      try {
        await api("auth/password", {
          method: "POST",
          body: {
            current_password: values.get("current_password"),
            new_password: values.get("new_password"),
          },
        });
        form.reset();
        setMsg("Password updated.");
        setMsgType("success");
      } catch (error) {
        setMsg(error.message);
        setMsgType("error");
      } finally {
        setAccountSaving(false);
      }
    }

    const renderProfile = () => (
      <>
        <div className="admin-page-heading">
          <div><p className="admin-eyebrow">Account settings</p><h1>Profile</h1><p>Keep your personal details up to date.</p></div>
        </div>
        <div className="admin-profile-grid author-settings-single">
          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">Your account</p><h2>Personal information</h2></div>
            </div>
            <p className="admin-settings-description">Keep your display name up to date. Your sign-in email cannot be changed here.</p>
            <form className="admin-settings-form" onSubmit={saveAuthorProfile}>
              <label className="admin-settings-field">Full name
                <input autoComplete="name" defaultValue={me.full_name} maxLength="120" name="full_name" required />
              </label>
              <label className="admin-settings-field">Sign-in email
                <input autoComplete="email" readOnly type="email" value={me.email} />
              </label>
              <div className="admin-form-actions">
                <button className="admin-primary-button" disabled={accountSaving} type="submit">
                  {accountSaving ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </>
    );
    const renderPassword = () => (
      <>
        <div className="admin-page-heading">
          <div><p className="admin-eyebrow">Account settings</p><h1>Password</h1><p>Update the password you use to sign in to your account.</p></div>
        </div>
        <div className="admin-profile-grid author-settings-single">
          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">Sign-in credentials</p><h2>Change password</h2></div>
            </div>
            <p className="admin-settings-description">Confirm your current password before choosing a new one.</p>
            <form className="admin-settings-form" onSubmit={changeAuthorPassword}>
              <label className="admin-settings-field">Current password
                <input autoComplete="current-password" name="current_password" required type="password" />
              </label>
              <label className="admin-settings-field">New password
                <input aria-describedby="author-password-guidance" autoComplete="new-password" minLength="8" name="new_password" required type="password" />
              </label>
              <label className="admin-settings-field">Confirm new password
                <input aria-describedby="author-password-guidance" autoComplete="new-password" minLength="8" name="confirm_password" required type="password" />
              </label>
              <p className="admin-settings-help" id="author-password-guidance">
                Use at least 8 characters. Common, numeric-only, and personal-information-based passwords are not accepted.
              </p>
              <div className="admin-form-actions">
                <button className="admin-primary-button" disabled={accountSaving} type="submit">
                  {accountSaving ? "Updating…" : "Update password"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </>
    );
    const authorSections = {
      overview: renderOverview,
      submit: renderSubmit,
      submissions: renderSubmissions,
      conferences: renderConferences,
      profile: renderProfile,
      password: renderPassword,
    };

    function selectAuthorSection(section) {
      setAuthorSection(section);
      if (authorNavigationOpen) {
        setAuthorNavigationOpen(false);
        authorMobileMenuButtonRef.current?.focus();
      }
    }

    async function signOutAuthor() {
      try {
        await api("auth/me", { method: "DELETE" });
        location.replace("/auth");
      } catch (error) {
        setMsg(error.message);
        setMsgType("error");
      }
    }

    return (
      <div className="admin-shell author-shell">
        {authorNavigationOpen && (
          <button aria-label="Dismiss navigation overlay" className="admin-sidebar-backdrop" onClick={() => {
            setAuthorNavigationOpen(false);
            authorMobileMenuButtonRef.current?.focus();
          }} type="button" />
        )}
        <aside className={`admin-sidebar${authorNavigationOpen ? " is-open" : ""}`} id="author-sidebar">
          <a className="admin-brand" href="/">
            <Image src="/rri-logo.png" alt="" width={42} height={42} />
            <span><strong>River Research</strong><small>Author workspace</small></span>
          </a>
          <p className="admin-nav-label">Workspace</p>
          <nav aria-label="Author workspace" className="admin-nav">
            {authorNavigation.map(([id, label]) => (
              <button aria-current={authorSection === id ? "page" : undefined} className={authorSection === id ? "is-active" : ""} key={id} onClick={() => selectAuthorSection(id)} type="button">
                <AuthorIcon name={id} />{label}
                {id === "submissions" && needsRevision > 0 && <span className="admin-nav-count">{needsRevision}</span>}
              </button>
            ))}
          </nav>
          <div className="admin-sidebar-footer">
            <a href="/">← <span>View public site</span></a>
            <div className="admin-sidebar-user"><span className="admin-avatar">{authorInitials}</span><span><strong>{me.full_name}</strong><small>{me.role_name || "Author"}</small></span></div>
            <button className="admin-signout" onClick={signOutAuthor} type="button">Sign out <span aria-hidden="true">↗</span></button>
          </div>
        </aside>
        <div className="admin-main">
          <header className="admin-topbar">
            <div>
              <button aria-controls="author-sidebar" aria-expanded={authorNavigationOpen} aria-label={authorNavigationOpen ? "Close author navigation" : "Open author navigation"} className="admin-mobile-menu-toggle" onClick={() => setAuthorNavigationOpen((open) => !open)} ref={authorMobileMenuButtonRef} type="button">
                <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">{authorNavigationOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg>
              </button>
              <span>Author workspace</span><b>/</b><strong>{authorTitle}</strong>
            </div>
            <div className="admin-topbar-user"><span>{me.full_name}</span><span className="admin-avatar">{authorInitials}</span></div>
          </header>
          <main className="admin-content author-admin-content">
            {msg && <DismissibleAlert message={msg} onDismiss={() => setMsg("")} type={msgType} />}
            <div key={authorSection}>{authorSections[authorSection]?.() || renderOverview()}</div>
          </main>
          <SiteFooter />
        </div>
      </div>
    );
  }

  return <main className="dashboard-page">
    <div className="dashboard-heading">
      <div>
        <p className="eyebrow">Your River Research Institute workspace</p>
        <h1>{me.full_name}</h1>
        <span className="badge">{me.role_name || me.role}</span>
      </div>
      <button className="button button--outline" onClick={() => api("auth/me", { method: "DELETE" }).then(() => location.href = "/")}>Sign out</button>
    </div>
    {msg && <DismissibleAlert message={msg} onDismiss={() => setMsg("")} type={msgType} />}
    <div className="dashboard-grid">
    {!me.mfa_enabled && <div className="card dashboard-panel"><p className="eyebrow">Account security</p><h2>Two-step login</h2>
      {secret ? <form onSubmit={submit("auth/mfa")}><p>Add this key to your authenticator app: <b>{secret}</b></p><input name="code" placeholder="6-digit code" required /><button>Turn on</button></form>
        : <button onClick={async () => setSecret((await act("auth/mfa", {}))?.secret || "")}>Set up</button>}</div>}
    {accessRole === "author" && <div className="card dashboard-panel"><p className="eyebrow">Share your work</p><h2>Submit a paper</h2><form onSubmit={submit("papers", true)}>
      <select name="conference" required>{confs.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
      <input name="title" placeholder="Title" required /><textarea name="abstract" placeholder="Abstract" rows="5" required />
      <input name="file" type="file" accept="application/pdf" required /><button>Submit paper</button></form></div>}
    {staff && <div className="card dashboard-panel"><p className="eyebrow">For editors</p><h2>New conference</h2><form onSubmit={submit("conferences")}>
      <input name="title" placeholder="Title" required /><input name="theme" placeholder="Theme" /><input name="venue" placeholder="Venue" required />
      <label>Start date<input name="start_date" type="date" required /></label><label>Paper deadline<input name="deadline" type="date" required /></label><button>Create conference</button></form></div>}
    </div>
    {["participant", "author"].includes(accessRole) && <section className="dashboard-section"><div className="section-heading"><div><p className="eyebrow">Meet the community</p><h2>Register to attend</h2></div><a className="text-link" href="/conferences">Explore conferences <span aria-hidden="true">→</span></a></div><div className="dashboard-event-list">{confs.map(c => <div className="dashboard-event" key={c.id}><strong>{c.title}</strong><span>{c.venue} · {c.start_date}</span><button onClick={() => act(`conferences/${c.id}/join`, {})}>Register</button></div>)}</div></section>}
    <section className="dashboard-section">
    <div className="section-heading"><div><p className="eyebrow">Your submissions</p><h2>{accessRole === "participant" ? "Accepted papers" : "Papers"}</h2></div></div>
    {!papers.length && <p className="dashboard-empty">No papers yet. New submissions and reviews will appear here.</p>}
    <div className="list">{papers.map(p => <article className="card" key={p.id}>
      <span className="badge">{p.status.replace("_", " ")}</span><h3>{p.title}</h3>{p.author_name && <p>{p.author_name}</p>}<p>{p.abstract}</p>
      {accessRole !== "participant" && <a href={`/api/papers/${p.id}/download`}>Download PDF</a>}
      {p.reviews.map((r, i) => <p key={i} className="msg">{r.reviewer} Score: {r.score ?? "pending"}. {r.comments}</p>)}
      {staff && <><form onSubmit={submit(`papers/${p.id}/assign`)}><input name="email" type="email" placeholder="Reviewer email" required /><button>Assign reviewer</button></form>
        <form onSubmit={submit(`papers/${p.id}/decide`)}><select name="status"><option value="accepted">Accept</option><option value="revision">Ask for revision</option><option value="rejected">Reject</option></select><button>Save decision</button></form></>}
      {accessRole === "reviewer" && p.status === "under_review" && <form onSubmit={submit(`papers/${p.id}/review`)}><input name="score" type="number" min="1" max="10" placeholder="Score 1 to 10" required /><textarea name="comments" placeholder="Comments" required /><button>Send review</button></form>}
      {accessRole === "author" && p.status === "revision" && <form onSubmit={submit(`papers/${p.id}/revise`, true)}><input name="file" type="file" accept="application/pdf" required /><button>Upload revision</button></form>}
    </article>)}</div>
    </section>
  </main>;
}
