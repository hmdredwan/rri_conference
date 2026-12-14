import ArticleLibrary from "../../components/article-library";
import { articles } from "../../lib/content";

export const metadata = {
  title: "All Articles | River Research Institute",
  description:
    "Browse sample research articles and perspectives from the River Research Institute Editorial Board.",
};

export default function ArticlesPage() {
  return (
    <main className="articles-archive">
      <section className="page-hero page-hero--articles articles-hero">
        <div className="page-width page-hero-content articles-hero-content">
          <p className="eyebrow eyebrow--light">River Research Institute publications</p>
          <h1>All Articles</h1>
          <p>
            Explore research, perspectives and ideas for healthier rivers and
            thriving communities.
          </p>
          <div className="articles-archive-note">
            <span>Editorial collection preview</span>
            <span>Static sample articles .</span>
          </div>
        </div>
      </section>
      <ArticleLibrary articles={articles} />
    </main>
  );
}
