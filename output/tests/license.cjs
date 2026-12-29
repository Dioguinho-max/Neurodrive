'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8').replaceAll('\r\n', '\n');
const sections = read('LICENSE').trim().split(/\n-{10,}\n/);
assert.equal(sections.length, 2);
for (const [index, page] of ['termos', 'terms'].entries()) {
  const html = read('output/' + page + '.html');
  const paragraphs = sections[index].trim().split('\n\n').slice(1);
  const license = html.match(/<section id="(?:conteudo|content)">([\s\S]*?)<\/section>/)[1];
  const text = [...license.matchAll(/<p>(.*?)<\/p>/g)].map(m => m[1].replace(/<[^>]*>/g, ''));
  assert.deepEqual(text.slice(0, paragraphs.length), paragraphs, page + ' must match LICENSE');
  assert.match(read(index ? 'README.en.md' : 'README.md'), /\]\(LICENSE\)/);
}
assert.equal(JSON.parse(read('package.json')).license, 'SEE LICENSE IN LICENSE');
console.log('OK: proprietary license matches PT/EN terms and both README links.');
