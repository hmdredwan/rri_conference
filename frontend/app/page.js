"use client";

import { useEffect, useState } from "react";
import { conferences, disciplines, researchStories } from "../lib/content";
import { api } from "../lib/api";

const audiences = [
  {
    name: "Researchers",
    cards: [
      {
        title: "Share your research",
        description: "Bring your latest river science to a global conversation.",
        image: researchStories[0],
        href: "/auth",
      },
      {
        title: "Find a conference",
        description: "Meet peers working across freshwater disciplines.",
        image: researchStories[1],
        href: "/conferences",
      },
      {
        title: "Explore research areas",
        description: "Discover the questions shaping healthy watersheds.",
        image: researchStories[2],
        href: "/research",
      },
    ],
  },
  {
    name: "Editors & reviewers",
    cards: [
      {
        title: "Support trusted research",
        description: "Help good evidence reach the people who need it.",
        image: researchStories[1],
        href: "/auth",
      },
      {
        title: "Join a research community",
        description: "Connect with specialists across river science.",
        image: researchStories[2],
        href: "/research",
      },
      {
        title: "Meet at an event",
        description: "Exchange ideas with researchers and practitioners.",
        image: researchStories[0],
        href: "/conferences",
      },
    ],
  },
  {
    name: "Community partners",
    cards: [
      {
        title: "Bring local knowledge",
        description: "Help research reflect the lives shaped by rivers.",
        image: researchStories[2],
        href: "/about",
      },
      {
        title: "Find shared interests",
        description: "Explore work on water, ecology and resilience.",
        image: researchStories[1],
        href: "/research",
      },
      {
        title: "Start a conversation",
        description: "Meet collaborators at an upcoming conference.",
        image: researchStories[0],
        href: "/conferences",
      },
    ],
  },
];

const quickLinkGroups = [
  {
    title: "Research & discovery",
    links: [
      ["Explore research", "/research"],
      ["Search the institute", "/search"],
    ],
  },
  {
    title: "Conferences",
    links: [
      ["Upcoming conferences", "#conferences"],
      ["Browse all conferences", "/conferences"],
    ],
  },
  {
    title: "For researchers",
    links: [
      ["Submit your research", "/auth"],
      ["Find your community", "/about"],
    ],
  },
  {
    title: "Your RRI workspace",
    links: [
      ["Sign in", "/auth"],
      ["Open your workspace", "/dashboard"],
    ],
  },
];

export default function Home() {
  const [query, setQuery] = useState("");
  const [activeAudience, setActiveAudience] = useState(audiences[0].name);
  const [heroSlides, setHeroSlides] = useState([]);
  const [heroSlidesLoaded, setHeroSlidesLoaded] = useState(false);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroInteracting, setHeroInteracting] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(true);
  const selectedAudience = audiences.find(({ name }) => name === activeAudience);
  const featuredConference = conferences[0];
  const featuredConferenceImage = researchStories[2];
  const featuredResearch = researchStories[0];
  const supportingResearch = researchStories.slice(1);
  const activeHeroSlide = heroSlides[heroSlideIndex];
  const filteredConferences = conferences.filter((conference) =>
    `${conference.title} ${conference.location} ${conference.theme}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  useEffect(() => {
    let cancelled = false;
    api("hero-slides")
      .then((slides) => {
        if (!Array.isArray(slides)) throw new Error("Homepage hero slides returned an invalid response.");
        if (!cancelled) {
          setHeroSlides(slides);
          setHeroSlidesLoaded(true);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Could not load homepage hero slides.", error);
          setHeroSlides([]);
          setHeroSlidesLoaded(true);
        }
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setPrefersReducedMotion(motionPreference.matches);
    updateMotionPreference();
    motionPreference.addEventListener("change", updateMotionPreference);
    return () => motionPreference.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    if (heroSlides.length < 2 || heroPaused || heroInteracting || prefersReducedMotion) return undefined;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((current) => (current + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroInteracting, heroPaused, heroSlides.length, prefersReducedMotion]);

  function moveHeroSlide(offset) {
    setHeroSlideIndex((current) => (current + offset + heroSlides.length) % heroSlides.length);
  }

  return (
    <>
      <section className="hero">
        <div className={`hero-image${heroSlidesLoaded && !activeHeroSlide ? " has-fallback" : ""}`}>
          {activeHeroSlide && (
            <img
              alt={activeHeroSlide.alt_text}
              className="hero-slide-image"
              fetchPriority="high"
              key={activeHeroSlide.id}
              loading="eager"
              src={activeHeroSlide.image_url}
            />
          )}
        </div>
        <div className="hero-shade" aria-hidden="true" />
        {heroSlides.length > 1 && (
          <div
            aria-label="Homepage hero image controls"
            className="hero-slider-controls"
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setHeroInteracting(false);
            }}
            onFocusCapture={() => setHeroInteracting(true)}
            onMouseEnter={() => setHeroInteracting(true)}
            onMouseLeave={() => setHeroInteracting(false)}
            role="group"
          >
            <button aria-label="Previous image" onClick={() => moveHeroSlide(-1)} type="button">‹</button>
            <div className="hero-slider-dots">
              {heroSlides.map((slide, index) => (
                <button
                  aria-label={`Show image ${index + 1}`}
                  aria-pressed={index === heroSlideIndex}
                  className={index === heroSlideIndex ? "is-active" : ""}
                  key={slide.id}
                  onClick={() => setHeroSlideIndex(index)}
                  type="button"
                />
              ))}
            </div>
            <button aria-label="Next image" onClick={() => moveHeroSlide(1)} type="button">›</button>
            {!prefersReducedMotion && (
              <button
                aria-label={heroPaused ? "Play slideshow" : "Pause slideshow"}
                aria-pressed={heroPaused}
                className="hero-slider-pause"
                onClick={() => setHeroPaused((paused) => !paused)}
                type="button"
              >
                {heroPaused ? "Play" : "Pause"}
              </button>
            )}
          </div>
        )}
        <div className="hero-layout page-width">
          <div className="hero-content">
            <p className="eyebrow eyebrow--light">River Research Institute</p>
            <h1>Better river science. Brighter shared futures.</h1>
            <p className="hero-description">
              Bringing researchers, communities and decision-makers together to
              understand our rivers — and help them thrive.
            </p>
            <div className="hero-actions">
              <a className="button button--hero" href="/auth">
                Submit your research <span aria-hidden="true">↗</span>
              </a>
              <a className="text-link text-link--light" href="/conferences">
                Explore conferences <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
          <a
            aria-label={`View featured conference: ${featuredConference.title}`}
            className="hero-event-card"
            href="/conferences"
          >
            <div className="hero-event-image">
              <img src={featuredConferenceImage.image} alt="" />
              <span className="hero-event-label">Featured conference</span>
            </div>
            <div className="hero-event-copy">
              <p className="hero-event-date">{featuredConference.date}</p>
              <h2>{featuredConference.title}</h2>
              <div className="hero-event-details">
                <span>{featuredConference.location}</span>
                <span>Abstract deadline: {featuredConference.deadline}</span>
              </div>
              <span className="hero-event-link">
                Explore conference <span aria-hidden="true">↗</span>
              </span>
            </div>
          </a>
        </div>
        <div className="hero-caption">
          <span>Independent thinking for a water-secure world</span>
        </div>
        <div className="hero-stats" aria-label="River Research Institute at a glance">
          <div><strong>03</strong><span>upcoming conferences</span></div>
          <div><strong>04</strong><span>research areas</span></div>
          <div><strong>01</strong><span>connected community</span></div>
        </div>
      </section>

      <main>
        <section className="audience-section">
          <div className="page-width">
            <div className="audience-heading">
              <div>
                <p className="eyebrow">Find your place in the conversation</p>
                <h2>How would you like to take part?</h2>
              </div>
              <div className="audience-tabs" role="tablist" aria-label="Choose your role">
                {audiences.map(({ name }) => (
                  <button
                    aria-selected={activeAudience === name}
                    className={activeAudience === name ? "is-active" : ""}
                    key={name}
                    onClick={() => setActiveAudience(name)}
                    role="tab"
                    type="button"
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="audience-grid" role="tabpanel">
              {selectedAudience.cards.map((card) => (
                <article className="audience-card" key={card.title}>
                  <a className="audience-image" href={card.href}>
                    <img src={card.image.image} alt={card.image.imageAlt} />
                    <span className="image-arrow" aria-hidden="true">↗</span>
                  </a>
                  <div className="audience-card-copy">
                    <h3><a href={card.href}>{card.title}</a></h3>
                    <p>{card.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="research-section" id="research">
          <div className="page-width">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Ideas into impact</p>
                <h2>Research for the real world</h2>
              </div>
              <a className="text-link" href="/research">
                Discover our research <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="research-feature-grid">
              <article className="research-featured-card">
                <a className="research-featured-image" href="/research">
                  <img src={featuredResearch.image} alt={featuredResearch.imageAlt} />
                  <span className="research-featured-label">Featured research</span>
                  <span className="image-arrow" aria-hidden="true">↗</span>
                </a>
                <div className="research-featured-content">
                  <p className="eyebrow">{featuredResearch.category}</p>
                  <h3><a href="/research">{featuredResearch.title}</a></h3>
                  <p className="research-featured-description">
                    Long-term river monitoring helps researchers understand how waterways change
                    and what that means for healthy ecosystems and communities.
                  </p>
                  <div className="research-featured-meta">
                    <span>{featuredResearch.author}</span>
                    <span>{featuredResearch.date}</span>
                  </div>
                  <a className="text-link" href="/research">
                    Read research story <span aria-hidden="true">→</span>
                  </a>
                </div>
              </article>
              <div className="research-supporting-stories">
                {supportingResearch.map((story) => (
                  <article className="research-supporting-card" key={story.title}>
                    <a className="research-supporting-image" href="/research">
                      <img src={story.image} alt={story.imageAlt} />
                      <span className="image-arrow" aria-hidden="true">↗</span>
                    </a>
                    <div className="research-supporting-content">
                      <p className="eyebrow">{story.category}</p>
                      <h3><a href="/research">{story.title}</a></h3>
                      <p className="story-meta">{story.author} <span>·</span> {story.date}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="conference-section page-width" id="conferences">
          <div className="section-heading conference-heading">
            <div>
              <p className="eyebrow">Meet, exchange, make a difference</p>
              <h2>Upcoming conferences</h2>
            </div>
            <label className="search-field">
              <span className="visually-hidden">Search conferences</span>
              <span className="search-icon" aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search conferences"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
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
                    0{conference.id}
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
                  <a href="/auth" aria-label={`Learn more about ${conference.title}`}>
                    ↗
                  </a>
                </div>
              </article>
            ))}
            {!query.trim() && (
              <article className="conference-card conference-card--explore">
                <div className="conference-card-top">
                  <span className="conference-tag">Explore more</span>
                  <span className="conference-number">04</span>
                </div>
                <div className="conference-explore-content">
                  <p className="conference-theme">Find your next conversation</p>
                  <h3>More ways to connect through river science.</h3>
                  <p>Browse the full calendar of conferences, calls for papers and community events.</p>
                </div>
                <div className="conference-card-bottom">
                  <span>All conferences and events</span>
                  <a href="/conferences" aria-label="Browse all conferences">↗</a>
                </div>
              </article>
            )}
            {!filteredConferences.length && (
              <p className="empty-state">No conferences match “{query}”. Try another search.</p>
            )}
          </div>
          <div className="conference-footer">
            <p>Have work to share? Find your people here.</p>
            <a className="button button--dark" href="/auth">
              Submit your research <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>

        <section className="discipline-section">
          <div className="page-width discipline-layout">
            <div className="discipline-intro">
              <p className="eyebrow eyebrow--light">Many perspectives. One current.</p>
              <h2>Explore the questions shaping our water future.</h2>
              <p>
                Our community spans disciplines, borders and lived experience.
                There’s a place for your perspective.
              </p>
              <a className="text-link text-link--light" href="/auth">
                Find your community <span aria-hidden="true">↗</span>
              </a>
            </div>
            <div className="discipline-list">
              {disciplines.map(([number, name, description]) => (
                <a className="discipline-row" href="/research" key={name}>
                  <span className="discipline-number">{number}</span>
                  <span className="discipline-text">
                    <strong>{name}</strong>
                    <span>{description}</span>
                  </span>
                  <span className="discipline-arrow" aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="join-section page-width">
          <div className="join-mark" aria-hidden="true">River Research Institute<span>✳</span></div>
          <div>
            <p className="eyebrow">The river needs all of us</p>
            <h2>Bring your curiosity.<br />Let’s make waves.</h2>
          </div>
          <a className="button button--dark" href="/auth">
            Join the community <span aria-hidden="true">↗</span>
          </a>
        </section>
        <section className="quick-links-section" aria-labelledby="quick-links-title">
          <div className="page-width">
            <div className="quick-links-heading">
              <div>
                <p className="eyebrow">Keep exploring</p>
                <h2 id="quick-links-title">Quick links</h2>
              </div>
              <p>Find research, upcoming events and ways to take part in the river science community.</p>
            </div>
            <div className="quick-links-grid">
              {quickLinkGroups.map((group, index) => (
                <article className="quick-link-card" key={group.title}>
                  <span className="quick-link-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3>{group.title}</h3>
                  <ul>
                    {group.links.map(([label, href]) => (
                      <li key={label}>
                        <a href={href}>
                          {label}<span aria-hidden="true">↗</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
