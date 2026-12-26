# The model

A run starts with one package and one stolen account that can publish it. The registry lists no maintainer for 77 packages on the map, so a run from one of those starts with the poisoned release alone. It ends after 240 simulated minutes. The code is in [`src/model/outbreak.ts`](../src/model/outbreak.ts) and every number is in [`src/model/assumptions.ts`](../src/model/assumptions.ts).

## What happens in a run

1. The thief has the account at minute 0. If several accounts can publish the start package, the dice pick one.
2. A stolen account publishes a poisoned patch release of the start package at once, then one more package each minute, up to 100.
3. Every package that depends on a poisoned release now has it in its dependency tree, if its version range allows the new patch. So does everything above that package.
4. Each package has a project behind it. The project runs one clean install every eight hours, at a time the dice pick. The first install after step 3 brings in the poisoned release.
5. One such install in five gives up an account that can publish the project's package. The dice pick which one. That account goes to step 2.

A package counts as reached when it was republished, or when its own project installed poisoned code. A package that only has poison somewhere in its tree doesn't count until its project installs it.

## The dice

A seed fixes the answer to every question the model asks: when a project installs, whether its token is readable, whether it uses lockfiles. Defenses don't change those answers. That's what "same dice" means on the page, and it's why two runs with one seed can be compared.

It also means a defense can only take paths away or slow them down. `test/outbreak.test.ts` checks this for every mix of defenses on 40 random graphs: adding one never lets the worm reach a package it had missed, or reach one sooner.

## The four switches

| Switch | The rule it changes |
| --- | --- |
| Waiting period | A project installs a release only once it's 24 hours old. Runs last 4 hours, so these projects install nothing poisoned |
| Lockfiles | A project installs nothing new unless it refreshes its lockfile during the run. One in ten does |
| Trusted publishing only | A stolen account can't publish this package. The start package is exempt, or there would be no outbreak to watch |
| Install scripts off | The poisoned release is installed, but the chance that it gives up an account falls to a tenth |

A switch covers 80% of projects, or 80% of packages for trusted publishing.

## Every assumption

| Assumption | Value | Where it comes from |
| --- | --- | --- |
| Length of a run | 240 minutes | StepSecurity counted 444 packages in under four hours for [ChainDrop](https://www.stepsecurity.io/blog/chaindrop-npm-worm) |
| Most packages one account publishes | 100 | Shai-Hulud 2.0 took the first 100, says [Datadog](https://securitylabs.datadoghq.com/articles/shai-hulud-2.0-npm-worm/) |
| The worm bumps the patch version | Always | [Datadog](https://securitylabs.datadoghq.com/articles/shai-hulud-2.0-npm-worm/) and [Microsoft](https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/) both describe it |
| Waiting period | 24 hours | The default of [pnpm's `minimumReleaseAge`](https://pnpm.io/settings/dependency-resolution#minimumreleaseage). npm has `min-release-age`, off by default |
| Projects with a lockfile today | 32% | A [study of 841 JavaScript applications](https://par.nsf.gov/servlets/purl/10398646). They aren't the projects behind npm packages, so treat it as a rough stand-in |
| Time between publishes by one account | 1 minute | Guess |
| Time between a project's installs | 8 hours | Guess |
| Installs that give up an account | 20% | Guess |
| Locked projects that refresh during a run | 10% | Guess |
| Installs that give up an account anyway with scripts off, compared with scripts on | 10% | Guess. Code can also run when the project imports it |
| Projects a switch covers | 80% | Guess |
| Projects that already wait, block scripts or refuse tokens | 0% | Guess, and too low. npm 12 blocks dependency install scripts by default, but we have no count of who runs it |

[results.md](results.md) shows what happens when most of the guesses change, usually to half and double. The length of a run, the time between installs and the chance of theft change the totals most.

## Checked against two real outbreaks

**ChainDrop, August 2026.** It started at keyv. [StepSecurity](https://www.stepsecurity.io/blog/chaindrop-npm-worm) counted 444 packages, and [Microsoft](https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/) more than 400.

**Shai-Hulud 2.0, November 2025.** [Datadog](https://securitylabs.datadoghq.com/articles/shai-hulud-2.0-npm-worm/) counted 796 packages. [Wiz](https://www.wiz.io/blog/shai-hulud-2-0-ongoing-supply-chain-attack) covered it too.

| | Real | Model | |
| --- | --- | --- | --- |
| Who gets hit | A few owners lose many packages each. Six scopes held 385 of ChainDrop's 444 packages, or 87% | From keyv, the six busiest accounts hold all of the republished packages in the middle run, and 44% at the low end | Matches in small runs. Too spread out in large ones |
| Size | 444 packages from keyv | 130 in the middle run, and 19 to 1,165 in nine runs out of ten | The real count falls inside the range, but the range is wide and the maps differ, so this proves little |
| Which packages | ChainDrop's six hardest-hit scopes were mostly company packages | None of the packages in those scopes are on the map | Fails |
| First account's speed | 11 packages from keyv's owner between 09:35 and 10:28 UTC, about 5 minutes each | One a minute | Too fast for the first account. At 5 minutes for every account, keyv's middle run falls from 130 to 56 and nine runs in ten reach 19 to 215, so the real 444 falls outside the range. [results.md](results.md) shows both |
| How it moves | The reports describe stolen tokens. They don't say how each victim first ran the worm | Every new account comes from an install through the dependency graph | Can't be checked with public data |

## What the model gets wrong

- **It misses most victims.** The map holds npm's most downloaded packages. Real worms mostly hit packages few people have heard of.
- **It starts with a patch release.** ChainDrop began with keyv 6.0.0, a major version, so ranges such as `^5.6.0` refused it. The model starts with a patch release, which every range open to patches of the current version lets in.
- **It ignores `devDependencies`.** A project's own install pulls those in too, so real projects are more exposed.
- **It ignores peer dependencies,** which npm also installs.
- **The end is a fixed clock.** Real outbreaks end when people notice and the registry removes the packages. Bigger ones get noticed sooner. In many runs here the worm is still speeding up when time runs out.
- **Trusted publishing looks better than it is.** The model treats it as a wall for the accounts behind it. ChainDrop's first release came out of keyv's own build, with valid provenance, after someone took over a GitHub account.
- **It spreads only through npm.** Real worms also stole cloud and GitHub credentials and moved through those.
- **It looks at latest versions only.** A worm can also poison an older release line.
- **All projects install equally often.** A busy project's build may run hundreds of times a day.
