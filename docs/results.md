# Results

`npm run measure` writes this file. Everything here is simulated.

Data collected 2026-12-24, data ID `e6db41ab38e2`: 21,630 packages, 60,491 links, 12,324 accounts.

Each cell covers 2,000 runs, seeds 1 to 2,000. It gives the middle result, then the range that holds nine runs in ten. The page does 200 runs, so its middle result can be well off the one here.

## What each defense changes

Packages reached. "All four" switches everything on.

| Start | No defenses | Waiting period | Lockfiles | Trusted publishing | Scripts off | All four |
| --- | --- | --- | --- | --- | --- | --- |
| keyv | 130 (19 to 1,165) | 24 (18 to 151) | 31 (18 to 314) | 10 (3 to 78) | 42 (19 to 243) | 5 (2 to 9) |
| chalk | 1,423 (547 to 2,882) | 276 (130 to 587) | 503 (203 to 1,111) | 119 (56 to 329) | 489 (236 to 1,049) | 25 (17 to 38) |
| react | 1,189 (624 to 2,872) | 288 (135 to 556) | 495 (268 to 1,098) | 66 (16 to 276) | 474 (274 to 944) | 17 (2 to 35) |
| vite | 293 (34 to 883) | 84 (21 to 229) | 125 (23 to 355) | 41 (13 to 108) | 126 (29 to 317) | 9 (3 to 28) |
| axios | 205 (74 to 1,224) | 23 (7 to 170) | 65 (18 to 322) | 80 (50 to 172) | 75 (44 to 282) | 5 (2 to 11) |
| express | 538 (48 to 2,673) | 68 (4 to 409) | 144 (9 to 858) | 72 (25 to 244) | 141 (22 to 780) | 5 (1 to 21) |

## What each guess changes

Packages reached. The first result uses the value in `src/model/assumptions.ts`. The next two use the lower and the higher value named in the row.

| Guess | Start | As shipped | Lower | Higher |
| --- | --- | --- | --- | --- |
| Time until it stops: 120 or 480 minutes | keyv | 130 (19 to 1,165) | 37 (18 to 256) | 922 (22 to 5,188) |
| Time until it stops: 120 or 480 minutes | chalk | 1,423 (547 to 2,882) | 390 (199 to 809) | 4,917 (2,267 to 7,274) |
| One account publishes every 0.5 or 2 minutes | keyv | 130 (19 to 1,165) | 159 (19 to 1,847) | 94 (19 to 655) |
| One account publishes every 0.5 or 2 minutes | chalk | 1,423 (547 to 2,882) | 2,015 (706 to 4,010) | 757 (347 to 1,622) |
| A project installs every 4 or 16 hours | keyv | 130 (19 to 1,165) | 591 (22 to 3,562) | 39 (18 to 448) |
| A project installs every 4 or 16 hours | chalk | 1,423 (547 to 2,882) | 3,382 (1,482 to 5,777) | 627 (264 to 1,462) |
| An install gives up a token 10% or 40% of the time | keyv | 130 (19 to 1,165) | 51 (19 to 473) | 552 (19 to 3,046) |
| An install gives up a token 10% or 40% of the time | chalk | 1,423 (547 to 2,882) | 731 (301 to 1,634) | 3,054 (1,333 to 5,164) |
| Lockfiles on, 5% or 20% refresh | keyv | 31 (18 to 314) | 29 (18 to 254) | 39 (18 to 422) |
| Lockfiles on, 5% or 20% refresh | chalk | 503 (203 to 1,111) | 428 (180 to 964) | 652 (255 to 1,425) |
| Scripts off, 5% or 20% run anyway | keyv | 42 (19 to 243) | 42 (19 to 221) | 44 (19 to 325) |
| Scripts off, 5% or 20% run anyway | chalk | 489 (236 to 1,049) | 446 (224 to 949) | 571 (260 to 1,233) |
| Waiting period on, used by 50% or 95% | keyv | 24 (18 to 151) | 38 (18 to 424) | 22 (18 to 47) |
| Waiting period on, used by 50% or 95% | chalk | 276 (130 to 587) | 639 (264 to 1,416) | 129 (102 to 253) |

## At the pace of ChainDrop's first account

Packages reached, no defenses. ChainDrop's first account published about one package every 5 minutes. Here every stolen account does.

| Start | As shipped, 1 minute | 5 minutes |
| --- | --- | --- |
| keyv | 130 (19 to 1,165) | 56 (19 to 215) |
| chalk | 1,423 (547 to 2,882) | 255 (129 to 572) |

## The shape of an outbreak from keyv

No defenses. [The model page](model.md#checked-against-two-real-outbreaks) compares these with real outbreaks.

| Measure | Simulated |
| --- | --- |
| Packages republished | 111 (18 to 1,023) |
| Accounts taken | 6 (1 to 45) |
| Minute by which half the packages were reached | 136 (9 to 208) |
| Percent of republished packages from the 6 busiest accounts | 100 (44 to 100) |

Of the packages on the map, 0 belong to the six scopes ChainDrop hit hardest (@servicetitan, @onereach, @or-sdk, @ornikar, @qlik, @nebula.js).
