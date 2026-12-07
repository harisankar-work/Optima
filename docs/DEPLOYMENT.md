# Static deployment

The app uses relative assets and hash routing. Serve the complete `dist/` directory, including the WASM file and service worker. Browsers require HTTPS or localhost for offline installation.

## Vercel Hobby

Push this project directory to a GitHub repository. In Vercel, import that repository and select the Hobby plan for eligible personal, non-commercial projects. If Optima is in a subdirectory, select that directory as the project root. Use Node.js 24 and the Vite preset. The included `vercel.json` sets the install and build commands, output directory and service-worker cache headers. Deploy with no application environment variables.

## GitHub Pages

Place the project files at the repository root and push to `main`. Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Then open **Actions → GitHub Pages → Run workflow** on `main` to build and deploy `dist/`. Run it again when you want to publish an update. Project Pages URLs use paths of the form `https://OWNER.github.io/REPO/#/solvers`.

## Verify

Open the home page from the deployed origin. Solve the manufacturing product-mix example and check agreement with HiGHS. Wait for service worker installation, switch the browser offline, reload, and solve again. Follow the provider's current eligibility and usage limits.
