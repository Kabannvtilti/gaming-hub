import {cp, mkdir, writeFile} from 'node:fs/promises';

await mkdir('dist/assets/images', {recursive: true});
await mkdir('dist/assets/icons', {recursive: true});
await mkdir('dist/css', {recursive: true});
await mkdir('dist/js', {recursive: true});
const published = [
  'index.html', 'lobbies.html', 'wiki.html', 'about.html', 'contacts.html', 'data.json',
  'css/tailwind.css',
  'js/account.js', 'js/catalog.js', 'js/home.js', 'js/lobbies-data.js', 'js/lobby-api.js', 'js/wiki.js', 'js/wiki-recommendations.js',
  'js/feedback.js', 'js/gallery.js', 'js/theme.js', 'js/widget.js', 'js/validation-rules.js',
  'assets/images/logo.svg', 'assets/images/crew.webp', 'assets/images/hero-1024.webp',
  'assets/icons/forum-icon.svg', 'assets/icons/lfg-icon.svg', 'assets/icons/wiki-icon.svg'
];
await Promise.all(published.map(path => cp(path, 'dist/' + path)));

const origin = 'https://transcendent-creponne-3af927.netlify.app';
const pages = ['/', '/lobbies.html', '/wiki.html', '/about.html', '/contacts.html'];
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
await writeFile('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
  pages.map(page => '<url><loc>' + origin + page + '</loc></url>').join('') + '</urlset>\n');
