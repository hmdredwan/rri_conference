"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import DismissibleAlert from "../../components/dismissible-alert";
import ManuscriptPdfReader from "../../components/manuscript-pdf-reader";
import SiteFooter from "../../components/site-footer";
import { api } from "../../lib/api";

const navigation = [
  ["overview", "Overview"],
  ["hero", "Homepage hero"],
  ["papers", "Manuscripts"],
  ["periods", "Submission periods"],
  ["conferences", "Conferences"],
  ["users", "People"],
  ["roles", "Roles"],
  ["registrations", "Registrations"],
  ["profile", "Profile & security"],
];

const decisions = ["accepted", "revision", "rejected"];
const paperStatuses = ["all", "submitted", "under_review", "revision", "accepted", "rejected"];

function Icon({ name }) {
  const paths = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
    hero: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m4 17 5-5 3.5 3 2.5-2 5 4" /></>,
    papers: <><path d="M7 3.75h7l4.25 4.3v12.2H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z" /><path d="M14 4v5h5M9 13h6M9 16.5h6" /></>,
    periods: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M13 13h2M8 16.5h2" /></>,
    conferences: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9.5h17M8 13h2M13 13h2M8 16.5h2" /></>,
    users: <><path d="M16 20v-1.6a3.4 3.4 0 0 0-3.4-3.4H7.4A3.4 3.4 0 0 0 4 18.4V20" /><circle cx="10" cy="7.5" r="3.5" /><path d="M16 4.3a3.5 3.5 0 0 1 0 6.7M20 20v-1.6a3.4 3.4 0 0 0-2.5-3.3" /></>,
    roles: <><path d="m12 3 7 3v5c0 4.6-2.8 7.8-7 10-4.2-2.2-7-5.4-7-10V6z" /><path d="m9 12 2 2 4-4" /></>,
    registrations: <><path d="m5 12.5 4.2 4.2L19.5 6.5" /><circle cx="12" cy="12" r="9" /></>,
    profile: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20v-1.5a7 7 0 0 1 14 0V20z" /></>,
  };

  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      {paths[name]}
    </svg>
  );
}

function formatDate(value) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function StatusBadge({ value }) {
  return <span className={`admin-status admin-status--${value}`}>{value.replace(/_/g, " ")}</span>;
}

function StatCard({ label, value, detail, icon }) {
  return (
    <article className="admin-stat-card">
      <div className="admin-stat-icon"><Icon name={icon} /></div>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}

export default function AdminDashboard() {
  const [admin, setAdmin] = useState(null);
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [conferences, setConferences] = useState([]);
  const [papers, setPapers] = useState([]);
  const [submissionPeriods, setSubmissionPeriods] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [heroSlides, setHeroSlides] = useState([]);
  const [activeSection, setActiveSection] = useState("overview");
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userSort, setUserSort] = useState("name-asc");
  const [roleAssignmentSearch, setRoleAssignmentSearch] = useState("");
  const [paperSearch, setPaperSearch] = useState("");
  const [paperStatus, setPaperStatus] = useState("all");
  const [conferenceSearch, setConferenceSearch] = useState("");
  const [registrationSearch, setRegistrationSearch] = useState("");
  const [conferenceDraft, setConferenceDraft] = useState(null);
  const [userCreationOpen, setUserCreationOpen] = useState(false);
  const [userDraft, setUserDraft] = useState(null);
  const [roleDraft, setRoleDraft] = useState(null);
  const [heroCreationOpen, setHeroCreationOpen] = useState(false);
  const [periodFormOpen, setPeriodFormOpen] = useState(false);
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

  const refreshAdminData = useCallback(async () => {
    setError("");
    const [summary, userList, roleList, conferenceList, paperList, periodList, registrationList, heroSlideList] = await Promise.all([
      api("admin/overview"),
      api("users"),
      api("roles"),
      api("conferences"),
      api("papers"),
      api("submission-periods"),
      api("admin/registrations"),
      api("admin/hero-slides"),
    ]);
    setOverview(summary);
    setUsers(userList);
    setRoles(roleList);
    setConferences(conferenceList);
    setPapers(paperList);
    setSubmissionPeriods(periodList);
    setRegistrations(registrationList);
    setHeroSlides(heroSlideList);
  }, []);

  const loadDashboard = useCallback(async () => {
    let authenticated = false;
    setLoading(true);
    setError("");
    try {
      const currentUser = await api("auth/me");
      authenticated = true;
      if ((currentUser.access_profile || currentUser.role) !== "superadmin") {
        location.replace("/dashboard");
        return;
      }
      setAdmin(currentUser);
      await refreshAdminData();
    } catch (requestError) {
      if (!authenticated) {
        location.replace("/auth");
        return;
      }
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [refreshAdminData]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const conferenceNames = useMemo(
    () => new Map(conferences.map((conference) => [String(conference.id), conference.title])),
    [conferences],
  );

  const filteredPapers = useMemo(() => {
    const query = paperSearch.trim().toLowerCase();
    return papers.filter((paper) => {
      const matchesStatus = paperStatus === "all" || paper.status === paperStatus;
      const matchesQuery = !query || [
        paper.title,
        paper.author_name,
        conferenceNames.get(String(paper.conference)),
      ].some((value) => value?.toLowerCase().includes(query));
      return matchesStatus && matchesQuery;
    });
  }, [conferenceNames, paperSearch, paperStatus, papers]);

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    const matchingUsers = users.filter((user) => {
      const matchesSearch = `${user.full_name} ${user.email}`.toLowerCase().includes(query);
      return matchesSearch && (userRoleFilter === "all" || user.role === userRoleFilter);
    });
    const [sortField, sortDirection] = userSort.split("-");
    return matchingUsers.sort((first, second) => {
      const firstValue = sortField === "role" ? first.role_name : sortField === "name" ? first.full_name : first.email;
      const secondValue = sortField === "role" ? second.role_name : sortField === "name" ? second.full_name : second.email;
      const comparison = String(firstValue || "").localeCompare(String(secondValue || ""), undefined, { sensitivity: "base" });
      return (sortDirection === "desc" ? -comparison : comparison)
        || first.full_name.localeCompare(second.full_name, undefined, { sensitivity: "base" });
    });
  }, [userRoleFilter, userSearch, userSort, users]);

  const filteredRoleUsers = useMemo(() => {
    const query = roleAssignmentSearch.trim().toLowerCase();
    return users.filter((user) =>
      `${user.full_name} ${user.email} ${user.role_name}`.toLowerCase().includes(query),
    );
  }, [roleAssignmentSearch, users]);

  const filteredConferences = useMemo(() => {
    const query = conferenceSearch.trim().toLowerCase();
    return conferences.filter((conference) =>
      `${conference.title} ${conference.theme} ${conference.venue}`.toLowerCase().includes(query),
    );
  }, [conferenceSearch, conferences]);

  const filteredRegistrations = useMemo(() => {
    const query = registrationSearch.trim().toLowerCase();
    return registrations.filter((registration) =>
      `${registration.participant_name} ${registration.participant_email} ${registration.conference_title}`
        .toLowerCase()
        .includes(query),
    );
  }, [registrationSearch, registrations]);

  async function runMutation(request, successMessage) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await request();
      await refreshAdminData();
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

  async function signOut() {
    setError("");
    try {
      await api("auth/me", { method: "DELETE" });
      location.replace("/auth");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function saveConference(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const id = conferenceDraft.id;
    const saved = await runMutation(
      () => api(id ? `conferences/${id}` : "conferences", {
        method: id ? "PATCH" : "POST",
        body,
      }),
      id ? "Conference details updated." : "Conference created.",
    );
    if (saved) setConferenceDraft(null);
  }

  async function deleteConference(conference) {
    const paperCount = papers.filter((paper) => String(paper.conference) === String(conference.id)).length;
    const registrationCount = registrations.filter(
      (registration) => String(registration.conference) === String(conference.id),
    ).length;
    const relatedRecords = [
      paperCount ? `${paperCount} manuscript${paperCount === 1 ? "" : "s"}` : "",
      registrationCount ? `${registrationCount} registration${registrationCount === 1 ? "" : "s"}` : "",
    ].filter(Boolean).join(" and ");
    const warning = relatedRecords
      ? ` This will also permanently remove ${relatedRecords}.`
      : "";
    if (!window.confirm(`Delete “${conference.title}”?${warning}`)) return;
    await runMutation(
      () => api(`conferences/${conference.id}`, { method: "DELETE" }),
      "Conference deleted.",
    );
  }

  async function assignReviewer(event, paper) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const assigned = await runMutation(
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
    const decided = await runMutation(
      () => api(`papers/${paper.id}/decide`, {
        method: "POST",
        body: { status: values.get("status"), decision_comments: values.get("decision_comments") },
      }),
      "Manuscript decision saved.",
    );
    if (decided) form.reset();
  }

  async function createSubmissionPeriod(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const body = Object.fromEntries(values);
    body.is_active = values.get("is_active") === "on";
    const created = await runMutation(
      () => api("submission-periods", { method: "POST", body }),
      "Submission period created.",
    );
    if (created) {
      form.reset();
      setPeriodFormOpen(false);
    }
  }

  async function toggleSubmissionPeriod(period) {
    await runMutation(
      () => api(`submission-periods/${period.id}`, {
        method: "PATCH",
        body: { is_active: !period.is_active },
      }),
      period.is_active ? "Submission period deactivated." : "Submission period activated.",
    );
  }

  async function removeRegistration(registration) {
    const confirmed = window.confirm(
      `Remove ${registration.participant_name} from “${registration.conference_title}”?`,
    );
    if (!confirmed) return;
    await runMutation(
      () => api(`admin/registrations/${registration.id}`, { method: "DELETE" }),
      "Registration removed.",
    );
  }

  async function updateUser(user, updates, successMessage = "Account updated.") {
    await runMutation(
      () => api(`users/${user.id}`, { method: "PATCH", body: updates }),
      successMessage,
    );
  }

  async function saveUserProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const saved = await runMutation(
      () => api(`users/${userDraft.id}`, { method: "PATCH", body: values }),
      "User profile updated.",
    );
    if (saved) setUserDraft(null);
  }

  async function sendUserPasswordReset(user) {
    await runMutation(
      () => api(`users/${user.id}/password-reset`, { method: "POST" }),
      `Password reset email sent to ${user.email}.`,
    );
  }

  async function deleteUser(user) {
    if (user.id === admin.id) return;
    const confirmed = window.confirm(
      `Permanently delete ${user.full_name} (${user.email})?\n\nThis also removes their manuscripts, reviews, and conference registrations. This action cannot be undone.`,
    );
    if (!confirmed) return;
    await runMutation(
      () => api(`users/${user.id}`, { method: "DELETE" }),
      "User account deleted.",
    );
  }

  async function saveRole(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const isEditing = Boolean(roleDraft.id);
    const saved = await runMutation(
      () => api(isEditing ? `roles/${roleDraft.id}` : "roles", {
        method: isEditing ? "PATCH" : "POST",
        body: values,
      }),
      isEditing ? "Role updated." : "Role created.",
    );
    if (saved) setRoleDraft(null);
  }

  async function deleteRole(role) {
    if (role.user_count > 0) return;
    if (!window.confirm(`Delete the “${role.name}” role? This cannot be undone.`)) return;
    const deleted = await runMutation(
      () => api(`roles/${role.id}`, { method: "DELETE" }),
      "Role deleted.",
    );
    if (deleted && userRoleFilter === role.slug) setUserRoleFilter("all");
  }

  async function createUser(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    const created = await runMutation(
      () => api("users", { method: "POST", body }),
      "User account created and password setup email sent.",
    );
    if (created) {
      form.reset();
      setUserCreationOpen(false);
    }
  }

  async function createHeroSlide(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const body = new FormData();
    body.append("image", values.get("image"));
    body.append("alt_text", values.get("alt_text"));
    body.append("order", values.get("order"));
    body.append("is_active", String(values.has("is_active")));
    const created = await runMutation(
      () => api("admin/hero-slides", { method: "POST", body }),
      "Homepage slide added.",
    );
    if (created) {
      form.reset();
      setHeroCreationOpen(false);
    }
  }

  async function saveHeroSlide(event, slide) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const body = new FormData();
    body.append("alt_text", values.get("alt_text"));
    body.append("order", values.get("order"));
    body.append("is_active", String(values.has("is_active")));
    const image = values.get("image");
    if (image instanceof File && image.size > 0) body.append("image", image);
    await runMutation(
      () => api(`admin/hero-slides/${slide.id}`, { method: "PATCH", body }),
      "Homepage slide updated.",
    );
  }

  async function deleteHeroSlide(slide) {
    if (!window.confirm("Delete this homepage image? This cannot be undone.")) return;
    await runMutation(
      () => api(`admin/hero-slides/${slide.id}`, { method: "DELETE" }),
      "Homepage slide deleted.",
    );
  }

  async function saveProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fullName = new FormData(form).get("full_name");
    const saved = await runMutation(
      () => api("admin/profile", { method: "PATCH", body: { full_name: fullName } }),
      "Profile updated.",
    );
    if (saved) {
      setAdmin((currentAdmin) => ({ ...currentAdmin, full_name: String(fullName).trim() }));
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const currentPassword = values.get("current_password");
    const newPassword = values.get("new_password");
    if (newPassword !== values.get("confirm_password")) {
      setError("New password and confirmation do not match.");
      setNotice("");
      return;
    }

    const changed = await runMutation(
      () => api("admin/password", {
        method: "POST",
        body: { current_password: currentPassword, new_password: newPassword },
      }),
      "Password updated.",
    );
    if (changed) form.reset();
  }

  function pageTitle() {
    return navigation.find(([id]) => id === activeSection)?.[1] || "Overview";
  }

  function selectSection(id) {
    setActiveSection(id);
    if (navigationOpen) {
      setNavigationOpen(false);
      mobileMenuButtonRef.current?.focus();
    }
  }

  function renderOverview() {
    if (!overview) return null;
    const statusCounts = paperStatuses.slice(1).map((status) => ({
      status,
      count: papers.filter((paper) => paper.status === status).length,
    }));
    const maxStatusCount = Math.max(1, ...statusCounts.map(({ count }) => count));

    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">RRI administration</p>
            <h1>Good morning, {admin.full_name.split(" ")[0]}.</h1>
            <p>Here’s the latest activity across your research community.</p>
          </div>
          <button
            className="admin-primary-button"
            onClick={() => {
              setActiveSection("conferences");
              setConferenceDraft({ title: "", theme: "", venue: "", start_date: "", deadline: "" });
            }}
            type="button"
          >
            <span aria-hidden="true">＋</span> Create conference
          </button>
        </div>

        <div className="admin-stat-grid">
          <StatCard
            detail={`${overview.users_active} active accounts`}
            icon="users"
            label="Community members"
            value={overview.users_total}
          />
          <StatCard
            detail={`${overview.papers_needing_action} need attention`}
            icon="papers"
            label="Manuscripts"
            value={overview.papers_total}
          />
          <StatCard
            detail="Across all events"
            icon="conferences"
            label="Conferences"
            value={overview.conferences_total}
          />
          <StatCard
            detail="Across all conferences"
            icon="registrations"
            label="Registrations"
            value={overview.registrations_total}
          />
        </div>

        <div className="admin-overview-grid">
          <section className="admin-panel admin-pipeline-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">Editorial workflow</p>
                <h2>Manuscript pipeline</h2>
              </div>
              <button className="admin-text-button" onClick={() => setActiveSection("papers")} type="button">
                View all <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className="admin-pipeline">
              {statusCounts.map(({ status, count }) => (
                <div className="admin-pipeline-row" key={status}>
                  <span>{status.replace(/_/g, " ")}</span>
                  <div className="admin-pipeline-track">
                    <span
                      className={`admin-pipeline-bar admin-pipeline-bar--${status}`}
                      style={{ width: `${count ? Math.max(7, (count / maxStatusCount) * 100) : 0}%` }}
                    />
                  </div>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="admin-panel admin-attention-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">Quick access</p>
                <h2>Needs your attention</h2>
              </div>
            </div>
            <button className="admin-attention-link" onClick={() => { setPaperStatus("submitted"); setActiveSection("papers"); }} type="button">
              <span className="admin-attention-icon">01</span>
              <span><strong>New submissions</strong><small>Review manuscripts waiting for an editor</small></span>
              <b>{papers.filter((paper) => paper.status === "submitted").length}</b>
            </button>
            <button className="admin-attention-link" onClick={() => setActiveSection("users")} type="button">
              <span className="admin-attention-icon">02</span>
              <span><strong>Inactive accounts</strong><small>Check access for community members</small></span>
              <b>{users.filter((user) => !user.is_active).length}</b>
            </button>
            <button className="admin-attention-link" onClick={() => setActiveSection("registrations")} type="button">
              <span className="admin-attention-icon">03</span>
              <span><strong>Event registrations</strong><small>View attendees across conferences</small></span>
              <b>{registrations.length}</b>
            </button>
          </section>

          <section className="admin-panel admin-recent-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">Latest activity</p>
                <h2>Recent manuscripts</h2>
              </div>
              <button className="admin-text-button" onClick={() => setActiveSection("papers")} type="button">
                Manage <span aria-hidden="true">→</span>
              </button>
            </div>
            {papers.length ? (
              <div className="admin-recent-list">
                {papers.slice(0, 5).map((paper) => (
                  <div className="admin-recent-item" key={paper.id}>
                    <span className="admin-recent-mark"><Icon name="papers" /></span>
                    <span className="admin-recent-copy">
                      <strong>{paper.title}</strong>
                      <small>{paper.author_name || "Author"} · {conferenceNames.get(String(paper.conference)) || "Conference"}</small>
                    </span>
                    <StatusBadge value={paper.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="admin-empty">Submitted manuscripts will appear here.</p>
            )}
          </section>

          <section className="admin-panel admin-upcoming-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">On the calendar</p>
                <h2>Upcoming conferences</h2>
              </div>
              <button className="admin-text-button" onClick={() => setActiveSection("conferences")} type="button">
                View all <span aria-hidden="true">→</span>
              </button>
            </div>
            {conferences.length ? (
              <div className="admin-upcoming-list">
                {conferences.slice(0, 4).map((conference) => (
                  <div className="admin-upcoming-item" key={conference.id}>
                    <span className="admin-date-tile">
                      <strong>{new Date(`${conference.start_date}T00:00:00`).getDate()}</strong>
                      <small>{new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${conference.start_date}T00:00:00`))}</small>
                    </span>
                    <span><strong>{conference.title}</strong><small>{conference.venue}</small></span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="admin-empty">Create a conference to add it to the calendar.</p>
            )}
          </section>
        </div>
      </>
    );
  }

  function renderPapers() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Editorial operations</p>
            <h1>Manuscripts</h1>
            <p>Track manuscript versions, assign version-specific reviews, and record editorial decisions.</p>
          </div>
        </div>
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <label className="admin-search">
              <span className="visually-hidden">Search manuscripts</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
              <input onChange={(event) => setPaperSearch(event.target.value)} placeholder="Search title, author or conference" value={paperSearch} />
            </label>
            <label className="admin-filter">
              <span className="visually-hidden">Filter by manuscript status</span>
              <select onChange={(event) => setPaperStatus(event.target.value)} value={paperStatus}>
                {paperStatuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : status.replace(/_/g, " ")}</option>)}
              </select>
            </label>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table admin-paper-table">
              <thead><tr><th>Manuscript</th><th>Submission</th><th>Status</th><th>Reviews</th><th>Manage</th></tr></thead>
              <tbody>
                {filteredPapers.map((paper) => (
                  <tr key={paper.id}>
                    <td>
                      <strong>{paper.title}</strong>
                      <span>{paper.author_name || "Author"}</span>
                      <p className="admin-abstract">{paper.abstract}</p>
                      {paper.versions?.map((version) => (
                        <a className="admin-version-link" href={`/api/papers/${paper.id}/download?version=${version.number}`} key={version.number}>Version {version.number} · Download</a>
                      ))}
                    </td>
                    <td>{conferenceNames.get(String(paper.conference)) || submissionPeriods.find((period) => String(period.id) === String(paper.submission_period))?.title || "RRI Journal"}</td>
                    <td><StatusBadge value={paper.status} /></td>
                    <td>
                      {paper.reviews.length
                        ? paper.reviews.map((review, index) => (
                            <span className="admin-review-summary" key={`${paper.id}-${index}`}>
                              {review.reviewer ? `${review.reviewer} · ` : ""}{review.version_number ? `v${review.version_number} · ` : ""}{review.submitted_at ? `${review.recommendation?.replace(/_/g, " ") || "Submitted"} · ${review.score}` : "Pending"}
                            </span>
                          ))
                        : <span className="admin-muted">No reviews</span>}
                    </td>
                    <td>
                      <div className="admin-paper-actions">
                        <ManuscriptPdfReader paper={paper} />
                        <a className="admin-secondary-button" href={`/api/papers/${paper.id}/download${paper.versions?.length ? `?version=${paper.versions[paper.versions.length - 1].number}` : ""}`}>Download latest PDF</a>
                        {!["accepted", "rejected"].includes(paper.status) && (
                          <>
                            <form className="admin-assignment-form" onSubmit={(event) => assignReviewer(event, paper)}>
                              <label>Reviewer email<input aria-label={`Reviewer email for ${paper.title}`} name="email" placeholder="reviewer@example.org" required type="email" /></label>
                              <label>Version<select aria-label={`Version for ${paper.title}`} defaultValue={paper.versions?.[paper.versions.length - 1]?.number || ""} name="version_number">
                                {!paper.versions?.length && <option value="">Legacy version</option>}
                                {paper.versions?.map((version) => <option key={version.number} value={version.number}>Version {version.number}</option>)}
                              </select></label>
                              <label>Review deadline<input aria-label={`Review deadline for ${paper.title}`} name="due_at" type="datetime-local" /></label>
                              <button disabled={saving} type="submit">Assign reviewer</button>
                            </form>
                            <form className="admin-decision-form" onSubmit={(event) => decidePaper(event, paper)}>
                              <label>Decision<select aria-label={`Decision for ${paper.title}`} defaultValue="" name="status" required>
                                <option disabled value="">Record decision</option>
                                {decisions.map((decision) => <option key={decision} value={decision}>{decision.replace(/_/g, " ")}</option>)}
                              </select></label>
                              <label>Message to author<textarea name="decision_comments" rows="2" placeholder="Decision notes or next steps" /></label>
                              <button disabled={saving} type="submit">Save decision</button>
                            </form>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredPapers.length && <tr><td className="admin-table-empty" colSpan="5">No manuscripts match those filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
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
            <p>Create and manage the open calls authors can submit manuscripts to.</p>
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
        {submissionPeriods.length ? (
          <div className="editorial-conference-grid editorial-period-grid">
            {submissionPeriods.map((period) => (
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
          <div>
            <p className="admin-eyebrow">Events & programming</p>
            <h1>Conferences</h1>
            <p>Create events, keep details current, and manage the conference calendar.</p>
          </div>
          <button
            className="admin-primary-button"
            onClick={() => setConferenceDraft({ title: "", theme: "", venue: "", start_date: "", deadline: "" })}
            type="button"
          >
            <span aria-hidden="true">＋</span> Create conference
          </button>
        </div>
        {conferenceDraft && (
          <form className="admin-panel admin-conference-form" onSubmit={saveConference}>
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">{conferenceDraft.id ? "Update event" : "New event"}</p>
                <h2>{conferenceDraft.id ? "Edit conference details" : "Create a conference"}</h2>
              </div>
              <button className="admin-icon-button" onClick={() => setConferenceDraft(null)} type="button" aria-label="Close conference form">×</button>
            </div>
            <div className="admin-form-grid">
              <label>Conference title<input defaultValue={conferenceDraft.title} maxLength="200" name="title" required /></label>
              <label>Theme<input defaultValue={conferenceDraft.theme} name="theme" /></label>
              <label>Venue<input defaultValue={conferenceDraft.venue} maxLength="200" name="venue" required /></label>
              <label>Start date<input defaultValue={conferenceDraft.start_date} name="start_date" required type="date" /></label>
              <label>Submission deadline<input defaultValue={conferenceDraft.deadline} name="deadline" required type="date" /></label>
            </div>
            <div className="admin-form-actions">
              <button className="admin-secondary-button" onClick={() => setConferenceDraft(null)} type="button">Cancel</button>
              <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save conference"}</button>
            </div>
          </form>
        )}
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <p className="admin-table-count">{filteredConferences.length} conferences</p>
            <label className="admin-search">
              <span className="visually-hidden">Search conferences</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
              <input onChange={(event) => setConferenceSearch(event.target.value)} placeholder="Search conferences" value={conferenceSearch} />
            </label>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Conference</th><th>Venue</th><th>Start date</th><th>Deadline</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredConferences.map((conference) => (
                  <tr key={conference.id}>
                    <td><strong>{conference.title}</strong><span>{conference.theme || "No theme set"}</span></td>
                    <td>{conference.venue}</td>
                    <td>{formatDate(conference.start_date)}</td>
                    <td>{formatDate(conference.deadline)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <button className="admin-secondary-button" onClick={() => setConferenceDraft(conference)} type="button">Edit</button>
                        <button className="admin-danger-button" disabled={saving} onClick={() => deleteConference(conference)} type="button">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredConferences.length && <tr><td className="admin-table-empty" colSpan="5">No conferences found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  function renderUsers() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Access & membership</p>
            <h1>People</h1>
            <p>Create accounts and manage membership and account status.</p>
          </div>
          <button className="admin-primary-button" onClick={() => setUserCreationOpen((open) => !open)} type="button">
            <span aria-hidden="true">＋</span> Create user
          </button>
        </div>
        {userCreationOpen && (
          <form className="admin-panel admin-conference-form" onSubmit={createUser}>
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">New account</p><h2>Create a user</h2></div>
              <button aria-label="Close create user form" className="admin-icon-button" onClick={() => setUserCreationOpen(false)} type="button">×</button>
            </div>
            <div className="admin-form-grid admin-user-form-grid">
              <label>Full name<input autoComplete="name" maxLength="120" name="full_name" required /></label>
              <label>Email address<input autoComplete="email" name="email" required type="email" /></label>
              <label>Role
                <select defaultValue="author" name="role" required>
                  {roles.map((role) => <option key={role.slug} value={role.slug}>{role.name}</option>)}
                </select>
              </label>
            </div>
            <p className="admin-settings-help">We’ll email the user a secure link to set their password. The link expires after 3 days.</p>
            <div className="admin-form-actions">
              <button className="admin-secondary-button" onClick={() => setUserCreationOpen(false)} type="button">Cancel</button>
              <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Creating…" : "Create account"}</button>
            </div>
          </form>
        )}
        {userDraft && (
          <form className="admin-panel admin-conference-form" key={userDraft.id} onSubmit={saveUserProfile}>
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">People management</p><h2>Edit profile</h2></div>
              <button aria-label="Close edit profile form" className="admin-icon-button" onClick={() => setUserDraft(null)} type="button">×</button>
            </div>
            <div className="admin-form-grid admin-user-form-grid">
              <label>Full name<input autoComplete="name" defaultValue={userDraft.full_name} maxLength="120" name="full_name" required /></label>
              <label>Sign-in email<input readOnly type="email" value={userDraft.email} /></label>
            </div>
            <p className="admin-settings-help">The sign-in email cannot be changed here. Use “Send reset link” to let this person update their password securely.</p>
            <div className="admin-form-actions">
              <button className="admin-secondary-button" onClick={() => setUserDraft(null)} type="button">Cancel</button>
              <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save profile"}</button>
            </div>
          </form>
        )}
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <p className="admin-table-count">{filteredUsers.length} people</p>
            <div className="admin-table-tools">
              <label className="admin-search">
                <span className="visually-hidden">Search people by name or email</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
                <input onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name or email" value={userSearch} />
              </label>
              <label className="admin-table-filter">
                <span className="visually-hidden">Filter people by role</span>
                <select onChange={(event) => setUserRoleFilter(event.target.value)} value={userRoleFilter}>
                  <option value="all">All roles</option>
                  {roles.map((role) => <option key={role.slug} value={role.slug}>{role.name}</option>)}
                </select>
              </label>
              <label className="admin-table-filter">
                <span className="visually-hidden">Sort people</span>
                <select onChange={(event) => setUserSort(event.target.value)} value={userSort}>
                  <option value="name-asc">Name (A–Z)</option>
                  <option value="name-desc">Name (Z–A)</option>
                  <option value="email-asc">Email (A–Z)</option>
                  <option value="email-desc">Email (Z–A)</option>
                  <option value="role-asc">Role (A–Z)</option>
                  <option value="role-desc">Role (Z–A)</option>
                </select>
              </label>
            </div>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Member</th><th>Role</th><th>Account status</th><th>Two-step login</th><th>Actions</th></tr></thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const isSelf = user.id === admin.id;
                  return (
                    <tr key={user.id}>
                      <td><strong>{user.full_name}</strong><span>{user.email}{isSelf ? " · You" : ""}</span></td>
                      <td><span className="admin-role-label">{user.role_name || user.role}</span></td>
                      <td>
                        <button
                          aria-label={`${user.is_active ? "Deactivate" : "Activate"} ${user.full_name}`}
                          className={`admin-toggle${user.is_active ? " is-active" : ""}`}
                          disabled={isSelf || saving}
                          onClick={() => updateUser(user, { is_active: !user.is_active }, "Account status updated.")}
                          type="button"
                        >
                          <span />
                        </button>
                        <span className={`admin-account-state${user.is_active ? " is-active" : ""}`}>{user.is_active ? "Active" : "Inactive"}</span>
                      </td>
                      <td><span className={`admin-mfa-state${user.mfa_enabled ? " is-enabled" : ""}`}>{user.mfa_enabled ? "Enabled" : "Not enabled"}</span></td>
                      <td>
                        <div className="admin-row-actions">
                          <button aria-label={`Edit ${user.full_name}`} className="admin-secondary-button" disabled={saving} onClick={() => setUserDraft(user)} type="button">Edit</button>
                          <button aria-label={`Send password reset link to ${user.full_name}`} className="admin-secondary-button" disabled={saving || !user.is_active} onClick={() => sendUserPasswordReset(user)} title={user.is_active ? "Email a secure password reset link" : "Activate this account before sending a reset link"} type="button">Send reset link</button>
                          <button aria-label={`Delete ${user.full_name}`} className="admin-danger-button" disabled={isSelf || saving} onClick={() => deleteUser(user)} type="button">Delete</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!filteredUsers.length && <tr><td className="admin-table-empty" colSpan="5">No people match your filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="admin-helper">You can’t deactivate or delete your own administrator account. Use the Roles tab to manage roles and people’s access.</p>
        </section>
      </>
    );
  }

  function renderRoles() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Access management</p>
            <h1>Roles</h1>
            <p>Create custom roles that inherit an existing access profile, then assign them to people.</p>
          </div>
          <button className="admin-primary-button" onClick={() => setRoleDraft({ name: "", access_profile: "participant" })} type="button">
            <span aria-hidden="true">＋</span> Create role
          </button>
        </div>
        {roleDraft && (
          <form className="admin-panel admin-conference-form" onSubmit={saveRole}>
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">Role definition</p><h2>{roleDraft.id ? "Edit role" : "Create a role"}</h2></div>
              <button aria-label="Close role form" className="admin-icon-button" onClick={() => setRoleDraft(null)} type="button">×</button>
            </div>
            <div className="admin-form-grid admin-user-form-grid">
              <label>Role name<input autoComplete="off" defaultValue={roleDraft.name} key={`role-name-${roleDraft.id || "new"}`} maxLength="80" name="name" required /></label>
              <label>Access profile
                <select defaultValue={roleDraft.access_profile} key={`role-profile-${roleDraft.id || "new"}`} name="access_profile" required>
                  {roles.filter((role) => role.is_system).map((role) => <option key={role.slug} value={role.slug}>{role.name}</option>)}
                </select>
              </label>
            </div>
            <p className="admin-settings-help">Changes apply to every member assigned to this custom role. The Superadmin profile grants full platform administration access.</p>
            <div className="admin-form-actions">
              <button className="admin-secondary-button" onClick={() => setRoleDraft(null)} type="button">Cancel</button>
              <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : roleDraft.id ? "Save role" : "Create role"}</button>
            </div>
          </form>
        )}
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <p className="admin-table-count">{roles.length} roles</p>
            <p className="admin-role-hint">Built-in roles are protected. Reassign all members before deleting a custom role.</p>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Role</th><th>Access profile</th><th>Members</th><th>Actions</th></tr></thead>
              <tbody>
                {roles.map((role) => {
                  const accessProfile = roles.find((item) => item.slug === role.access_profile);
                  return (
                    <tr key={role.id}>
                      <td><strong>{role.name}</strong><span>{role.is_system ? "Built-in role" : role.slug}</span></td>
                      <td>{accessProfile?.name || role.access_profile}</td>
                      <td>{role.user_count}</td>
                      <td>
                        {!role.is_system ? (
                          <div className="admin-row-actions">
                            <button aria-label={`Edit ${role.name} role`} className="admin-secondary-button" disabled={saving} onClick={() => setRoleDraft(role)} type="button">Edit</button>
                            <button aria-label={`Delete ${role.name} role`} className="admin-danger-button" disabled={saving || role.user_count > 0} onClick={() => deleteRole(role)} title={role.user_count > 0 ? "Reassign all members before deleting this role" : "Delete this custom role"} type="button">Delete</button>
                          </div>
                        ) : <span className="admin-role-system">System managed</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <p className="admin-table-count">{filteredRoleUsers.length} role assignments</p>
            <label className="admin-search">
              <span className="visually-hidden">Search role assignments</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
              <input onChange={(event) => setRoleAssignmentSearch(event.target.value)} placeholder="Search name, email or role" value={roleAssignmentSearch} />
            </label>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Member</th><th>Assigned role</th><th>Account status</th></tr></thead>
              <tbody>
                {filteredRoleUsers.map((user) => {
                  const isSelf = user.id === admin.id;
                  return (
                    <tr key={user.id}>
                      <td><strong>{user.full_name}</strong><span>{user.email}{isSelf ? " · You" : ""}</span></td>
                      <td>
                        <label className="visually-hidden" htmlFor={`role-${user.id}`}>Role for {user.full_name}</label>
                        <select
                          className="admin-table-select"
                          disabled={isSelf || saving}
                          id={`role-${user.id}`}
                          onChange={(event) => updateUser(user, { role: event.target.value }, "Role updated.")}
                          value={user.role}
                        >
                          {roles.map((role) => <option key={role.slug} value={role.slug}>{role.name}</option>)}
                        </select>
                      </td>
                      <td><span className={`admin-account-state${user.is_active ? " is-active" : ""}`}>{user.is_active ? "Active" : "Inactive"}</span></td>
                    </tr>
                  );
                })}
                {!filteredRoleUsers.length && <tr><td className="admin-table-empty" colSpan="3">No role assignments match your search.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="admin-helper">Your own administrator role can’t be changed here.</p>
        </section>
      </>
    );
  }

  function renderHeroSlides() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Homepage presentation</p>
            <h1>Hero image slider</h1>
            <p>Upload and arrange the images shown behind the homepage introduction.</p>
          </div>
          <button
            className="admin-primary-button"
            onClick={() => setHeroCreationOpen((open) => !open)}
            type="button"
          >
            <span aria-hidden="true">＋</span> Add image
          </button>
        </div>
        {heroCreationOpen && (
          <form
            className="admin-panel admin-conference-form"
            encType="multipart/form-data"
            onSubmit={createHeroSlide}
          >
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">New homepage image</p><h2>Add a slide</h2></div>
              <button
                aria-label="Close add image form"
                className="admin-icon-button"
                onClick={() => setHeroCreationOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="admin-form-grid admin-hero-create-grid">
              <label>
                Image
                <input accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" name="image" required type="file" />
              </label>
              <label>
                Alternative text
                <input maxLength="180" name="alt_text" placeholder="Describe the image for visitors" required />
              </label>
              <label>
                Display order
                <input defaultValue="0" min="0" name="order" required type="number" />
              </label>
              <label className="admin-hero-checkbox">
                <input defaultChecked name="is_active" type="checkbox" />
                Show on homepage
              </label>
            </div>
            <p className="admin-settings-help">Use a JPG, PNG or WebP image up to 8 MB. Lower display-order numbers appear first.</p>
            <div className="admin-form-actions">
              <button className="admin-secondary-button" onClick={() => setHeroCreationOpen(false)} type="button">Cancel</button>
              <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Uploading…" : "Add slide"}</button>
            </div>
          </form>
        )}
        {heroSlides.length ? (
          <div className="admin-hero-grid">
            {heroSlides.map((slide) => (
              <form className="admin-panel admin-hero-card" key={slide.id} onSubmit={(event) => saveHeroSlide(event, slide)}>
                <div className="admin-hero-preview">
                  <img alt={slide.alt_text} src={slide.image_url} />
                  <span className={slide.is_active ? "is-live" : ""}>{slide.is_active ? "Live" : "Hidden"}</span>
                </div>
                <div className="admin-hero-card-body">
                  <label className="admin-settings-field">
                    Alternative text
                    <input defaultValue={slide.alt_text} maxLength="180" name="alt_text" required />
                  </label>
                  <label className="admin-settings-field">
                    Replace image
                    <input accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" name="image" type="file" />
                  </label>
                  <div className="admin-hero-card-options">
                    <label className="admin-settings-field">
                      Display order
                      <input defaultValue={slide.order} min="0" name="order" required type="number" />
                    </label>
                    <label className="admin-hero-checkbox">
                      <input defaultChecked={slide.is_active} name="is_active" type="checkbox" />
                      Show on homepage
                    </label>
                  </div>
                  <div className="admin-form-actions">
                    <button className="admin-danger-button" disabled={saving} onClick={() => deleteHeroSlide(slide)} type="button">Delete</button>
                    <button className="admin-primary-button" disabled={saving} type="submit">{saving ? "Saving…" : "Save changes"}</button>
                  </div>
                </div>
              </form>
            ))}
          </div>
        ) : (
          <section className="admin-panel admin-hero-empty">
            <span aria-hidden="true">▧</span>
            <h2>No homepage slides yet</h2>
            <p>The current river image will remain as the homepage hero until you add an active slide.</p>
          </section>
        )}
      </>
    );
  }

  function renderRegistrations() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Community participation</p>
            <h1>Registrations</h1>
            <p>Review attendee registrations and manage conference participation.</p>
          </div>
        </div>
        <section className="admin-panel admin-management-panel">
          <div className="admin-toolbar">
            <p className="admin-table-count">{filteredRegistrations.length} registrations</p>
            <label className="admin-search">
              <span className="visually-hidden">Search registrations</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
              <input onChange={(event) => setRegistrationSearch(event.target.value)} placeholder="Search attendee or conference" value={registrationSearch} />
            </label>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Attendee</th><th>Conference</th><th>Action</th></tr></thead>
              <tbody>
                {filteredRegistrations.map((registration) => (
                  <tr key={registration.id}>
                    <td><strong>{registration.participant_name}</strong><span>{registration.participant_email}</span></td>
                    <td>{registration.conference_title}</td>
                    <td><button className="admin-danger-button" disabled={saving} onClick={() => removeRegistration(registration)} type="button">Remove</button></td>
                  </tr>
                ))}
                {!filteredRegistrations.length && <tr><td className="admin-table-empty" colSpan="3">No registrations found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  function renderProfile() {
    return (
      <>
        <div className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">Account settings</p>
            <h1>Profile & security</h1>
            <p>Update your personal details and keep your administrator account secure.</p>
          </div>
        </div>
        <div className="admin-profile-grid">
          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">Your account</p>
                <h2>Personal information</h2>
              </div>
            </div>
            <p className="admin-settings-description">Keep your display name up to date. Your sign-in email is read-only.</p>
            <form className="admin-settings-form" onSubmit={saveProfile}>
              <label className="admin-settings-field">
                Full name
                <input autoComplete="name" maxLength="120" name="full_name" required defaultValue={admin.full_name} />
              </label>
              <label className="admin-settings-field">
                Sign-in email
                <input autoComplete="email" readOnly type="email" value={admin.email} />
              </label>
              <div className="admin-form-actions">
                <button className="admin-primary-button" disabled={saving} type="submit">
                  {saving ? "Saving…" : "Save profile"}
                </button>
              </div>
            </form>
          </section>

          <section className="admin-panel admin-profile-panel">
            <div className="admin-panel-heading">
              <div>
                <p className="admin-eyebrow">Sign-in credentials</p>
                <h2>Change password</h2>
              </div>
            </div>
            <p className="admin-settings-description">Confirm your current password before choosing a new one.</p>
            <form className="admin-settings-form" onSubmit={changePassword}>
              <label className="admin-settings-field">
                Current password
                <input autoComplete="current-password" name="current_password" required type="password" />
              </label>
              <label className="admin-settings-field">
                New password
                <input
                  autoComplete="new-password"
                  aria-describedby="admin-password-guidance"
                  minLength="8"
                  name="new_password"
                  required
                  type="password"
                />
              </label>
              <label className="admin-settings-field">
                Confirm new password
                <input
                  autoComplete="new-password"
                  aria-describedby="admin-password-guidance"
                  minLength="8"
                  name="confirm_password"
                  required
                  type="password"
                />
              </label>
              <p className="admin-settings-help" id="admin-password-guidance">
                Use at least 8 characters. Common, numeric-only, and personal-information-based passwords are not accepted.
              </p>
              <div className="admin-form-actions">
                <button className="admin-primary-button" disabled={saving} type="submit">
                  {saving ? "Updating…" : "Update password"}
                </button>
              </div>
            </form>
          </section>
        </div>
      </>
    );
  }

  if (loading && !admin) {
    return (
      <main className="admin-loading">
        <span className="admin-loading-mark"><Image src="/rri-logo.png" alt="" width={50} height={50} /></span>
        <p>Opening your administration workspace…</p>
      </main>
    );
  }

  if (!admin) return null;

  const sectionContent = {
    overview: renderOverview,
    hero: renderHeroSlides,
    papers: renderPapers,
    periods: renderSubmissionPeriods,
    conferences: renderConferences,
    users: renderUsers,
    roles: renderRoles,
    registrations: renderRegistrations,
    profile: renderProfile,
  };

  return (
    <div className="admin-shell">
      {navigationOpen && (
        <button
          aria-label="Dismiss navigation overlay"
          className="admin-sidebar-backdrop"
          onClick={() => {
            setNavigationOpen(false);
            mobileMenuButtonRef.current?.focus();
          }}
          type="button"
        />
      )}
      <aside
        className={`admin-sidebar${navigationOpen ? " is-open" : ""}`}
        id="admin-sidebar"
      >
        <a className="admin-brand" href="/">
          <Image src="/rri-logo.png" alt="" width={42} height={42} />
          <span><strong>River Research</strong><small>Administration</small></span>
        </a>
        <p className="admin-nav-label">Workspace</p>
        <nav aria-label="Administration" className="admin-nav">
          {navigation.map(([id, label]) => (
            <button
              aria-current={activeSection === id ? "page" : undefined}
              className={activeSection === id ? "is-active" : ""}
              key={id}
              onClick={() => selectSection(id)}
              type="button"
            >
              <Icon name={id} />{label}
              {id === "papers" && overview?.papers_needing_action > 0 && (
                <span className="admin-nav-count">{overview.papers_needing_action}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <a href="/">← <span>View public site</span></a>
          <div className="admin-sidebar-user">
            <span className="admin-avatar">{admin.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
            <span><strong>{admin.full_name}</strong><small>Administrator</small></span>
          </div>
          <button className="admin-signout" onClick={signOut} type="button">Sign out <span aria-hidden="true">↗</span></button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <button
              aria-controls="admin-sidebar"
              aria-expanded={navigationOpen}
              aria-label={navigationOpen ? "Close admin navigation" : "Open admin navigation"}
              className="admin-mobile-menu-toggle"
              onClick={() => setNavigationOpen((open) => !open)}
              ref={mobileMenuButtonRef}
              type="button"
            >
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                {navigationOpen
                  ? <path d="m6 6 12 12M18 6 6 18" />
                  : <path d="M4 6h16M4 12h16M4 18h16" />}
              </svg>
            </button>
            <span>Administration</span><b>/</b><strong>{pageTitle()}</strong>
          </div>
          <div className="admin-topbar-user">
            <span>{admin.full_name}</span>
            <span className="admin-avatar">{admin.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
          </div>
        </header>
        <main className="admin-content">
          {error && (
            <DismissibleAlert message={error} onDismiss={() => setError("")} type="error">
              <button onClick={refreshAdminData} type="button">Retry</button>
            </DismissibleAlert>
          )}
          {notice && <DismissibleAlert message={notice} onDismiss={() => setNotice("")} type="success" />}
          {sectionContent[activeSection]()}
        </main>
        <SiteFooter />
      </div>
    </div>
  );
}
