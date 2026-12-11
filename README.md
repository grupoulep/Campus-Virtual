# Sitio Web Institucional – Fundación ULEP

## Despliegue automático en GitHub Pages

El proyecto incluye un flujo de **GitHub Actions** (`.github/workflows/deploy.yml`) que compila y publica la aplicación automáticamente en GitHub Pages cada vez que haces `push` a las ramas `main` o `master` (o de forma manual desde la pestaña **Actions**).

### Pasos para activar GitHub Pages en tu repositorio

1. Sube este proyecto a tu repositorio de GitHub (`main` o `master`).
2. En GitHub, ve a **Settings → Pages**.
3. En **Build and deployment → Source**, selecciona **GitHub Actions**.
4. El sitio funcionará de inmediato en `https://<tu-usuario>.github.io/<tu-repositorio>/`. Si además deseas usar un dominio personalizado (por ejemplo, `fundacionulep.fun`), configúralo directamente en **Settings → Pages → Custom domain** (el workflow generará el archivo `CNAME` automáticamente).
5. Haz `push` a `main` o ejecuta manualmente el workflow **Deploy Fundación ULEP to GitHub Pages** en la pestaña **Actions**.

### Conectar el backend API/SQL

GitHub Pages aloja archivos estáticos (Firebase Auth y Firestore funcionan directamente desde el navegador). El servidor API Express/Cloud SQL (`server.ts`) queda enlazado de dos formas:

1. **Automático / en vivo desde el panel**: Publica el servidor en Cloud Run (o en otro hosting Node HTTPS como Render/Railway) y, si usas una URL distinta a la predeterminada, pégala en el panel de administración (**Almacenamiento SQL y estado de conexión → Conexión del servidor API**) y pulsa **Probar y conectar API**.
2. **Variable de GitHub Actions (opcional)**: También puedes definir `VITE_API_BASE_URL` en **Settings → Secrets and variables → Actions → Variables** con la URL HTTPS pública del servidor API.

### Comandos locales

- `npm run dev`: Inicia el servidor de desarrollo local.
- `npm run build`: Compila la aplicación para producción.
- `npm run build:gh-pages`: Compila y genera los archivos `dist/.nojekyll` y `dist/404.html` requeridos por GitHub Pages.
