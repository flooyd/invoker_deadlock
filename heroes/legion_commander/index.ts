// Legion Commander, played on hero_atlas (movement, gun, hitboxes) with 4
// abilities on Ability 1-4, and her Dota sword swings on Fire.
// Scaffolded by scripts/new-hero.mjs; see ADDING_A_HERO.md.
import { dotaAttack } from '../../core/attack'
import { dotaLook, simpleHero } from '../simple'
import { overwhelmingOdds } from './spells/overwhelming_odds'
import { pressTheAttack } from './spells/press_the_attack'
import { momentOfCourage } from './spells/moment_of_courage'
import { duel } from './spells/duel'

export const legionCommander = simpleHero({
  id: 'legion_commander',
  name: 'Legion Commander',
  baseHero: 'hero_atlas',
  // The catalogue's run guess is a cosmetic's (valor_back); her own is legion_commander_run_anim.
  model: dotaLook('legion_commander', { run: 'legion_commander_run_anim' }),
  // A LookOptions model doesn't pick the attack itself.
  attack: dotaAttack('legion_commander'),
  spells: [overwhelmingOdds, pressTheAttack, momentOfCourage, duel],
  greeting: 'Legion Commander: 1 Overwhelming Odds · 2 Press The Attack · 3 Moment of Courage (passive) · 4 Duel',
})
