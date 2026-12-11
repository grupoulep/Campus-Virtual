# Sitio Web Institucional – Fundación ULEP

## Despliegue automático en GitHub Pages

El proyecto incluye un flujo de **GitHub Actions** (`.github/workflows/deploy.yml`) que compila y publica la aplicación automáticamente en GitHub Pages cada vez que haces `push` a las ramas `main` o `master` (o de forma manual desde la pestaña **Actions**).

### Pasos para activar GitHub Pages en tu repositorio

1. Sube este proyecto a tu repositorio de GitHub (`main` o `master`).
2. En GitHub, ve a **Settings → Pages**.
3. En **Build and deployment → Source**, selecciona **GitHub Actions**.
4. El sitio funcionará de inmediato en `https://<tu-usuario>.github.io/<tu-repositorio>/`. Si además deseas usar un dominio personalizado (por ejemplo, `fundacionulep.fun`), configúralo directamente en **Settings → Pages → Custom domain** (el workflow generará el archivo `CNAME` automáticamente).
5. Haz `push` a `main` o ejecuta manualmente el workflow **Deploy Fundación ULEP to GitHub Pages** en la pestaña **Actions**.

### Conectar el backend API/SQL (opcional)

GitHub Pages aloja archivos estáticos (Firebase Auth y Firestore funcionan directamente desde el navegador). Si además despliegas el servidor Express/Cloud SQL en un servicio externo (por ejemplo, Cloud Run), puedes enlazarlo creando la variable de repositorio en **Settings → Secrets and variables → Actions → Variables**:

- `VITE_API_BASE_URL`: URL HTTPS pública del servidor API (por ejemplo, `https://tu-servicio.run.app`).

### Comandos locales

- `npm run dev`: Inicia el servidor de desarrollo local.
- `npm run build`: Compila la aplicación para producción.
- `npm run build:gh-pages`: Compila y genera los archivos `dist/.nojekyll` y `dist/404.html` requeridos por GitHub Pages.
