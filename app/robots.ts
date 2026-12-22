import type { MetadataRoute } from "next";
import { site } from "@/lib/city-pages";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/", "/api/img/"], disallow: ["/api/", "/admin", "/dashboard", "/account"] }, sitemap: site("/sitemap.xml") };
}
