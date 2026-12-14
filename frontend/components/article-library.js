"use client";

import { useMemo, useState } from "react";

export default function ArticleLibrary({ articles }) {
  const [query, setQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState("All topics");
  const topics = ["All topics", ...new Set(articles.map(({ category }) => category))];
  const filteredArticles = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return articles.filter((article) => {
      const matchesTopic =
        activeTopic === "All topics" || article.category === activeTopic;
      const searchableText = [
        article.title,
        article.summary,
        article.authors,
        article.category,
        ...article.keywords,
      ]
        .join(" ")
        .toLowerCase();
      return matchesTopic && searchableText.includes(normalizedQuery);
    });
  }, [activeTopic, articles, query]);

  return (
    <section aria-labelledby="latest-articles-heading" className="article-library page-width">
      <div className="article-library-heading">
        <div>
          <p className="eyebrow">Explore the collection</p>
          <h2 id="latest-articles-heading">Latest articles</h2>
        </div>
        <label className="article-search">
          <span className="visually-hidden">Search articles</span>
          <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path d="m16 16 4.2 4.2" />
          </svg>
          <input
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search title, topic or keyword"
            type="search"
            value={query}
          />
        </label>
      </div>

      <div aria-label="Filter articles by topic" className="article-topic-filters" role="group">
        {topics.map((topic) => (
          <button
            aria-pressed={activeTopic === topic}
            className={activeTopic === topic ? "is-active" : ""}
            key={topic}
            onClick={() => setActiveTopic(topic)}
            type="button"
          >
            {topic}
          </button>
        ))}
      </div>

      <div className="article-library-layout">
        <div className="article-results">
          <p aria-live="polite" className="article-results-count">
            {filteredArticles.length}{" "}
            {filteredArticles.length === 1 ? "article" : "articles"}
          </p>
          {filteredArticles.length ? (
            <div className="article-results-list">
              {filteredArticles.map((article) => (
                <article className="article-list-card" key={article.slug}>
                  <div className="article-list-meta">
                    <span className="article-category">{article.category}</span>
                    <time dateTime={article.publishedAt}>{article.publishedLabel}</time>
                  </div>
                  <h3>
                    <a href={`/articles/${article.slug}`}>{article.title}</a>
                  </h3>
                  <p className="article-list-summary">{article.summary}</p>
                  <div className="article-byline">
                    <span>{article.authors}</span>
                    <span>{article.readingTime}</span>
                    <span>RRI Editorial Board</span>
                  </div>
                  <div className="article-list-actions">
                    <a className="text-link" href={`/articles/${article.slug}`}>
                      Read article <span aria-hidden="true">→</span>
                    </a>
                    <a className="article-download-link" download href={article.pdfUrl}>
                      Download PDF <span aria-hidden="true">↓</span>
                    </a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="article-empty-state">
              <h3>No matching articles</h3>
              <p>Try a different title, topic or keyword.</p>
            </div>
          )}
        </div>

        <aside aria-label="About the RRI Editorial Board" className="article-editorial-card">
          <span aria-hidden="true" className="article-editorial-mark">RRI</span>
          <p className="eyebrow">Editorially reviewed</p>
          <h3>Research for healthier rivers and communities.</h3>
          <p>
            The RRI Editorial Board brings research and perspectives into a
            shared conversation about the future of rivers.
          </p>
          <p className="article-preview-note">
            Preview collection: these sample articles and PDFs are static.
            Editorial publishing tools will be added in a future update.
          </p>
        </aside>
      </div>
    </section>
  );
}
