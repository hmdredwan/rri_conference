"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { popularSearches, searchContent } from "../lib/search";

const links = [
  ["Research", "/research"],
  ["Conferences", "/conferences"],
  ["All Articles", "/articles"],
  ["About", "/about"],
  ["My workspace", "/dashboard"],
];

export default function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchDialogRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchResults = searchContent(searchQuery);

  useEffect(() => {
    const dialog = searchDialogRef.current;
    if (!dialog) return;

    if (searchOpen && !dialog.open) {
      dialog.showModal();
      searchInputRef.current?.focus();
    } else if (!searchOpen && dialog.open) {
      dialog.close();
    }

    if (!searchOpen) return;

    function handleEscape(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        setSearchOpen(false);
      }
    }

    document.addEventListener("keydown", handleEscape, true);
    return () => document.removeEventListener("keydown", handleEscape, true);
  }, [searchOpen]);

  function closeMenu() {
    setMenuOpen(false);
  }

  function closeSearch() {
    setSearchOpen(false);
  }

  return (
    <header className={`site-header${menuOpen ? " is-open" : ""}`}>
      <a href="/" className="brand" onClick={closeMenu}>
        <Image
          className="brand-logo"
          src="/rri-logo.png"
          alt=""
          width={58}
          height={58}
          priority
        />
        <span>River Research Institute</span>
      </a>
      <button
        className="mobile-menu-toggle"
        type="button"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        aria-controls="site-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </button>
      <nav className="site-nav" id="site-navigation" aria-label="Main navigation">
        {links.map(([label, href]) => (
          <a href={href} key={href} onClick={closeMenu}>{label}</a>
        ))}
        <button
          aria-controls="site-search-dialog"
          aria-expanded={searchOpen}
          aria-haspopup="dialog"
          className="nav-search"
          onClick={() => {
            closeMenu();
            setSearchOpen(true);
          }}
          type="button"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.2 4.2" />
          </svg>
          Search
        </button>
        <a className="button button--nav" href="/auth" onClick={closeMenu}>
          Sign in
          <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="3.25" />
            <path d="M5.5 20a6.5 6.5 0 0 1 13 0" />
          </svg>
        </a>
      </nav>
      <dialog
        aria-labelledby="search-dialog-title"
        className="search-dialog"
        id="site-search-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeSearch();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeSearch();
        }}
        onClose={closeSearch}
        ref={searchDialogRef}
      >
        <div className="search-dialog-panel">
          <div className="search-dialog-heading">
            <h2 id="search-dialog-title">Search the institute</h2>
            <button
              aria-label="Close search"
              className="search-dialog-close"
              onClick={closeSearch}
              type="button"
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <form
            action="/search"
            className="search-dialog-form"
            method="get"
            role="search"
          >
            <label className="visually-hidden" htmlFor="nav-site-search">
              Search research, conferences and topics
            </label>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.2 4.2" />
            </svg>
            <input
              autoComplete="off"
              id="nav-site-search"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search research, conferences and topics"
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              name="q"
            />
            <kbd>ESC</kbd>
            <button className="visually-hidden" type="submit">
              Search all results
            </button>
          </form>
          <div className="search-dialog-content" aria-live="polite">
            {searchQuery.trim() ? (
              searchResults.length ? (
                <>
                  <p className="search-dialog-label">
                    {searchResults.length} {searchResults.length === 1 ? "result" : "results"}
                  </p>
                  <div className="search-dialog-results">
                    {searchResults.slice(0, 5).map((result) => (
                      <a
                        className="search-dialog-result"
                        href={result.href}
                        key={`${result.type}-${result.title}`}
                        onClick={closeSearch}
                      >
                        <span className="search-dialog-result-type">{result.type}</span>
                        <span className="search-dialog-result-title">{result.title}</span>
                        <span className="search-dialog-result-details">{result.details}</span>
                        <span aria-hidden="true" className="search-dialog-result-arrow">↗</span>
                      </a>
                    ))}
                  </div>
                  <a
                    className="search-dialog-all"
                    href={`/search?q=${encodeURIComponent(searchQuery.trim())}`}
                    onClick={closeSearch}
                  >
                    View all results <span aria-hidden="true">→</span>
                  </a>
                </>
              ) : (
                <p className="search-dialog-empty">
                  No matches yet. Try “river”, “wetlands” or “climate”.
                </p>
              )
            ) : (
              <>
                <p className="search-dialog-label">Popular searches</p>
                <div className="search-dialog-suggestions">
                  {popularSearches.map((term) => (
                    <button
                      key={term}
                      onClick={() => setSearchQuery(term)}
                      type="button"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </dialog>
    </header>
  );
}
