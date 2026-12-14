import { articles, conferences, disciplines, researchStories } from "./content";

export const searchItems = [
  ...articles.map((article) => ({
    type: "Article",
    title: article.title,
    details: `${article.category} · ${article.authors} · ${article.publishedLabel}`,
    searchText: `${article.title} ${article.category} ${article.authors} ${article.summary} ${article.keywords.join(" ")}`,
    href: `/articles/${article.slug}`,
  })),
  ...researchStories.map((story) => ({
    type: "Research",
    title: story.title,
    details: `${story.category} · ${story.author} · ${story.date}`,
    searchText: `${story.title} ${story.category} ${story.author}`,
    href: "/research",
  })),
  ...conferences.map((conference) => ({
    type: "Conference",
    title: conference.title,
    details: `${conference.location} · ${conference.date} · ${conference.theme}`,
    searchText: `${conference.title} ${conference.location} ${conference.theme} ${conference.category}`,
    href: "/conferences",
  })),
  ...disciplines.map(([, title, description]) => ({
    type: "Research area",
    title,
    details: description,
    searchText: `${title} ${description}`,
    href: "/research",
  })),
];

export const popularSearches = [
  "river restoration",
  "wetlands",
  "climate resilience",
  "conferences",
];

export function searchContent(query) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];

  return searchItems.filter((item) =>
    `${item.title} ${item.details} ${item.searchText}`
      .toLowerCase()
      .includes(normalizedQuery),
  );
}
