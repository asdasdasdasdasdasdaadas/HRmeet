import { templates } from "./vacancyTemplates.js";
import { defineConfig } from "vite";
import { jobs } from "./data.js";

import { card, esc, amount } from "./server/card.mjs";
const templateCards = Object.entries(templates)
  .map(
    ([id, t]) =>
      `<div id="${id}"><h3>${esc(t.title)}</h3>
   <strong>${amount(t.min / 1000)} – ${amount(t.max / 1000)} ₽ на руки</strong>
   <p>${esc([t.location, t.contract, t.mode].join(" · "))}</p>
   ${t.details
     .split("\n\n")
     .map((p) => `<p>${esc(p)}</p>`)
     .join("")}</div>`,
  )
  .join("\n");
const origin = process.env.SITE_URL && new URL(process.env.SITE_URL).origin;
export default defineConfig({
  build: {
    rolldownOptions: {
      input: ["index.html", "rabota/index.html", "rabotodatelyam/index.html"],
    },
  },
  plugins: [
    {
      name: "public-jobs",
      generateBundle() {
        if (!origin) return;
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${origin}/</loc></url>
<url><loc>${origin}/rabota/</loc></url>
<url><loc>${origin}/rabotodatelyam/</loc></url>
</urlset>`,
        });
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source: `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
        });
      },
      transformIndexHtml(html, ctx) {
        const page = ctx.filename.match(
          /\/(rabota|rabotodatelyam)\/index\.html$/,
        )?.[1];
        if (origin)
          html = html.replace(
            'content="/share-',
            'content="' + origin + "/share-",
          );
        if (!page) return html;
        return html
          .replace("<!--templates-->", templateCards)
          .replace("<!--jobs-->", jobs.map(card).join("\n"))
          .replace(
            "<!--canonical-->",
            origin
              ? `<link rel="canonical" href="${origin}/${page}/"><meta property="og:url" content="${origin}/${page}/">`
              : "",
          );
      },
    },
  ],
});
