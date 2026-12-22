// Static site. Run from a checkout with the indicated npm dependencies installed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const output = path.join(__dirname, '../projects/specification/vendor');
fs.mkdirSync(output, {recursive:true});
for (const [moduleName, version, files] of [
  ['pdfjs-dist','5.6.205',[
    ['build/pdf.min.mjs','pdf.js','2221020ea508479dcc1221f36f2731656339230097c69ba1f78802832c0ad685'],
    ['build/pdf.worker.min.mjs','worker.js','51a2fd1ea47f1a9b0814e65e0c336c739c54957795ee774e8f93cb81e8028dd1'],
    ['LICENSE','pdf-license.txt']
  ]],
  ['exceljs','4.4.0',[
    ['dist/exceljs.min.js','excel.js','7e49da68588e250dbb8bba190d2caa8ab3787cc0284bda1d8b2f805c4df742c9'],
    ['LICENSE','excel-license.txt']
  ]]
]) {
  const pkg = require.resolve(moduleName + '/package.json');
  if (require(pkg).version !== version) throw new Error(moduleName + ' needs ' + version);
  for (const [file, name, hash] of files) {
    const bytes=fs.readFileSync(path.join(path.dirname(pkg),file));
    if (hash && crypto.createHash('sha256').update(bytes).digest('hex')!==hash) throw new Error('Unexpected '+file);
    fs.writeFileSync(path.join(output,name),bytes);
  }
}
