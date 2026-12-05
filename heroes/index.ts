// Every hero the mod knows. Add a hero by importing its definition here.
import type { HeroDefinition } from './hero'
import { invoker } from './invoker'
import { furion } from './furion'
import { puck } from './puck'
import { brewmaster } from './brewmaster'
import { pudge } from './pudge'
import { crystalMaiden } from './crystal_maiden'
import { sniper } from './sniper'
import { earthSpirit } from './earth_spirit'
import { juggernaut } from './juggernaut'
import { tiny } from './tiny'
import { ancientApparition } from './ancient_apparition'
import { necrolyte } from './necrolyte'
import { legionCommander } from './legion_commander'
import { bristleback } from './bristleback'
import { lion } from './lion'
import { axe } from './axe'
import { witchdoctor } from './witchdoctor'
import { arcWarden } from './arc_warden'
import { marci } from './marci'
import { abaddon } from './abaddon'
import { alchemist } from './alchemist'
import { antimage } from './antimage'
import { bane } from './bane'
import { batrider } from './batrider'
import { beastmaster } from './beastmaster'
import { bloodSeeker } from './blood_seeker'
import { bountyHunter } from './bounty_hunter'
import { broodmother } from './broodmother'
import { centaur } from './centaur'
import { chaosKnight } from './chaos_knight'
import { chen } from './chen'
import { meepo } from './meepo'
import { lina } from './lina'
import { zuus } from './zuus'
import { tidehunter } from './tidehunter'
import { clinkz } from './clinkz'
import { rattletrap } from './rattletrap'
import { darkSeer } from './dark_seer'
import { darkWillow } from './dark_willow'

export const heroes: readonly HeroDefinition[] = [invoker, furion, puck, brewmaster, pudge, crystalMaiden, sniper, earthSpirit, tiny, juggernaut, ancientApparition, necrolyte, legionCommander, bristleback, lion, axe, witchdoctor, arcWarden, marci, abaddon, alchemist, antimage, bane, batrider, beastmaster, bloodSeeker, bountyHunter, broodmother, centaur, chaosKnight, chen, meepo, lina, zuus, tidehunter, clinkz, rattletrap, darkSeer, darkWillow]

export const defaultHero = invoker

export function heroById(id: string): HeroDefinition | undefined {
  // By id (furion) or by name, ignoring case and punctuation ("natures prophet").
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  return heroes.find((h) => h.id === id.toLowerCase()) ?? heroes.find((h) => norm(h.name) === norm(id))
}
