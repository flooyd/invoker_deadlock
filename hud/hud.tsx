// HUD building blocks any hero can use: an ability slot with its key and
// cooldown, a row of small gems, a hint line, and the bottom-center frame
// that replaces Deadlock's ability bar (hidden with hideHud 'abilities').
import type { Child, UiElement } from 'modlock'

export { dotaIcon } from './icons'

export interface SlotProps {
  /** keyName is the key players press, shown in the corner. */
  keyName: string
  name: string
  color: string
  /** cooldown is seconds left, 0 when ready. */
  cooldown: number
  /** empty draws an unfilled slot. */
  empty?: boolean
  /** subtitle is a small second line, such as the orb combo. */
  subtitle?: string
  /** icon is the ability's picture (dotaIcon(...) or a file:// path); without one the slot shows its name. */
  icon?: string
}

const slotIcon = 68

/** Slot is one ability square: its icon (or name), key, cooldown and a small subtitle. */
export function Slot({ keyName, name, color, cooldown, empty, subtitle, icon }: SlotProps): UiElement {
  if (icon && !empty) return IconSlot({ keyName, name, color, cooldown, subtitle, icon })
  const ready = !empty && cooldown <= 0
  return (
    <panel
      style={{
        width: 118,
        height: 82,
        margin: [0, 5],
        flow: 'down',
        borderRadius: 8,
        borderWidth: 2,
        borderColor: empty ? '#ffffff30' : ready ? color : '#ffffff40',
        background: empty ? '#0b0f18a0' : ready ? '#101624e0' : '#0b0f18e0',
        padding: [5, 6],
      }}
    >
      <label style={{ fontSize: 13, color: '#ffffffa0', bold: true }}>{keyName}</label>
      <label
        style={{
          fontSize: 16,
          bold: true,
          color: empty ? '#ffffff50' : ready ? color : '#ffffff70',
          horizontalAlign: 'center',
          textAlign: 'center',
        }}
      >
        {empty ? '—' : name}
      </label>
      <label
        style={{
          fontSize: ready || empty ? 12 : 20,
          bold: !ready,
          color: ready || empty ? '#ffffff70' : '#ffffff',
          horizontalAlign: 'center',
          textAlign: 'center',
        }}
      >
        {empty ? '' : ready ? (subtitle ?? '') : cooldown.toFixed(cooldown < 10 ? 1 : 0)}
      </label>
    </panel>
  )
}

/**
 * IconSlot draws the ability's icon, greyed with the seconds over it while on
 * cooldown. The name sits under the picture, so it still reads if the client
 * can't load the image.
 */
function IconSlot({ keyName, name, color, cooldown, subtitle, icon }: Required<Omit<SlotProps, 'empty' | 'subtitle'>> & { subtitle?: string }): UiElement {
  const ready = cooldown <= 0
  return (
    <panel style={{ flow: 'down', margin: [0, 6], horizontalAlign: 'center' }} tooltip={name}>
      <panel
        style={{
          width: slotIcon,
          height: slotIcon,
          horizontalAlign: 'center',
          borderRadius: 6,
          borderWidth: 2,
          borderColor: ready ? color : '#ffffff40',
          background: '#0b0f18e0',
          boxShadow: ready ? { x: 0, y: 0, blur: 8, color: `${color}90` } : undefined,
          overflow: 'clip',
        }}
      >
        <label
          style={{
            width: '100%',
            fontSize: 12,
            bold: true,
            color: '#ffffff90',
            textAlign: 'center',
            verticalAlign: 'center',
          }}
        >
          {name}
        </label>
        <image
          src={icon}
          scaling="cover"
          style={{
            width: '100%',
            height: '100%',
            saturation: ready ? 1 : 0,
            brightness: ready ? 1 : 0.45,
          }}
        />
        {ready ? null : (
          <label
            style={{
              horizontalAlign: 'center',
              verticalAlign: 'center',
              fontSize: 24,
              bold: true,
              color: '#ffffff',
              textShadow: { x: 0, y: 1, blur: 4, color: '#000000' },
            }}
          >
            {cooldown.toFixed(cooldown < 10 ? 1 : 0)}
          </label>
        )}
        <label
          style={{
            horizontalAlign: 'left',
            verticalAlign: 'top',
            padding: [1, 5],
            fontSize: 12,
            bold: true,
            color: '#ffffff',
            background: '#000000b0',
            borderRadius: 3,
          }}
        >
          {keyName}
        </label>
      </panel>
      <label style={{ fontSize: 11, color: '#ffffffa0', horizontalAlign: 'center', margin: [3, 0, 0, 0] }}>
        {subtitle ?? ''}
      </label>
    </panel>
  )
}

export interface GemProps {
  letter: string
  color: string
  keyName: string
  /** lit draws the gem bright, for a held orb. */
  lit: boolean
  /** icon is a picture to draw in the gem instead of its letter (the orb's Dota icon). */
  icon?: string
}

/** Gem is a small round marker, such as one of Invoker's orbs. */
export function Gem({ letter, color, keyName, lit, icon }: GemProps): UiElement {
  return (
    <panel style={{ flow: 'down', margin: [0, 4], horizontalAlign: 'center' }}>
      <panel
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          borderWidth: 2,
          borderColor: lit ? '#ffffffd0' : '#ffffff30',
          background: lit ? color : '#0b0f18c0',
          boxShadow: lit ? { x: 0, y: 0, blur: 12, color } : undefined,
          horizontalAlign: 'center',
          overflow: 'clip',
        }}
      >
        <label
          style={{
            fontSize: 18,
            bold: true,
            color: lit ? '#0b0f18' : '#ffffff60',
            horizontalAlign: 'center',
            verticalAlign: 'center',
          }}
        >
          {letter}
        </label>
        {icon && lit ? (
          <image src={icon} scaling="cover" style={{ width: '100%', height: '100%', borderRadius: 20 }} />
        ) : null}
      </panel>
      <label style={{ fontSize: 11, color: '#ffffff80', horizontalAlign: 'center' }}>{keyName}</label>
    </panel>
  )
}

/** Hint is a small line of text over the bar. */
export function Hint({ text, color }: { text: string; color?: string }): UiElement {
  return (
    <label
      style={{
        fontSize: 14,
        color: color ?? '#ffffffc0',
        horizontalAlign: 'center',
        textAlign: 'center',
        margin: [0, 0, 6, 0],
        textShadow: { x: 0, y: 1, blur: 3, color: '#000000' },
      }}
    >
      {text}
    </label>
  )
}

/** BottomBar holds a hero's HUD at the bottom center of the screen. */
export function BottomBar({ children }: { children?: Child }): UiElement {
  return (
    <panel
      style={{
        width: 'fit',
        height: 'fit',
        flow: 'down',
        horizontalAlign: 'center',
        verticalAlign: 'bottom',
        margin: [0, 0, 150, 0],
      }}
    >
      {children}
    </panel>
  )
}

/** Row lays children left to right, centered. */
export function Row({ children }: { children?: Child }): UiElement {
  return <panel style={{ flow: 'right', horizontalAlign: 'center', verticalAlign: 'center' }}>{children}</panel>
}

/**
 * Screen is the whole-screen root: a hero's HUD plus the mod's kill counter,
 * and for the standing NPCs a prompt under the crosshair and a subtitle line.
 */
export function Screen({
  hud,
  kills,
  note,
  prompt,
  caption,
  items,
}: {
  hud: Child
  kills: number
  note?: string
  prompt?: string
  caption?: string
  /** items is the Dota items row (items/index.tsx). */
  items?: Child
}): UiElement {
  return (
    <panel style={{ width: '100%', height: '100%' }}>
      {hud}
      {items ?? null}
      {prompt ? (
        <label
          style={{
            horizontalAlign: 'center',
            verticalAlign: 'center',
            margin: [90, 0, 0, 0],
            fontSize: 20,
            bold: true,
            color: '#ffffff',
            textShadow: { x: 0, y: 1, blur: 4, color: '#000000' },
          }}
        >
          {prompt}
        </label>
      ) : null}
      {caption ? (
        <label
          style={{
            horizontalAlign: 'center',
            verticalAlign: 'bottom',
            margin: [0, 0, 230, 0],
            fontSize: 22,
            color: '#fff4d6',
            textShadow: { x: 0, y: 1, blur: 4, color: '#000000' },
          }}
        >
          {caption}
        </label>
      ) : null}
      <label
        style={{
          horizontalAlign: 'right',
          verticalAlign: 'top',
          margin: [140, 36, 0, 0],
          fontSize: 20,
          bold: true,
          color: '#ffe9a8',
          textShadow: { x: 0, y: 1, blur: 3, color: '#000000' },
        }}
      >
        {`Kills ${kills}`}
      </label>
      {note ? (
        <label
          style={{
            horizontalAlign: 'right',
            verticalAlign: 'top',
            margin: [168, 36, 0, 0],
            fontSize: 14,
            bold: true,
            color: '#7fffb0',
            textShadow: { x: 0, y: 1, blur: 3, color: '#000000' },
          }}
        >
          {note}
        </label>
      ) : null}
    </panel>
  )
}
