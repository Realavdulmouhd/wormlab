import type { RegistryPackage } from '../../scripts/registry.ts'

function pkg(name: string, maintainers: string[], dependencies: Record<string, string> = {}): RegistryPackage {
  return { name, version: '1.0.0', dependencies, installScript: false, trustedPublisher: false, maintainers }
}

/**
 * apple <- bread <- cider <- jam (every range allows the current version)
 * apple <- dates (pinned, so a new patch of apple doesn't reach it)
 * eggs <- grape
 * ann owns apple and honey; bob owns bread and eggs; cat owns cider and figs.
 */
export const tenPackages: RegistryPackage[] = [
  pkg('apple', ['ann']),
  pkg('bread', ['bob'], { apple: '^1.0.0' }),
  pkg('cider', ['cat'], { bread: '^1.0.0' }),
  pkg('dates', ['dan'], { apple: '1.0.0' }),
  pkg('eggs', ['bob']),
  pkg('figs', ['cat']),
  pkg('grape', ['gil'], { eggs: '~1.0.0' }),
  pkg('honey', ['ann']),
  pkg('iris', ['ivy']),
  pkg('jam', ['joe'], { cider: '1.0.0' }),
]
