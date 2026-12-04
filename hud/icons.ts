// Ability pictures for the HUD. No JSX here, so spell files can import it cheaply.
//
// Modlock's UI only draws images from game content ("file://{images}/..." or
// "s2r://panorama/images/..."): a web URL makes the host refuse the whole HUD
// update ("images come from the game's content"). So the icons are downloaded
// from Valve's CDN into the mod's content/images/ by scripts/icons.mjs (run by
// assets/build.ps1 and new-hero.mjs), and the build compiles them into the
// mod's addon. Local only: they are Valve's images, never commit or publish.
import { localIcons } from './icons.gen'

/** cdnIcon is where scripts/icons.mjs downloads an ability's icon from. */
export function cdnIcon(ability: string): string {
  return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/abilities/${ability}.png`
}

/**
 * dotaIcon is a Dota ability's icon by its internal name (invoker_sun_strike,
 * furion_sprout, ...), or undefined until scripts/icons.mjs has downloaded it,
 * so the slot shows the spell's name instead.
 */
export function dotaIcon(ability: string): string | undefined {
  return localIcons.has(ability) ? `file://{images}/{addon}/dota_${ability}.png` : undefined
}

/** dotaItemIcon is a Dota item's icon by its name without item_ (blink, black_king_bar), once scripts/icons.mjs has it. */
export function dotaItemIcon(item: string): string | undefined {
  return dotaIcon(`item_${item}`)
}
