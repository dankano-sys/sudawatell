/**
 * Extracts every eval'd webpack module from a dev chunk and vm-parses each
 * one to find which module's transformed source is invalid JS.
 * Usage: node scripts/find-bad-module.mjs <chunkUrl>
 */
import vm from "node:vm";

const url = process.argv[2] || "http://localhost:3000/_next/static/chunks/app/layout.js";
const txt = await (await fetch(url)).text();

// Match: eval(__webpack_require__.ts("ESCAPED_MODULE_SOURCE"))
const re = /eval\(__webpack_require__\.ts\("((?:[^"\\]|\\.)*)"\)\)/g;
let m;
let i = 0;
let found = 0;
while ((m = re.exec(txt)) !== null) {
  i++;
  const raw = m[1];
  // Unescape the JS string literal to get the real module source
  let src;
  try {
    src = JSON.parse(`"${raw}"`);
  } catch (e) {
    console.log(`module #${i}: STRING-UNESCAPE FAIL (${String(e).slice(0, 60)})`);
    continue;
  }
  try {
    new vm.Script(src, { filename: `module-${i}.js` });
  } catch (e) {
    found++;
    const err = e;
    console.log(`\n=== module #${i}: SYNTAX ERROR ===`);
    console.log("msg:", err.message);
    const lines = src.split("\n");
    const ln = err.lineNumber || 1;
    for (let k = Math.max(0, ln - 3); k <= Math.min(lines.length - 1, ln + 1); k++) {
      console.log((k + 1 === ln ? ">> " : "   ") + (k + 1) + ": " + JSON.stringify(lines[k]?.slice(0, 140)));
    }
  }
}
console.log(`\nchecked ${i} eval'd modules, ${found} with syntax errors`);
