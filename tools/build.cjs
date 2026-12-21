// Build a fully offline, editable, self-exporting file without a bundler.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root,f), "utf8");
const data = JSON.parse(read("samples/points.json"));
data.data = "data:image/jpeg;base64," + fs.readFileSync(path.join(root,"samples/tissue.jpg")).toString("base64");
data.mode = "tour";
data.example = true;
const inline = ["web/icons.js","web/case.js","web/app.js","web/tour.js","web/regions.js"].map(read).join("\n");
if (/<\/script/i.test(inline)) throw Error("Unsafe inline script terminator");
const fields = {
  CSS: read("web/style.css"), APP: inline,
  LICENSE: read("LICENSE") + "\n" + read("web/lucide.LICENSE"),
  DATA: JSON.stringify(data).replaceAll("<","\\u003c")
};
const html = read("web/studio.html").replace(/@@(\w+)@@/g,(_,key)=>fields[key]);
fs.writeFileSync(path.join(root,"index.html"),html);

const demo = JSON.stringify(JSON.parse(read("samples/demo.case.json")));
const demoHash = require("node:crypto").createHash("sha256").update(demo).digest("hex");
const reviewApp = ["web/icons.js","web/case.js","web/review.js"].map(read).join("\n");
if (/<\/script/i.test(reviewApp)) throw Error("Unsafe inline script terminator");
const reviewFields = {
  CSS: fields.CSS + "\n" + read("web/review.css"),
  APP: 'const publicDemoHash="'+demoHash+'";\n'+reviewApp,
  DATA:demo.replaceAll("<","\\u003c"), LICENSE:fields.LICENSE
};
fs.writeFileSync(path.join(root,"review.html"),
  read("web/review.html").replace(/@@(\w+)@@/g,(_,key)=>reviewFields[key]));
