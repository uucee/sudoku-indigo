# Sudoku · Indigo Edition

A polished Sudoku web app built with React and Vite. Four difficulty levels with guaranteed-unique puzzles, pencil notes, hints, undo/redo, keyboard controls, and statistics saved in your browser.

## Run locally

```bash
npm install
npm run dev
```

Then open the address shown (usually http://localhost:5173).

## Deploy to Netlify

### Option A — drag and drop (quickest)

1. Run `npm install` then `npm run build`
2. Go to https://app.netlify.com/drop
3. Drag the `dist` folder onto the page
4. Done — Netlify gives you a live URL immediately

### Option B — connect a Git repository (best for ongoing changes)

1. Push this folder to a GitHub/GitLab/Bitbucket repository
2. In Netlify, choose "Add new site" → "Import an existing project"
3. Select the repository — the included `netlify.toml` already tells Netlify to run `npm run build` and publish the `dist` folder
4. Every push to your main branch will redeploy automatically

## Notes

- Statistics (games played, wins, best times) are stored in the browser's localStorage, so they persist per device/browser.
- No backend or environment variables are required — it's a fully static site.

## Controls

1–9 place a digit · N toggles notes · H hint · Z/Y undo/redo · arrow keys move · space pauses · Backspace erases
