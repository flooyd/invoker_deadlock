// Marci, played on hero_atlas (movement, gun, hitboxes) with 4 abilities on
// Ability 1-4, and her Dota attack (a punch) on Fire. Her model's catalogue
// key is marci_base (Dota calls the model marci_base.vmdl).
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { simpleHero } from '../simple'
import { dispose } from './spells/dispose'
import { rebound } from './spells/rebound'
import { bodyguard } from './spells/bodyguard'
import { unleash } from './spells/unleash'

export const marci = simpleHero({
  id: 'marci',
  name: 'Marci',
  baseHero: 'hero_atlas',
  model: 'marci_base',
  // dotaAttack finds no model under 'marci', so her four punches are named here.
  attack: dotaAttack('marci', { anims: ['marci_attack', 'marci_attack_alt1', 'marci_attack_alt2', 'marci_attack_alt3'] }),
  spells: [dispose, rebound, bodyguard, unleash],
  greeting: 'Marci: 1 Dispose · 2 Rebound · 3 Bodyguard · 4 Unleash',
})
