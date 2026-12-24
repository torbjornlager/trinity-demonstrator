'use strict';
const fs = require('node:fs');
const path = require('node:path');
const parse5 = require('parse5');
const {minify} = require('terser');
const {gzipSync} = require('node:zlib');

// Never re-encode the embedded WASM bytes or reprocess vendor bundles.
const skip = /(?:\.min|\.prod|\.bundled)\.js$|\/(?:swipl-bundle|babylon-9\.40\.0)\.js$/;
const stats = {scripts:0, inline:0, original:0, minified:0, gzipBefore:0, gzipAfter:0};
async function compact(source, inline) {
  const {code} = await minify(source, {
    compress: true, mangle: true, keep_fnames:true, keep_classnames:true,
    format: {comments:'some', inline_script:true}
  });
  stats[inline ? 'inline' : 'scripts']++;
  stats.original += Buffer.byteLength(source);
  stats.minified += Buffer.byteLength(code);
  return code;
}
async function html(source) {
  const edits = [];
  function visit(n) {
    if (n.tagName === 'script') {
      const attr = Object.fromEntries(n.attrs.map(a => [a.name, a.value]));
      const loc = n.sourceCodeLocation;
      if (!('src' in attr) && loc?.endTag &&
          /^(?:module|(?:text|application)\/javascript)?$/i.test(attr.type || '')) {
        edits.push([loc.startTag.endOffset, loc.endTag.startOffset]);
      }
    }
    for (const child of n.childNodes || []) visit(child);
  }
  visit(parse5.parse(source, {sourceCodeLocationInfo:true}));
  // Retain original HTML, Vue templates, source examples and JSON verbatim.
  for (const [a,b] of edits.reverse()) {
    source = source.slice(0,a) + await compact(source.slice(a,b),true) + source.slice(b);
  }
  return source;
}
async function walk(dir) {
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir,name);
    if (fs.statSync(file).isDirectory()) {await walk(file);continue;}
    if (!/\.(?:html|js)$/.test(file) || skip.test(file)) continue;
    const source = fs.readFileSync(file,'utf8');
    const code = name.endsWith('.html') ? await html(source) : await compact(source,false);
    stats.gzipBefore += gzipSync(source).length;
    stats.gzipAfter += gzipSync(code).length;
    if (code !== source) fs.writeFileSync(file,code);
  }
}
walk(process.argv[2]).then(()=>console.log(JSON.stringify(stats))).catch(e=>{console.error(e);process.exitCode=1;});
