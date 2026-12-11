import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ command }) => {
  const configuredBase = (process.env.VITE_BASE_PATH || '').trim();
  const base = command === 'build' ? configuredBase || './' : '/';

  let apiConnectOrigin = '';
  const rawApiBase = (process.env.VITE_API_BASE_URL || '').trim();
  if (rawApiBase) {
    try {
      const parsed = new URL(rawApiBase);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        apiConnectOrigin = ` ${parsed.origin}`;
      }
    } catch {
      // Ignore invalid VITE_API_BASE_URL
    }
  }

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-production-security-headers',
        apply: 'build',
        transformIndexHtml(html: string) {
          const csp = [
            "default-src 'self'",
            "script-src 'self' https://apis.google.com https://www.gstatic.com https://fluted-graph-72ts5.firebaseapp.com",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "img-src 'self' https: data: blob:",
            "font-src 'self' https://fonts.gstatic.com data:",
            `connect-src 'self'${apiConnectOrigin} https://*.run.app https://*.fundacionulep.fun https://*.onrender.com https://*.up.railway.app https://*.googleapis.com wss://*.googleapis.com https://apis.google.com https://accounts.google.com https://*.gstatic.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com`,
            "frame-src 'self' https://fluted-graph-72ts5.firebaseapp.com https://accounts.google.com https://apis.google.com",
            "base-uri 'self'",
            "object-src 'none'",
            'upgrade-insecure-requests',
          ].join('; ');
          const securityMeta = `    <meta http-equiv="Content-Security-Policy" content="${csp}" />`;
          return html.replace(
            '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
            `<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n${securityMeta}`
          );
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
