import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const destination = resolve(process.argv[2] ?? "_site");
const base = new URL(process.env.LEGION_SITE_BASE ?? "https://zerogemo.github.io/legion-mcp/");
if (base.protocol !== "https:" || !base.pathname.endsWith("/") || base.search || base.hash || base.username || base.password) {
  throw new Error("LEGION_SITE_BASE must be an HTTPS base ending in a slash");
}

const escape = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const absolute = (path) => new URL(path, base).href;
const readJson = async (path) => JSON.parse(await readFile(join(root, "site", path), "utf8"));
const sectors = await readJson("sector-content.json");
const guides = await readJson("guide-content.json");
const apps = ["procurement-intelligence","purchase-desk","kitchen-demand-planner","kitchen-margin-watch","kitchen-operations"];
const routes = ["", "privacy.html", ...apps.map((app) => app + "/")];
if ((await readdir(destination).catch((error) => {
  if (error.code === "ENOENT") return [];
  throw error;
})).length) throw new Error("Build destination must be empty");
await mkdir(destination, {recursive:true});

for (const name of ["index.html","privacy.html","404.html","suite.css"]) {
  await cp(join(root, "site", name), join(destination, name));
}
for (const name of [...apps, "shared"]) {
  await cp(join(root, "apps", name), join(destination, name), {recursive:true});
}

function metadata(path, description, alternates = []) {
  const title = path ? undefined : "LEGION Procurement Intelligence & Kitchen Operations";
  return [
    '<link rel="canonical" href="' + escape(absolute(path)) + '">',
    '<meta property="og:url" content="' + escape(absolute(path)) + '">',
    ...alternates.map(([language, route]) =>
      '<link rel="alternate" hreflang="' + language + '" href="' + escape(absolute(route)) + '">'),
    ...(title ? [softwareData(title, path, description)] : [])
  ].join("\n");
}

function softwareData(name, path, description) {
  const data = {"@context":"https://schema.org","@type":"SoftwareApplication",name,url:absolute(path),description,
    applicationCategory:"BusinessApplication",operatingSystem:"Web browser"};
  return '<script type="application/ld+json">' + JSON.stringify(data).replace(/</g,"\\u003c") + "</script>";
}

async function generate(path, {lang = "en", title, summary, markup, alternates}) {
  const prefix = "../".repeat(path.split("/").filter(Boolean).length);
  routes.push(path);
  const html = `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} | LEGION</title>
<meta name="description" content="${escape(summary)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(summary)}">
<meta property="og:type" content="website">
${metadata(path, summary, alternates)}
<link rel="stylesheet" href="${prefix}suite.css">
</head><body><main>
<nav><a href="${prefix}">LEGION</a>${Object.keys(guides).map((code) => `<a lang="${code}" href="${prefix}guides/${code}/">${{en:"English",fr:"Français",es:"Español"}[code]}</a>`).join("")}</nav>
<h1>${escape(title)}</h1><p>${escape(summary)}</p>
${markup(prefix)}
</main></body></html>\n`;
  await mkdir(join(destination,path), {recursive:true});
  await writeFile(join(destination,path,"index.html"),html);
}

for (const sector of sectors) {
  await generate("use-cases/" + sector.slug + "/", {
    ...sector,
    markup: (prefix) => '<h2>Try the workflow</h2><ol>' +
      sector.steps.map((step) => "<li>" + escape(step) + "</li>").join("") +
      '</ol><p>' + escape(sector.guide) + '</p><p><a href="' + prefix + sector.demo + '/">Open the fictional demo</a></p>'
  });
}
for (const [lang, guide] of Object.entries(guides)) {
  await generate("guides/" + lang + "/", {
    ...guide, lang, alternates:[...Object.keys(guides).map((code) => [code,"guides/" + code + "/"]),["x-default","guides/en/"]],
    markup: (prefix) => guide.sections.map(([title,text]) => "<h2>"+escape(title)+"</h2><p>"+escape(text)+"</p>").join("") +
      `<p><a href="${prefix}kitchen-operations/">${escape(guide.launch)}</a></p>`
  });
}

const appNames = {
  "procurement-intelligence":"LEGION Procurement Intelligence",
  "purchase-desk":"LEGION Purchase Desk",
  "kitchen-demand-planner":"LEGION Kitchen Demand Planner",
  "kitchen-margin-watch":"LEGION Kitchen Margin Watch",
  "kitchen-operations":"LEGION Kitchen Operations"
};
for (const route of routes.slice(0, apps.length + 2)) {
  const file = join(destination, route.endsWith(".html") ? route : route + "index.html");
  const source = await readFile(file, "utf8");
  const app = appNames[route.replace(/\/$/, "")];
  const description = /<meta name="description" content="([^"]+)"/.exec(source)?.[1] ?? "LEGION local-first tools and documentation.";
  const tags = [metadata(route, description)];
  if (app) {
    tags.push('<meta property="og:title" content="' + escape(app) + '">');
    tags.push('<meta property="og:description" content="' + escape(description) + '">');
    tags.push(softwareData(app, route, description));
  }
  let html = source.replace("</head>", tags.join("\n") + "\n</head>");
  if (route === "") {
    const links = sectors.map((sector) => `<li><a href="./use-cases/${sector.slug}/">${escape(sector.title)}</a></li>`).join("");
    html = html.replace("<!-- SECTOR_LINKS -->", links);
  }
  await writeFile(file,html);
}
await writeFile(join(destination,"sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  routes.map((path) => "  <url><loc>" + escape(absolute(path)) + "</loc></url>").join("\n") + "\n</urlset>\n");
await writeFile(join(destination,"robots.txt"), "User-agent: *\nAllow: /\nSitemap: " + absolute("sitemap.xml") + "\n");
await writeFile(join(destination,"llms.txt"), "# LEGION\n\nLocal browser tools for quote comparison and kitchen operations.\n\n" +
  routes.filter((route) => route.endsWith("/")).map((route) => "- [" + route.replace(/\/$/,"") + "](" + absolute(route) + ")").join("\n") + "\n");
await writeFile(join(destination,".nojekyll"), "");
console.log("Built " + routes.length + " indexable routes at " + relative(root,destination).split(sep).join("/"));
