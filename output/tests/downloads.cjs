'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('download.html');
const portable = "https://github.com/Dioguinho-max/Neurodrive/releases/download/portable-v2.0.0/NeuroDrive-Portable-2.0-x64.zip";
for (const doc of ["../README.md", "../README.en.md", "../JOGAR-NO-PENDRIVE.md"]) assert(read(doc).includes(portable),doc);
const files = [...html.matchAll(/class="download" href="([^"]+)"/g)].map(([,url]) => {
  if (url === portable) return url.split("/").pop();
  assert(url.startsWith('https://github.com/Dioguinho-max/Neurodrive/releases/download/desktop-v2.0.1/'));
  return url.split('/').pop();
});
const workflow = read('../.github/workflows/desktop.yml');
const windows = read('../scripts/windows/Setup.nsi');
assert.doesNotMatch(html, /--offline|NeuroDrive Offline/);
assert.doesNotMatch(windows, /CreateShortcut.*Offline/i);
for (const source of [html, read('../scripts/windows/Game.cs'), read('../scripts/desktop/modes.html')]) {
  assert(source.includes('Jogar online') && source.includes('Jogar offline'));
}
assert.deepEqual(files.sort(), ['Instalar-NeuroDrive-2.0-x64.exe', 'NeuroDrive-Linux-x64.tar.gz', 'NeuroDrive-Portable-2.0-x64.zip']);
for (const name of files.filter(name => !name.endsWith(".zip"))) assert((name.endsWith('.exe') ? windows : workflow).includes(name),name);
assert(read('neurodrive-dashboard.js').includes("download.href = 'download.html'"));
for (const file of ['assets/download.jpg','download.js','download.css']) {
  assert(fs.statSync(path.join(root,file)).size > 0);
}
console.log('OK: página, recursos e nomes dos downloads de Windows e Linux');
