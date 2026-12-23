// Fügt src/ zu einer einzigen index.html zusammen: node build.js
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8').trim();
const build = () => read('index.html')
  .replace('/*STYLE*/', () => '\n' + read('style.css') + '\n')
  .replace('/*PARSER*/', () => '\n' + read('parser.js') + '\n')
  .replace('/*APP*/', () => '\n' + read('app.js') + '\n') + '\n';
if (require.main === module) { fs.writeFileSync(path.join(__dirname, 'index.html'), build()); console.log('index.html gebaut'); }
module.exports = build;
