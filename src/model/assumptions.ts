interface DefenseShare {
  /** Share of projects that already do this when the switch is off. */
  today: number
  /** Share when the switch is on. */
  on: number
}

export interface Assumptions {
  windowMinutes: number
  publishEveryMinutes: number
  packagesPerAccount: number
  installEveryMinutes: number
  theftChance: number
  waitingPeriodMinutes: number
  lockfileRefreshChance: number
  importTheftChance: number
  share: { waiting: DefenseShare; lockfiles: DefenseShare; trusted: DefenseShare; scripts: DefenseShare }
}

/** Every number the model uses that isn't read from the registry. docs/model.md explains each one. */
export const ASSUMPTIONS: Assumptions = {
  // StepSecurity put ChainDrop's 444 packages at under four hours.
  // https://www.stepsecurity.io/blog/chaindrop-npm-worm
  windowMinutes: 240,

  // A guess. ChainDrop's first account took about 5 minutes for each package, says StepSecurity.
  // docs/results.md shows that pace too. https://www.stepsecurity.io/blog/chaindrop-npm-worm
  publishEveryMinutes: 1,

  // Shai-Hulud 2.0 took the first 100 packages an account could publish.
  // https://securitylabs.datadoghq.com/articles/shai-hulud-2.0-npm-worm/
  packagesPerAccount: 100,

  // A guess: each project runs one clean install per eight-hour working day.
  installEveryMinutes: 480,

  // A guess: one install in five runs where a usable publishing token can be read.
  theftChance: 0.2,

  // One day, pnpm's default for minimumReleaseAge.
  // https://pnpm.io/settings/dependency-resolution#minimumreleaseage
  waitingPeriodMinutes: 1440,

  // A guess: one locked project in ten refreshes its lockfile during the window.
  lockfileRefreshChance: 0.1,

  // A guess: with scripts off, the worm still runs in one install in ten because the project imports the package.
  importTheftChance: 0.1,

  // "On" is a guess: four projects in five. It isn't everyone, because no rule ever reaches everyone.
  // "Today" is a guess of zero except for lockfiles, where a study of 841 JavaScript
  // applications found 32% locked their versions. https://par.nsf.gov/servlets/purl/10398646
  share: {
    waiting: { today: 0, on: 0.8 },
    lockfiles: { today: 0.32, on: 0.8 },
    trusted: { today: 0, on: 0.8 },
    scripts: { today: 0, on: 0.8 },
  },
}
