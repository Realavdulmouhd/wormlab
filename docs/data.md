# The data

Collected 24 December 2026.

| | |
| --- | --- |
| Packages asked for | 21,637, the `npmTopDownloads` list in [`npm-high-impact`](https://www.npmjs.com/package/npm-high-impact) 1.14.0 |
| Answered | 21,630 |
| Failed | 7, all HTTP 404 |
| Links between them | 60,491 |
| Links that allow a new patch release | 34,513 |
| Accounts that can publish at least one | 12,324 |
| Latest version published by a trusted build | 7,938 |
| Run an install script of their own | 222 |
| `graph.json`, compressed with gzip | 640,589 bytes |

`npm run collect` prints the failures and `npm run graph` prints the rest.

## What is read

One `latest` document per package from `registry.npmjs.org`. The script keeps the version, `dependencies`, whether there is an install script, whether a trusted build published the version, and the names of the accounts in `maintainers`. It drops email addresses.

The script names itself in the user agent, sends at most 50 requests a second, and waits when the registry asks it to slow down. The third time, or when asked to wait more than ten minutes, it stops. Answers are cached for seven days in your user cache folder, outside the repo, because they contain usernames. Set `WORMLAB_CACHE` to move the folder.

## What is shipped

`public/data/graph.json` holds package names, versions, version ranges, links, positions on the map, and which packages share an account.

Accounts are numbered in sorted order. The build compares their package lists number by number, and the shorter list goes first on a tie. A package's number is its place on the download list. So the order comes only from data already in the file and says nothing more about who an account is. No table of names and numbers is written anywhere. `scripts/find-usernames.ts` then searches the file for every username and stops the build if it finds one.

Two limits:

- Package names, versions and version ranges are public labels that publishers choose, so any of them can contain a username: a personal scope, or a release tag such as `-electron`. They stay as they are, and the search skips them.
- The registry lists the maintainers of every package. Anyone can look up who is behind a group of packages. The numbers keep names off this page. They don't make anyone anonymous.

Two builds of the same packages give the same numbers and the same data ID. The collection date isn't part of the ID. When the packages, links or accounts change, the ID in shared links changes and accounts can move to other numbers. The page says so when a link was made from other data or other assumptions.

## What the data can't say

- `maintainers` lists accounts that are allowed to publish. It doesn't say who does.
- The registry shows whether a trusted build published a version. It doesn't show whether the package still accepts tokens. The page shows the first and the model doesn't use it.
- Links to git addresses, tags and packages outside the list are left out.
