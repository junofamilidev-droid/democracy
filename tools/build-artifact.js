// Assemble le jeu en un seul fichier HTML autonome : dist/mandat.html
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const fontLink = read('index.html').match(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/)[0];
const out = `<title>Mandat</title>
<meta name="claude:viewport-fit-sides" content="cover">
${fontLink}
<style>
${read('css/style.css')}
</style>
<div id="app"></div>
<script>
${read('js/icons.js')}
</script>
<script>
${read('js/data.js')}
</script>
<script>
${read('js/geo.js')}
</script>
<script>
${read('js/engine.js')}
</script>
<script>
${read('js/ui.js')}
</script>
`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/mandat.html'), out);
console.log('dist/mandat.html', (out.length / 1024).toFixed(0) + ' Ko');
