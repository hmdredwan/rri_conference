"use client";

import { useState } from "react";
import { conferences } from "../../lib/content";

const topics = ["All topics", ...new Set(conferences.map(({ theme }) => theme))];

export default function ConferencesPage() {
  const [query, setQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState("All topics");
  const filteredConferences = conferences.filter((conference) => {
    const matchesTopic =
      activeTopic === "All topics" || conference.theme === activeTopic;
    const matchesQuery =
      `${conference.title} ${conference.location} ${conference.theme}`
        .toLowerCase()
        .includes(query.toLowerCase());
    return matchesTopic && matchesQuery;
  });

  return (
    <main className="inner-page">
      <section className="page-hero page-hero--conferences">
        <div className="page-width page-hero-content">
          <p className="eyebrow eyebrow--light">Meet, exchange, make a difference</p>
          <h1>Where river research meets the world.</h1>
          <p>
            Join a community sharing new ideas, building partnerships and
            turning evidence into better water futures.
          </p>
          <a className="button button--coral" href="#upcoming-conferences">
            Find your next conference <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section className="page-width inner-section" id="upcoming-conferences">
        <div className="section-heading conference-heading">
          <div>
            <p className="eyebrow">Save your place</p>
            <h2>Upcoming conferences</h2>
          </div>
          <label className="search-field">
            <span className="visually-hidden">Search conferences</span>
            <span className="search-icon" aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search title, place or topic"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>

        <div className="topic-filters" aria-label="Filter by topic">
          {topics.map((topic) => (
            <button
              className={`filter-chip${activeTopic === topic ? " is-active" : ""}`}
              key={topic}
              type="button"
              aria-pressed={activeTopic === topic}
              onClick={() => setActiveTopic(topic)}
            >
              {topic}
            </button>
          ))}
        </div>

        <div className="conference-grid">
          {filteredConferences.map((conference) => (
            <article
              className={`conference-card ${conference.tone}`}
              key={conference.id}
            >
              <div className="conference-card-top">
                <span className="conference-tag">{conference.category}</span>
                <span className="conference-number">
                  {String(conference.id).padStart(2, "0")}
                </span>
              </div>
              <p className="conference-theme">{conference.theme}</p>
              <h3>{conference.title}</h3>
              <div className="conference-details">
                <p><span aria-hidden="true">◎</span> {conference.location}</p>
                <p><span aria-hidden="true">◷</span> {conference.date}</p>
              </div>
              <div className="conference-card-bottom">
                <span>Abstract deadline: {conference.deadline}</span>
                <a href="/auth" aria-label={`Register for ${conference.title}`}>
                  ↗
                </a>
              </div>
            </article>
          ))}
          {!filteredConferences.length && (
            <p className="empty-state">
              No conferences match your search. Try another topic or keyword.
            </p>
          )}
        </div>

        <div className="conference-footer">
          <p>Want to share your work with the community?</p>
          <a className="button button--dark" href="/auth">
            Submit your research <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
    </main>
  );
}
