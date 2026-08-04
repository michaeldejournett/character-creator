# D&D 5e Character Creator

A browser-based D&D 5e character builder with guided race, class, equipment, spell, and PDF-export workflows.

[Open the live demo](https://michaeldejournett.github.io/character-creator/)

## Local development

Use Node.js 22 and npm:

```sh
npm ci
npm run dev
```

Run the automated tests and production build before submitting changes:

```sh
npm test
npm run build
```

## Deployment

Pushes to `main` run the GitHub Pages workflow. It installs the locked dependencies, builds the Vite site into `dist`, and deploys that artifact at `/character-creator/`. The generated `dist` directory should not be committed.

## Data and privacy

The app has no account system or application backend. Character selections remain in the browser, and PDF generation happens locally. Rules reference data is requested directly from the public Open5e and D&D 5e APIs, whose servers receive normal web-request metadata.
