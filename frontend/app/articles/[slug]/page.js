import { notFound } from "next/navigation";
import { articles } from "../../../lib/content";

export const dynamicParams = false;

export function generateStaticParams() {
  return articles.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const article = articles.find((item) => item.slug === slug);
  if (!article) return { title: "Article not found | River Research Institute" };

  return {
    title: `${article.title} | River Research Institute`,
    description: article.summary,
  };
}

export default async function ArticleDetailPage({ params }) {
  const { slug } = await params;
  const article = articles.find((item) => item.slug === slug);
  if (!article) notFound();

  return (
    <main className="article-detail-page">
      <div className="page-width article-detail-shell">
        <nav aria-label="Breadcrumb" className="article-breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <a href="/articles">All Articles</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{article.title}</span>
        </nav>

        <header className="article-detail-header">
          <div className="article-detail-labels">
            <span className="article-category">{article.category}</span>
            <span className="article-type">{article.type}</span>
          </div>
          <h1>{article.title}</h1>
          <p className="article-detail-summary">{article.summary}</p>
          <div className="article-detail-byline">
            <span>By {article.authors}</span>
            <span>Published {article.publishedLabel}</span>
            <span>{article.readingTime}</span>
          </div>
          <div className="article-detail-actions">
            <a className="button button--dark" download href={article.pdfUrl}>
              Download full paper (PDF)
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
              </svg>
            </a>
            <a className="article-back-link" href="/articles">
              Browse all articles <span aria-hidden="true">→</span>
            </a>
          </div>
          <p className="article-sample-disclaimer">
            Sample article for the RRI publications preview. It is illustrative
            content, not a report of completed research.
          </p>
        </header>

        <div className="article-detail-layout">
          <article className="article-body">
            <section className="article-abstract">
              <p className="eyebrow">Overview</p>
              <h2>Abstract</h2>
              <p>{article.abstract}</p>
            </section>
            {article.sections.map((section) => (
              <section className="article-body-section" key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}
            <section className="article-keywords">
              <h2>Keywords</h2>
              <div>
                {article.keywords.map((keyword) => (
                  <span key={keyword}>{keyword}</span>
                ))}
              </div>
            </section>
          </article>

          <aside className="article-publication-card">
            <p className="eyebrow">Publication details</p>
            <dl>
              <div>
                <dt>Article ID</dt>
                <dd>{article.articleId}</dd>
              </div>
              <div>
                <dt>Published</dt>
                <dd>{article.publishedLabel}</dd>
              </div>
              <div>
                <dt>Published by</dt>
                <dd>{article.editor}</dd>
              </div>
              <div>
                <dt>Article type</dt>
                <dd>{article.type}</dd>
              </div>
            </dl>
            <a className="article-sidebar-download" download href={article.pdfUrl}>
              Download paper (PDF) <span aria-hidden="true">↓</span>
            </a>
          </aside>
        </div>
      </div>
    </main>
  );
}
