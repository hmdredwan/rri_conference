export const metadata = {
  title: "About | River Research Institute",
  description:
    "Learn about the River Research Institute and our work for healthy rivers and thriving communities.",
};

const principles = [
  {
    number: "01",
    title: "Evidence with purpose",
    description:
      "We champion independent research that helps people make informed decisions.",
  },
  {
    number: "02",
    title: "Knowledge is shared",
    description:
      "We bring scientific, local and lived experience into the same conversation.",
  },
  {
    number: "03",
    title: "Progress is collective",
    description:
      "We build partnerships that carry good ideas from research into practice.",
  },
];

export default function AboutPage() {
  return (
    <main className="inner-page">
      <section className="page-hero page-hero--about">
        <div className="page-width page-hero-content">
          <p className="eyebrow eyebrow--light">About the institute</p>
          <h1>Healthy rivers. Thriving communities.</h1>
          <p>
            We’re an independent community bringing people together around the
            science, stories and solutions our rivers need.
          </p>
          <a className="button button--coral" href="#our-purpose">
            What guides us <span aria-hidden="true">↓</span>
          </a>
        </div>
      </section>

      <section className="page-width inner-section about-purpose" id="our-purpose">
        <div>
          <p className="eyebrow">Our purpose</p>
          <h2>Make room for better questions — and better answers.</h2>
        </div>
        <div className="about-copy">
          <p>
            Rivers connect landscapes and lives. The questions that shape
            their futures are complex, and no single discipline or community
            can answer them alone.
          </p>
          <p>
            The River Research Institute creates space for researchers,
            practitioners and communities to meet, exchange ideas and move
            useful knowledge forward.
          </p>
          <a className="text-link" href="/research">
            Explore our research <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>

      <section className="principles-section">
        <div className="page-width">
          <div className="section-heading">
            <div>
              <p className="eyebrow">How we work</p>
              <h2>Our shared principles</h2>
            </div>
          </div>
          <div className="principles-grid">
            {principles.map((principle) => (
              <article className="principle-card" key={principle.number}>
                <span>{principle.number}</span>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="about-community page-width">
        <div className="about-community-image" role="img" aria-label="River flowing through a forested mountain valley" />
        <div className="about-community-copy">
          <p className="eyebrow">A place for your perspective</p>
          <h2>Our community is stronger with you in it.</h2>
          <p>
            Join a conference, share your work or find collaborators working
            toward healthier watersheds.
          </p>
          <a className="button button--dark" href="/conferences">
            Meet the community <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
    </main>
  );
}
