// Brewmaster on hero_atlas (Abrams: a brawler's movement and hitboxes):
// Thunder Clap, Cinder Brew, Drunken Brawler and Primal Split on Ability 1-4,
// and his Dota melee attack (punches that play his attack animation) on fire.
import { simpleHero } from '../simple'
import { cinderBrew } from './spells/cinder_brew'
import { drunkenBrawler } from './spells/drunken_brawler'
import { primalSplit } from './spells/primal_split'
import { thunderClap } from './spells/thunder_clap'

export const brewmaster = simpleHero({
  id: 'brewmaster',
  name: 'Brewmaster',
  baseHero: 'hero_atlas',
  model: 'brewmaster',
  spells: [thunderClap, cinderBrew, drunkenBrawler, primalSplit],
  precacheHeroes: ['hero_atlas', 'hero_chessmaster', 'hero_punkgoat', 'hero_inferno', 'hero_warden', 'hero_synth'],
})
