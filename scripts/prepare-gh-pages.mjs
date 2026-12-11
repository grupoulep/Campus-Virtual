import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '..', 'dist');
const indexFile = path.join(distDir, 'index.html');
const fallbackFile = path.join(distDir, '404.html');
const nojekyllFile = path.join(distDir, '.nojekyll');

if (!existsSync(indexFile)) {
  console.error('Error: dist/index.html no existe. Ejecuta "vite build" primero.');
  process.exit(1);
}

// Evita que Jekyll ignore archivos/carpetas con guion bajo en GitHub Pages
writeFileSync(nojekyllFile, '');

// Copia index.html a 404.html para soportar recargas y rutas SPA en GitHub Pages
copyFileSync(indexFile, fallbackFile);

console.log('GitHub Pages preparado correctamente: dist/.nojekyll y dist/404.html generados.');
