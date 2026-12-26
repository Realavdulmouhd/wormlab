# WormLab

Pick an npm package, imagine its owner's account is stolen, and watch how far a worm could travel through the real dependency graph. Then switch on a defense and run the same outbreak again.

![A simulated outbreak that started at chalk, with the waiting period on](docs/map.png)

The packages, links and shared accounts are real. The outbreak is simulated. The repo holds no worm code, and an infected dot says nothing about the real package.

## Run it

You need Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open the address it prints. The data comes with the repo, so you don't have to collect anything.

| Command | What it does |
| --- | --- |
| `npm test` | Tests the data scripts, the model and the page's logic |
| `npm run test:page` | Builds the site and tests it in Chromium. Run `npx playwright install chromium` once before |
| `npm run build` | Checks types and writes the site to `dist/` |
| `npm run collect` | Reads 21,637 package documents from the npm registry. Took 7 minutes. Stop it any time and run it again to resume |
| `npm run graph` | Turns the collected documents into `public/data/graph.json` |
| `npm run measure` | Runs 2,000 outbreaks per case and writes [docs/results.md](docs/results.md). Took a minute on four cores |

## What it found

Packages reached in four simulated hours: the middle of 2,000 runs, then the range that holds nine runs in ten.

| Start | No defenses | Waiting period | Trusted publishing | All four |
| --- | --- | --- | --- | --- |
| keyv | 130 (19 to 1,165) | 24 (18 to 151) | 10 (3 to 78) | 5 (2 to 9) |
| chalk | 1,423 (547 to 2,882) | 276 (130 to 587) | 119 (56 to 329) | 25 (17 to 38) |
| axios | 205 (74 to 1,224) | 23 (7 to 170) | 80 (50 to 172) | 5 (2 to 11) |

Compare the columns, not the exact counts. The counts depend on guesses. If the outbreak runs for eight hours instead of four, chalk's middle result goes from 1,423 to 4,917. The page does 200 runs, so its middle result is rougher than these. [docs/results.md](docs/results.md) shows what most of the guesses change.

## How the worm spreads

1. **Through accounts.** A stolen account publishes a poisoned patch release of each package it can, up to 100.
2. **Through dependencies.** A project that depends on one of them, directly or not, runs an install and gets the poisoned release if its version range allows it. One such install in five gives up a publishing account, and step 1 repeats.

Each switch changes one rule for 80% of projects:

| Switch | Rule |
| --- | --- |
| Waiting period | Install nothing published in the last 24 hours |
| Lockfiles | Install the exact versions written down earlier |
| Trusted publishing only | A stolen token can't publish |
| Install scripts off | New code can't run just by being installed |

[docs/model.md](docs/model.md) lists every assumption, compares the model with two real outbreaks and says what it gets wrong. The worst: the map holds only the most downloaded packages, and none of the 385 packages from the six scopes that ChainDrop hit hardest in August 2026 are on it.

## Privacy

The graph has no npm usernames. Each account becomes a number: its place when accounts are sorted by the packages they can publish. That order comes only from data already in the file, and no list of who is who is saved. The build fails if a username turns up anywhere except in a package name, a version or a version range. Those are public labels that publishers choose, and one such as `@someone/tool` can still contain a username. [docs/data.md](docs/data.md) has the details.

The page loads its own files and nothing else. It has no analytics. It stores one value in your browser, to remember that you've seen the intro.

## Change something

[CONTRIBUTING.md](CONTRIBUTING.md) walks through it, and through changing an assumption.

## License

MIT
