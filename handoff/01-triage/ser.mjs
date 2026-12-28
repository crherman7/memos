import { parseMarkdown, serializeMarkdown, parseAst, inlineNodesText } from "/home/agent/workspace/web/node_modules/@usememos/editor/dist/index.js";
const texts = ["Call the dentist [urgent] before Friday","ticket [ABC-12]","a < b","x <div>","about ~5 min","a*b","snake_case","_x_","back\\slash","a `code` b","R&D &amp;","#tag","1. not list","# h","a | b","https://x.io/a_b~c","![x]","$5"];
for (const t of texts) {
  const doc = parseMarkdown("placeholder");
  const b = structuredClone(doc.blocks[0]);
  // replace paragraph text with literal typed text
  const walk = (o) => { for (const k of Object.keys(o)) { if (o[k] === "placeholder") o[k] = t; else if (o[k] && typeof o[k] === "object") walk(o[k]); } };
  walk(b);
  console.log(JSON.stringify(t), "=>", JSON.stringify(serializeMarkdown({ ...doc, blocks: [b] })));
}
