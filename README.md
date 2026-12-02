# License Plate Game

Guess the US state from the art on its license plate. A game is 10 timed questions, using 10 different states drawn at random from all 50.

**Play:** [https://zachwich.github.io/license-plate-game/](https://zachwich.github.io/license-plate-game/)

## How to play

A plate comes up. You get four state names — the right one, plus three others — and 12 seconds. Pick the state that issued it. Running out of time counts as a miss.

At the end you get your score, a roadside title picked at random for that score, and every miss shown again with the plate and the correct state. **Play again** deals a new set of 10 right away. **Main menu** returns to the title screen.

The state name is covered with a soft mosaic, and a state-shaped silhouette is covered the same way where a plate had one, so the art is the clue. More plate designs can be added per state later, and the game will pick among them at random. Unedited photos are in `images/plates/original/`.

## Run it locally

The page loads `data/plates.json` with `fetch`, so open it through a local server rather than as a `file://` URL.

```bash
python3 -m http.server
```

Then visit [http://localhost:8000](http://localhost:8000).

There is no build step. `index.html` at the repository root is the whole site.

## Add another plate variation

Plate data lives in [`data/plates.json`](data/plates.json). Each state has a `plates` array. The game already works with one image per state; append another object when you have a second design.

1. Save the image under `images/plates/` (for example `images/plates/ca-2024.jpg`). Use a file whose license allows reuse, the way the current set does — Wikimedia Commons is the source used here.
2. Add the credit to [`CREDITS.md`](CREDITS.md) and keep the same fields on the new object (the in-game credits list is built from the JSON).
3. Append to that state’s `plates` array:

```json
{
  "image": "images/plates/ca-2024.jpg",
  "label": "2024 passenger plate",
  "author": "Photographer Name",
  "license": "CC BY-SA 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
  "source": "https://commons.wikimedia.org/wiki/File:Example.jpg"
}
```

If you resize the file for the web, add `"resized": true`. Timing and the length of a game are the `settings` block at the top of the same file (`questionsPerGame`, `secondsPerQuestion`, `choices`).

## GitHub Pages

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) deploys this site on every push to `main`. It runs `actions/configure-pages` with `enablement: true`, then `actions/upload-pages-artifact` and `actions/deploy-pages`.

After this lands on `main`:

1. Open the **Actions** tab and watch **Deploy GitHub Pages**.
2. `enablement: true` tries to turn Pages on (source: GitHub Actions) the first time the workflow runs. GitHub’s default workflow token is sometimes not allowed to enable Pages by itself. If that step fails, turn it on once: **Settings → Pages → Build and deployment → Source: GitHub Actions**, then re-run the workflow.
3. When the deploy is green, the site is [https://zachwich.github.io/license-plate-game/](https://zachwich.github.io/license-plate-game/). The first publish can take a minute to show up.

Use that Actions workflow **or** “Deploy from a branch” (`main`, folder `/`), not both. The repo is ready for the branch option too: `index.html` is at the root and `.nojekyll` is included so Jekyll does not rewrite the site.

## Credits

Plate photographs, licenses, and authors are listed in [`CREDITS.md`](CREDITS.md) and behind **Photo credits** in the game. Fonts (Oswald and Source Sans 3) are SIL Open Font License; see `fonts/OFL.txt`.
