# Contributing

Run `npm ci`, then `npm test`. Both work on Windows, macOS and Linux.

## Add a defense

A defense changes one named rule. It may take a path away from the worm or slow it down. It must not make anything faster, and the tests check that.

1. Add its name to `DEFENSES` in `src/model/outbreak.ts`. TypeScript then points at each place that needs an entry.
2. Add a draw for who uses it in `src/model/dice.ts`, with a number nothing else uses. Never reuse or change an existing number, or old links replay differently.
3. Add its shares and any chance it needs to `src/model/assumptions.ts`. Say where each number comes from, or write that it's a guess.
4. Change the one rule in `runOutbreak`.
5. Add its name and rule to `DEFENSE_WORDS` in `src/page/wording.ts`.
6. In `test/outbreak.test.ts`, add a run on the ten-package graph that you worked out by hand.
7. Run `npm run measure`, then add a row to the first two tables in `docs/model.md` and the third in `README.md`.

## Change an assumption

1. Edit `src/model/assumptions.ts`. Give a source, or write that the number is a guess.
2. Run `npm run measure` and commit `docs/results.md` with your change. A change can leave the results as they were: a waiting period of one day or two stops the same installs, because a run lasts four hours.
3. Update the tables in `docs/model.md` and the two in `README.md`. The page takes its wording from the assumptions.

Links made before the change still open, and the page says their numbers can differ.

## Report a wrong path

Copy the link from the page and name the package. The link replays the same run.

## Out of scope

Anything that could spread, steps for making a worm, usernames, and rankings of accounts to attack.
