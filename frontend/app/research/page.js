import { disciplines, researchStories } from "../../lib/content";

export const metadata = {
  title: "Research | River Research Institute",
  description:
    "Explore river science, freshwater ecology, water and society, and climate resilience.",
};

export default function ResearchPage() {
  return (
    <main className="inner-page">
      <section className="page-hero page-hero--research">
        <div className="page-width page-hero-content">
          <p className="eyebrow eyebrow--light">Research at RRI</p>
          <h1>Curiosity that flows into action.</h1>
          <p>
            We connect rigorous science with the knowledge and experience of
            people who live and work alongside rivers.
          </p>
          <a className="button button--coral" href="#research-areas">
            Explore our research <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section className="page-width inner-section" id="research-areas">
        <div className="section-heading">
          <div>
            <p className="eyebrow">A connected field of view</p>
            <h2>Explore our research areas</h2>
          </div>
          <p className="section-description">
            Rivers don’t follow disciplinary lines. Neither should the work
            that helps them thrive.
          </p>
        </div>
        <div className="topic-grid">
          {disciplines.map(([number, name, description]) => (
            <article className="topic-card" key={name}>
              <span className="topic-number">{number}</span>
              <h3>{name}</h3>
              <p>{description}</p>
              <a className="text-link" href="#latest-research">
                Explore this field <span aria-hidden="true">↗</span>
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="research-section" id="latest-research">
        <div className="page-width">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Ideas into impact</p>
              <h2>From the research community</h2>
            </div>
          </div>
          <div className="story-grid">
            {researchStories.map((story) => (
              <article className="story-card" key={story.title}>
                <a className="story-image-wrap" href="/research#latest-research">
                  <img src={story.image} alt={story.imageAlt} />
                  <span className="image-arrow" aria-hidden="true">↗</span>
                </a>
                <div className="story-content">
                  <p className="eyebrow">{story.category}</p>
                  <h3><a href="/research#latest-research">{story.title}</a></h3>
                  <p className="story-meta">{story.author} <span>·</span> {story.date}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="inner-cta page-width">
        <div>
          <p className="eyebrow eyebrow--light">Research is better together</p>
          <h2>Bring your next big question to the table.</h2>
        </div>
        <a className="button button--coral" href="/conferences">
          Meet the community <span aria-hidden="true">↗</span>
        </a>
      </section>
    </main>
  );
}
