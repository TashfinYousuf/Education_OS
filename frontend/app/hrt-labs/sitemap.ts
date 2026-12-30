import type { MetadataRoute } from "next";

const siteUrl = "https://hrtlabs.educationosbd.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ["", "/#mission", "/#research", "/#portfolio", "/#principles"];
  return routes.map((route) => ({
    url: route.startsWith("/#") ? `${siteUrl}/${route}` : `${siteUrl}${route}`,
    changeFrequency: "monthly",
    priority: route === "" ? 1 : 0.6,
  }));
}
