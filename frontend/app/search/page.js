"use client";

import { useEffect, useState } from "react";
import { popularSearches, searchContent } from "../../lib/search";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const results = searchContent(query);

  useEffect(() => {
    const initialQuery = new URLSearchParams(window.location.search).get("q");
    if (initialQuery) setQuery(initialQuery);
  }, []);

  return (
    <main className="global-search-page">
      <div className="page-width">
        <header className="global-search-heading">
          <p className="eyebrow">Explore River Research Institute</p>
          <h1>Find research, events and ideas.</h1>
          <p>Search published articles, research stories, conferences and areas of focus.</p>
        </header>

        <form
          className="global-search-form"
          role="search"
          onSubmit={(event) => event.preventDefault()}
        >
          <label className="visually-hidden" htmlFor="site-search">
            Search articles, research, conferences and topics
          </label>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
            <path d="m16 16 4.2 4.2" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
          </svg>
          <input
            autoComplete="off"
            id="site-search"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search articles, research and conferences"
            type="search"
            value={query}
          />
          <button type="submit">
            <span>Search</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </button>
        </form>

        <section className="global-search-content" aria-label="Search results">
          <p className="global-search-status" aria-live="polite">
            {normalizedQuery
              ? `${results.length} ${results.length === 1 ? "result" : "results"} for “${query.trim()}”`
              : "Start with a search or explore a popular topic."}
          </p>
          {normalizedQuery ? (
            results.length ? (
              <div className="global-search-results">
                {results.map((result) => (
                  <a className="search-result-card" href={result.href} key={`${result.type}-${result.title}`}>
                    <span className="search-result-type">{result.type}</span>
                    <h2>{result.title}</h2>
                    <p>{result.details}</p>
                    <span className="search-result-arrow" aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="global-search-empty">
                <h2>No results found</h2>
                <p>Try a different keyword, such as “river”, “water” or “climate”.</p>
              </div>
            )
          ) : (
            <div className="popular-searches">
              <span>Popular searches</span>
              {popularSearches.map((term) => (
                <button key={term} onClick={() => setQuery(term)} type="button">
                  {term}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
