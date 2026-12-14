"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import DismissibleAlert from "./dismissible-alert";
import ManuscriptPdfReader from "./manuscript-pdf-reader";
import SiteFooter from "./site-footer";
import { api } from "../lib/api";

const roleDetails = {
  reviewer: {
    title: "Reviewer",
    description: "Your expertise helps shape rigorous, trustworthy research.",
    welcome: "Thoughtful reviews move research forward.",
    welcomeCopy: "Review assigned manuscripts, share constructive feedback, and help strengthen river science.",
  },
  editor: {
    title: "Editor",
    description: "Guide manuscripts through a fair and timely review process.",
    welcome: "Good research deserves a thoughtful process.",
    welcomeCopy: "Coordinate peer review and make clear, evidence-led editorial decisions.",
  },
  executive_editor: {
    title: "Executive Editor",
    description: "Keep editorial decisions consistent, timely, and transparent.",
    welcome: "Help great research reach the right audience.",
    welcomeCopy: "Oversee the manuscript pipeline and keep peer review moving smoothly.",
  },
  editor_in_chief: {
    title: "Editor-in-Chief",
    description: "Lead a rigorous and impactful research publication.",
    welcome: "Set a high standard for research and review.",
    welcomeCopy: "Oversee editorial decisions and support a trusted, international research community.",
  },
};

const editorialRoles = ["editor", "executive_editor", "editor_in_chief"];
const decisions = ["accepted", "revision", "rejected"];

function EditorialIcon({ name }) {
  const paths = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
    manuscripts: <><path d="M7 3.75h7l4.25 4.3v12.2H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" /><path d="M14 4v5h5M9 13h6M9 16.5h6" /></>,
    periods: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M13 13h2M8 16.5h2" /></>,
    conferences: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M13 13h2M8 16.5h2" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-1.5a7 7 0 0 1 14 0V20z" /></>,
    password: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  };

  return <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">{paths[name]}</svg>;
}

function statusLabel(status) {
  return status.replace(/_/g, " ");
}

export default function EditorialDashboard({ me, papers, conferences, periods, onRefresh }) {
  const accessProfile = me.access_profile || me.role;
  const isReviewer = accessProfile === "reviewer";
  const isEditorial = editorialRoles.includes(accessProfile);
  const details = roleDetails[accessProfile];
  const displayRole = me.role_name || details.title;
  const navigation = [
    ["overview", "Overview", "overview"],
    ["manuscripts", isReviewer ? "My assignments" : "Manuscripts", "manuscripts"],
    ...(isEditorial ? [["periods", "Submission periods", "periods"]] : []),
    ["conferences", "Conferences", "conferences"],
    ["profile", "Profile", "profile"],
    ["password", "Password", "password"],
  ];
  const [activeSection, setActiveSection] = useState("overview");
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conferenceFormOpen, setConferenceFormOpen] = useState(false);
  const [periodFormOpen, setPeriodFormOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const mobileMenuButtonRef = useRef(null);

  useEffect(() => {
    if (!navigationOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        mobileMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [navigationOpen]);

  const initials = me.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("");
  const submittedCount = papers.filter((paper) => paper.status === "submitted").length;
  const inReviewCount = papers.filter((paper) => paper.status === "under_review").length;
  const awaitingDecisionCount = papers.filter((paper) => paper.status === "revision").length;
  const pendingReviewCount = papers.filter(
    (paper) => paper.status === "under_review" && paper.reviews?.some((review) => !review.submitted_at),
  ).length;
  const reviewedCount = papers.filter((paper) => paper.reviews?.some((review) => review.submitted_at)).length;
  const pageTitle = navigation.find(([id]) => id === activeSection)?.[1] || "Overview";
  const conferenceTitle = (paper) => conferences.find(
    (conference) => String(conference.id) === String(paper.conference),
  )?.title || "RRI Journal";

  async function mutate(request, successMessage) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await request();
      await onRefresh();
      setNotice(successMessage);
      if (result?.email_sent === false) setError(result.email_error);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function selectSection(id) {
    setActiveSection(id);
    setError("");
    setNotice("");
    if (navigationOpen) {
      setNavigationOpen(false);
      mobileMenuButtonRef.current?.focus();
    }
  }

  async function signOut() {
    setError("");
    try {
      await api("auth/me", { method: "DELETE" });
      location.replace("/auth");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function reviewPaper(event, paper) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const saved = await mutate(
      () => api(`papers/${paper.id}/review`, {
        method: "POST",
        body: {
          version_number: values.get("version_number"),
          score: values.get("score"),
          recommendation: values.get("recommendation"),
          comments: values.get("comments"),
        },
      }),
      "Review submitted.",
    );
    if (saved) form.reset();
  }

  async function assignReviewer(event, paper) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const assigned = await mutate(
      () => api(`papers/${paper.id}/assign`, {
        method: "POST",
        body: {
          email: values.get("email"),
          version_number: values.get("version_number"),
          due_at: values.get("due_at") || null,
        },
      }),
      "Reviewer assigned.",
    );
    if (assigned) form.reset();
  }

  async function decidePaper(event, paper) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const decided = await mutate(
      () => api(`papers/${paper.id}/decide`, {
        method: "POST",
        body: { status: values.get("status"), decision_comments: values.get("decision_comments") },
      }),
      "Editorial decision saved.",
    );
    if (decided) form.reset();
  }

  async function createConference(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const created = await mutate(
      () => api("conferences", { method: "POST", body }),
      "Conference created.",
    );
    if (created) {
      form.reset();
      setConferenceFormOpen(false);
    }

    async function createSubmissionPeriod(event) {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      const body = Object.fromEntries(values);
      body.is_active = values.get("is_active") === "on";
      const created = await mutate(
        () => api("submission-periods", { method: "POST", body }),
        "Submission period created.",
      );
      if (created) {
        form.reset();
        setPeriodFormOpen(false);
      }
    }

    async function toggleSubmissionPeriod(period) {
      await mutate(
        () => api(`submission-periods/${period.id}`, {
          method: "PATCH",
          body: { is_active: !period.is_active },
        }),
        period.is_active ? "Submission period deactivated." : "Submission period activated.",
      );
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fullName = String(new FormData(form).get("full_name") || "").trim();
    if (!fullName) {
      setError("Enter your full name.");
      return;
    }
    await mutate(
      () => api("auth/profile", { method: "PATCH", body: { full_name: fullName } }),
      "Profile updated.",
    );
  }

  async function changePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (values.get("new_password") !== values.get("confirm_password")) {
      setError("New password and confirmation do not match.");
      setNotice("");
      return;
    }
    const changed = await mutate(
      () => api("auth/password", {
        method: "POST",
        body: {
          current_password: values.get("current_password"),
          new_password: values.get("new_password"),
        },
      }),
      "Password updated.",
    );
    if (changed) form.reset();
  }

  function renderOverview() {
    const stats = isReviewer
      ? [
          ["Assigned manuscripts", papers.length, "Across your review queue"],
          ["Awaiting your review", pendingReviewCount, "Ready for your assessment"],
          ["Reviews completed", reviewedCount, "Submitted recommendations"],
          ["Conferences", conferences.length, "Research community events"],
        ]
      : [
          ["All manuscripts", papers.length, "Across the editorial pipeline"],
          ["New submissions", submittedCount, "Awaiting editorial attention"],
          ["In peer review", inReviewCount, "With assigned reviewers"],
          ["Needs a decision", awaitingDecisionCount, "Revision or follow-up needed"],
        ];
    const recentPapers = papers.slice(0, 4);

    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">RRI Journal · {displayRole} workspace</p>
            <h1>Welcome back, {me.full_name.split(" ")[0]}.</h1>
            <p>{details.description}</p>
          </div>
          <button className="admin-primary-button" onClick={() => selectSection("manuscripts")} type="button">
            {isReviewer ? "Open my assignments" : "Open manuscripts"} <span aria-hidden="true">→</span>
          </button>
        </div>
        <section className="editorial-welcome-banner">
          <div>
            <span className="editorial-banner-label">River Research Institute</span>
            <h2>{details.welcome}</h2>
            <p>{details.welcomeCopy}</p>
            <button className="editorial-banner-link" onClick={() => selectSection("manuscripts")} type="button">
              {isReviewer ? "Review assignments" : "Manage manuscripts"} <span aria-hidden="true">→</span>
            </button>
          </div>
          <div className="editorial-banner-mark" aria-hidden="true"><span>RRI</span><small>Research<br />with purpose</small></div>
        </section>
        <div className="admin-stat-grid editorial-stat-grid">
          {stats.map(([label, value, detail], index) => (
            <article className="admin-stat-card" key={label}>
              <div className="admin-stat-icon"><EditorialIcon name={index === 3 ? "conferences" : "manuscripts"} /></div>
              <p>{label}</p><strong>{value}</strong><span>{detail}</span>
            </article>
          ))}
        </div>
        <div className="editorial-overview-grid">
          <section className="admin-panel editorial-overview-panel">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">{isReviewer ? "Your queue" : "Editorial workflow"}</p><h2>{isReviewer ? "Recent assignments" : "Recent manuscripts"}</h2></div>
              <button className="admin-text-button" onClick={() => selectSection("manuscripts")} type="button">View all →</button>
            </div>
            {recentPapers.length ? (
              <div className="editorial-recent-list">
                {recentPapers.map((paper) => (
                  <button className="editorial-recent-item" key={paper.id} onClick={() => selectSection("manuscripts")} type="button">
                    <span><strong>{paper.title}</strong><small>{paper.author_name || (isReviewer ? "Anonymous manuscript" : "Author")} · {conferenceTitle(paper)}</small></span>
                    <span className={`admin-status admin-status--${paper.status}`}>{statusLabel(paper.status)}</span>
                  </button>
                ))}
              </div>
            ) : <p className="admin-empty">{isReviewer ? "New review assignments will appear here." : "Manuscripts will appear here as authors submit their work."}</p>}
          </section>
          <section className="admin-panel editorial-overview-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">On the calendar</p><h2>Upcoming conferences</h2></div></div>
            {conferences.slice(0, 3).map((conference) => (
              <div className="editorial-upcoming-item" key={conference.id}>
                <span>{conference.start_date} · Deadline {conference.deadline}</span>
                <strong>{conference.title}</strong>
                <small>{conference.venue}</small>
              </div>
            ))}
            {!conferences.length && <p className="admin-empty">Conference dates will appear here.</p>}
            <button className="admin-text-button" onClick={() => selectSection("conferences")} type="button">Explore conferences →</button>
          </section>
        </div>
      </>
    );
  }

  function renderManuscripts() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">{isReviewer ? "Peer review" : "Editorial operations"}</p>
            <h1>{isReviewer ? "My assignments" : "Manuscripts"}</h1>
            <p>{isReviewer ? "Review the assigned manuscript version, meet its deadline, and send your recommendation to the editorial team." : "Coordinate peer review, track every version, and record editorial decisions."}</p>
          </div>
        </div>
        {papers.length ? (
          <div className="editorial-manuscript-list">
            {papers.map((paper) => (
              <article className="admin-panel editorial-manuscript-card" key={paper.id}>
                <div className="editorial-manuscript-heading">
                  <div>
                    <div className="editorial-manuscript-meta">
                      <span className={`admin-status admin-status--${paper.status}`}>{statusLabel(paper.status)}</span>
                      <span>{conferenceTitle(paper)}</span>
                      {paper.submission_period_title && <span>{paper.submission_period_title}</span>}
                    </div>
                    <h2>{paper.title}</h2>
                    <p>{paper.author_name || (isReviewer ? "Author details hidden for peer review" : "Author")}</p>
                  </div>
                  <div className="editorial-manuscript-tools">
                    <ManuscriptPdfReader paper={paper} />
                    {paper.versions?.length > 0
                      ? <a className="admin-secondary-button" href={`/api/papers/${paper.id}/download?version=${paper.versions[paper.versions.length - 1].number}`}>Download latest PDF</a>
                      : <a className="admin-secondary-button" href={`/api/papers/${paper.id}/download`}>Download PDF</a>}
                  </div>
                </div>
                <p className="editorial-abstract">{paper.abstract}</p>
                {paper.activity?.length > 0 && (
                  <div className="editorial-history-list">
                    <strong>Submission updates</strong>
                    {paper.activity.map((event, index) => (
                      <p key={`${event.event_type}-${index}`}>
                        <span>{event.message}</span>
                        <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>
                      </p>
                    ))}
                  </div>
                )}
                {paper.versions?.length > 0 && (
                  <div className="editorial-version-list">
                    <strong>Manuscript versions</strong>
                    {paper.versions.map((version) => (
                      <a href={`/api/papers/${paper.id}/download?version=${version.number}`} key={version.number}>
                        Version {version.number} · {new Date(version.submitted_at).toLocaleDateString()}
                      </a>
                    ))}
                  </div>
                )}
                {paper.reviews?.length > 0 && (
                  <div className="editorial-review-summary">
                    <strong>{isReviewer ? "Your submitted review" : "Review activity"}</strong>
                    {paper.reviews.map((review, index) => (
                      <p key={index}>
                        {review.reviewer ? `${review.reviewer} · ` : ""}
                        {review.version_number ? `Version ${review.version_number} · ` : ""}
                        {review.submitted_at
                          ? `${review.recommendation?.replace(/_/g, " ") || "Review submitted"} · Score ${review.score}. ${review.comments}`
                          : `Review pending${review.due_at ? ` · Due ${new Date(review.due_at).toLocaleString()}` : ""}.`}
                      </p>
                    ))}
                  </div>
                )}
                {isReviewer && paper.status === "under_review" && paper.reviews?.filter((review) => !review.submitted_at).map((review, index) => (
                  <form className="editorial-action-form editorial-review-form" key={`${paper.id}-${review.version_number ?? "legacy"}-${index}`} onSubmit={(event) => reviewPaper(event, paper)}>
                    <strong>Review version {review.version_number || 1}{review.due_at ? ` · Due ${new Date(review.due_at).toLocaleString()}` : ""}</strong>
                    {review.version_number && <input name="version_number" type="hidden" value={review.version_number} />}
                    <label>Recommendation
                      <select defaultValue="" name="recommendation" required>
                        <option disabled value="">Choose a recommendation</option>
                        <option value="accept">Accept</option>
                        <option value="minor_revision">Minor revision</option>
                        <option value="major_revision">Major revision</option>
                        <option value="reject">Reject</option>
                      </select>
                    </label>
                    <label>Recommendation score
                      <input max="10" min="1" name="score" placeholder="1 to 10" required type="number" />
                    </label>
                    <label>Reviewer comments
                      <textarea name="comments" placeholder="Share your assessment and constructive feedback" required rows="4" />
                    </label>
                    <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Submitting…" : "Submit review"}</button>
                  </form>
                ))}
                {isEditorial && !["accepted", "rejected"].includes(paper.status) && (
                  <div className="editorial-editor-actions">
                    <form className="editorial-action-form editorial-assign-form" onSubmit={(event) => assignReviewer(event, paper)}>
                      <label>Assign reviewer by email<input autoComplete="email" name="email" placeholder="reviewer@example.org" required type="email" /></label>
                      <label>Manuscript version
                        <select defaultValue={paper.versions?.[paper.versions.length - 1]?.number || ""} name="version_number">
                          {!paper.versions?.length && <option value="">Legacy version</option>}
                          {paper.versions?.map((version) => <option key={version.number} value={version.number}>Version {version.number}</option>)}
                        </select>
                      </label>
                      <label>Review deadline<input name="due_at" type="datetime-local" /></label>
                      <button className="admin-secondary-button" disabled={saving} type="submit">Assign reviewer</button>
                    </form>
                    <form className="editorial-action-form editorial-decision-form" onSubmit={(event) => decidePaper(event, paper)}>
                      <label>Editorial decision
                        <select defaultValue="" name="status" required>
                          <option disabled value="">Choose a decision</option>
                          {decisions.map((decision) => <option key={decision} value={decision}>{statusLabel(decision)}</option>)}
                        </select>
                      </label>
                      <label>Message to author<textarea name="decision_comments" placeholder="Share the editorial decision and any next steps" rows="3" /></label>
                      <button className="admin-primary-button" disabled={saving} type="submit">Save decision</button>
                    </form>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="editorial-empty-state">
            <span aria-hidden="true"><EditorialIcon name="manuscripts" /></span>
            <h2>{isReviewer ? "No assignments yet" : "No manuscripts yet"}</h2>
            <p>{isReviewer ? "When an editor assigns a paper to you, it will appear here." : "New submissions will appear here for editorial review."}</p>
          </div>
        )}
      </>
    );
  }

  function renderSubmissionPeriods() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Editorial operations</p>
            <h1>Submission periods</h1>
            <p>Open and manage the calls that authors can submit to.</p>
          </div>
          <button className="admin-primary-button" onClick={() => setPeriodFormOpen((open) => !open)} type="button">
            <span aria-hidden="true">＋</span> Create period
          </button>
        </div>
        {periodFormOpen && (
          <form className="admin-panel admin-conference-form" onSubmit={createSubmissionPeriod}>
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">New call for papers</p><h2>Create a submission period</h2></div>
              <button aria-label="Close submission period form" className="admin-icon-button" onClick={() => setPeriodFormOpen(false)} type="button">×</button>
            </div>
            <div className="admin-form-grid">
              <label>Period title<input maxLength="200" name="title" placeholder="e.g. 2027 River Research Call" required /></label>
              <label>Opens at<input name="opens_at" required type="datetime-local" /></label>
              <label>Closes at<input name="closes_at" required type="datetime-local" /></label>
              <label className="admin-period-description">Description<textarea name="description" rows="3" /></label>
              <label className="admin-period-active"><input defaultChecked name="is_active" type="checkbox" /> Accept submissions when this period opens</label>
            </div>
            <div className="admin-form-actions"><button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Creating…" : "Create period"}</button></div>
          </form>
        )}
        {periods.length ? (
          <div className="editorial-conference-grid editorial-period-grid">
            {periods.map((period) => (
              <article className="admin-panel editorial-conference-card" key={period.id}>
                <span className={`admin-status admin-status--${period.is_open ? "accepted" : period.is_active ? "submitted" : "rejected"}`}>
                  {period.is_open ? "Open for submissions" : period.is_active ? "Scheduled or closed" : "Inactive"}
                </span>
                <h2>{period.title}</h2>
                <p>{period.description || "No additional submission guidance provided."}</p>
                <span className="editorial-conference-date">
                  {new Date(period.opens_at).toLocaleString()} – {new Date(period.closes_at).toLocaleString()}
                </span>
                <button className="admin-secondary-button" disabled={saving} onClick={() => toggleSubmissionPeriod(period)} type="button">
                  {period.is_active ? "Deactivate period" : "Activate period"}
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="editorial-empty-state">
            <h2>No submission periods yet</h2>
            <p>Create a submission period before inviting authors to submit manuscripts.</p>
          </div>
        )}
      </>
    );
  }

  function renderConferences() {
    return (
      <>
        <div className="admin-page-heading">
          <div><p className="admin-eyebrow">Research community</p><h1>Conferences</h1><p>Keep up with opportunities and events across river research.</p></div>
          {isEditorial && <button className="admin-primary-button" onClick={() => setConferenceFormOpen((open) => !open)} type="button"><span aria-hidden="true">＋</span> Create conference</button>}
        </div>
        {isEditorial && conferenceFormOpen && (
          <form className="admin-panel admin-conference-form" onSubmit={createConference}>
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">New event</p><h2>Create a conference</h2></div><button aria-label="Close conference form" className="admin-icon-button" onClick={() => setConferenceFormOpen(false)} type="button">×</button></div>
            <div className="admin-form-grid">
              <label>Conference title<input maxLength="200" name="title" required /></label>
              <label>Theme<input name="theme" /></label>
              <label>Venue<input maxLength="200" name="venue" required /></label>
              <label>Start date<input name="start_date" required type="date" /></label>
              <label>Submission deadline<input name="deadline" required type="date" /></label>
            </div>
            <div className="admin-form-actions"><button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Creating…" : "Create conference"}</button></div>
          </form>
        )}
        {conferences.length ? (
          <div className="editorial-conference-grid">
            {conferences.map((conference) => (
              <article className="admin-panel editorial-conference-card" key={conference.id}>
                <span className="editorial-conference-date">{conference.start_date} · Deadline {conference.deadline}</span>
                <h2>{conference.title}</h2><p>{conference.theme || conference.venue}</p>
                <span className="editorial-conference-venue">{conference.venue}</span>
              </article>
            ))}
          </div>
        ) : <div className="editorial-empty-state"><h2>No conferences listed</h2><p>Upcoming research events will appear here.</p></div>}
      </>
    );
  }

  function renderProfile() {
    return (
      <>
        <div className="admin-page-heading"><div><p className="admin-eyebrow">Account settings</p><h1>Profile</h1><p>Keep your personal details up to date.</p></div></div>
        <div className="admin-profile-grid author-settings-single">
          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">Your account</p><h2>Personal information</h2></div></div>
            <p className="admin-settings-description">Your sign-in email cannot be changed here.</p>
            <form className="admin-settings-form" onSubmit={saveProfile}>
              <label className="admin-settings-field">Full name<input autoComplete="name" defaultValue={me.full_name} maxLength="120" name="full_name" required /></label>
              <label className="admin-settings-field">Sign-in email<input autoComplete="email" readOnly type="email" value={me.email} /></label>
              <div className="admin-form-actions"><button className="admin-primary-button" disabled={saving} type="submit">Save profile</button></div>
            </form>
          </section>
        </div>
      </>
    );
  }

  function renderPassword() {
    return (
      <>
        <div className="admin-page-heading"><div><p className="admin-eyebrow">Account settings</p><h1>Password</h1><p>Change the password you use to sign in.</p></div></div>
        <div className="admin-profile-grid author-settings-single">
          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">Sign-in credentials</p><h2>Change password</h2></div></div>
            <p className="admin-settings-description">Confirm your current password before choosing a new one.</p>
            <form className="admin-settings-form" onSubmit={changePassword}>
              <label className="admin-settings-field">Current password<input autoComplete="current-password" name="current_password" required type="password" /></label>
              <label className="admin-settings-field">New password<input aria-describedby="editorial-password-guidance" autoComplete="new-password" minLength="8" name="new_password" required type="password" /></label>
              <label className="admin-settings-field">Confirm new password<input aria-describedby="editorial-password-guidance" autoComplete="new-password" minLength="8" name="confirm_password" required type="password" /></label>
              <p className="admin-settings-help" id="editorial-password-guidance">Use at least 8 characters. Common, numeric-only, and personal-information-based passwords are not accepted.</p>
              <div className="admin-form-actions"><button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Updating…" : "Update password"}</button></div>
            </form>
          </section>
        </div>
      </>
    );
  }

  const sections = {
    overview: renderOverview,
    manuscripts: renderManuscripts,
    ...(isEditorial ? { periods: renderSubmissionPeriods } : {}),
    conferences: renderConferences,
    profile: renderProfile,
    password: renderPassword,
  };

  return (
    <div className="admin-shell editorial-shell">
      {navigationOpen && <button aria-label="Dismiss navigation overlay" className="admin-sidebar-backdrop" onClick={() => {
        setNavigationOpen(false);
        mobileMenuButtonRef.current?.focus();
      }} type="button" />}
      <aside className={`admin-sidebar${navigationOpen ? " is-open" : ""}`} id="editorial-sidebar">
        <a className="admin-brand" href="/">
          <Image src="/rri-logo.png" alt="" width={42} height={42} />
          <span><strong>River Research</strong><small>{displayRole}</small></span>
        </a>
        <p className="admin-nav-label">Editorial workspace</p>
        <nav aria-label={`${displayRole} workspace`} className="admin-nav">
          {navigation.map(([id, label, icon]) => (
            <button aria-current={activeSection === id ? "page" : undefined} className={activeSection === id ? "is-active" : ""} key={id} onClick={() => selectSection(id)} type="button">
              <EditorialIcon name={icon} />{label}
              {id === "manuscripts" && isReviewer && pendingReviewCount > 0 && <span className="admin-nav-count">{pendingReviewCount}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <a href="/">← <span>View public site</span></a>
          <div className="admin-sidebar-user"><span className="admin-avatar">{initials}</span><span><strong>{me.full_name}</strong><small>{displayRole}</small></span></div>
          <button className="admin-signout" onClick={signOut} type="button">Sign out <span aria-hidden="true">↗</span></button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <button aria-controls="editorial-sidebar" aria-expanded={navigationOpen} aria-label={navigationOpen ? "Close workspace navigation" : "Open workspace navigation"} className="admin-mobile-menu-toggle" onClick={() => setNavigationOpen((open) => !open)} ref={mobileMenuButtonRef} type="button">
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">{navigationOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg>
            </button>
            <span>RRI Journal</span><b>/</b><strong>{pageTitle}</strong>
          </div>
          <div className="admin-topbar-user"><span>{me.full_name}</span><span className="admin-avatar">{initials}</span></div>
        </header>
        <main className="admin-content editorial-content">
          {error && <DismissibleAlert message={error} onDismiss={() => setError("")} type="error" />}
          {notice && <DismissibleAlert message={notice} onDismiss={() => setNotice("")} type="success" />}
          <div key={activeSection}>{sections[activeSection]?.() || renderOverview()}</div>
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
