import * as esbuild from 'esbuild'; import fs from 'node:fs';
const r = await esbuild.build({ entryPoints: ['src/app.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022',
  loader: { '.woff2': 'binary', '.otf': 'binary', '.png': 'binary', '.wav': 'binary' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const logo = 'data:image/png;base64,' + fs.readFileSync('assets/logo-ilumi-branco.png').toString('base64');
const html = fs.readFileSync('page.html', 'utf8').replace('__LOGO__', logo).split('__APP__').join(js);
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/index.html', html);
console.log('ok', (html.length / 1048576).toFixed(2), 'MB');
