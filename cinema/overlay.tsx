// The cinema's picture furniture: letterbox bars that slide in and out, a
// lower-third name card for the hero on screen, subtitles inside the bottom
// bar, and the clip's title. Every element is always there and only its
// style changes, so the client animates each change (a transition eases a
// change of style, not an element appearing).
import type { UiElement } from 'modlock'

import type { Overlay } from './director'

const gold = '#f1dfae'
const deepGold = '#c9a55a'
const ink = '#000000'

export function CinemaScreen({ o }: { o: Overlay }): UiElement {
  const bar = o.bars ? 12 : 0
  const card = o.card
  const sub = o.subtitle
  const title = o.title.shown
  const size = titleSize(o.title.text)
  return (
    <panel style={{ width: '100%', height: '100%' }}>
      <panel style={{ width: '100%', height: `${bar}%`, background: ink, transition: { seconds: 1.4, easing: 'inOut' } }} />
      <panel style={{ width: '100%', height: `${bar}%`, y: `${100 - bar}%`, background: ink, transition: { seconds: 1.4, easing: 'inOut' } }}>
        <label
          style={{
            width: '100%',
            verticalAlign: 'center',
            textAlign: 'center',
            fontSize: 24,
            italic: true,
            color: '#ebe4d2',
            opacity: sub?.shown ? 1 : 0,
            transition: 0.35,
          }}
        >
          {sub?.text ?? ''}
        </label>
      </panel>

      <panel
        style={{
          x: '6%',
          y: '70%',
          flow: 'down',
          opacity: card?.shown ? 1 : 0,
          translate: card?.shown ? [0, 0] : [-40, 0],
          transition: { seconds: 0.9, easing: 'out' },
        }}
      >
        <label
          style={{
            face: 'serif',
            fontSize: 52,
            uppercase: true,
            letterSpacing: 10,
            color: gold,
            textShadow: { x: 0, y: 2, blur: 12, color: '#000000cc' },
          }}
        >
          {card?.text ?? ''}
        </label>
        <panel
          style={{
            width: card?.shown ? 340 : 0,
            height: 2,
            margin: [6, 0, 0, 4],
            gradient: { shape: 'right', colors: [deepGold, '#c9a55a00'] },
            transition: { seconds: 1.2, delay: 0.2, easing: 'out' },
          }}
        />
      </panel>

      {o.title.place === 'top' ? TopTitle({ o, bar }) : MiddleTitle({ o, size, title })}
    </panel>
  )
}

/** MiddleTitle is the title across the middle of the picture, over a dark band (DOTALOCK, a versus card). */
function MiddleTitle({ o, size, title }: { o: Overlay; size: number; title: boolean }): UiElement {
  return (
    <panel style={{ width: '100%', height: '100%' }}>
      <panel
        style={{
          width: '100%',
          height: '36%',
          y: '32%',
          gradient: { shape: 'down', colors: ['#00000000', '#0000008c', '#00000000'] },
          opacity: title ? 1 : 0,
          transition: { seconds: title ? 1.6 : 0.9, easing: 'inOut' },
        }}
      />
      {/* x/y place a panel; align only centres a child inside its parent's width, so the
          block is put at mid-screen and lifted by half its height, and each line centres in it. */}
      <panel style={{ width: '100%', y: '50%', translate: [0, -Math.round((size * 1.3 + 64) / 2)], flow: 'down' }}>
        <label
          style={{
            horizontalAlign: 'center',
            noWrap: true,
            face: 'serif',
            fontSize: size,
            uppercase: true,
            letterSpacing: Math.round(size * (title ? 0.16 : 0.45)),
            color: gold,
            opacity: title ? 1 : 0,
            scale: title ? 1 : 1.08,
            textShadow: { x: 0, y: 0, blur: 30, color: '#b23a1f99' },
            transition: { seconds: title ? 2.6 : 1.0, easing: 'out' },
          }}
        >
          {o.title.text}
        </label>
        <panel
          style={{
            horizontalAlign: 'center',
            width: title ? 640 : 0,
            height: 2,
            margin: [10, 0, 14, 0],
            gradient: { shape: 'right', colors: ['#c9a55a00', deepGold, '#c9a55a00'] },
            transition: { seconds: title ? 2.0 : 0.8, delay: title ? 0.6 : 0, easing: 'out' },
          }}
        />
        <label
          style={{
            horizontalAlign: 'center',
            noWrap: true,
            maxWidth: '92%',
            textOverflow: 'shrink',
            face: 'serif',
            fontSize: 24,
            uppercase: true,
            letterSpacing: 10,
            color: deepGold,
            opacity: title ? 1 : 0,
            textShadow: { x: 0, y: 1, blur: 8, color: '#000000cc' },
            transition: { seconds: 1.6, delay: title ? 1.2 : 0, easing: 'out' },
          }}
        >
          {o.title.subtitle ?? ''}
        </label>
      </panel>
    </panel>
  )
}

/**
 * TopTitle is the title across the top of the picture, for a clip that keeps
 * it up the whole time (the group photo): a dark wash down from the top bar,
 * gold rules with a diamond either side that grow out from the letters, and
 * a glow that swells and settles every few seconds (o.title.glow).
 */
function TopTitle({ o, bar }: { o: Overlay; bar: number }): UiElement {
  const shown = o.title.shown
  const glow = shown && o.title.glow
  const rule = (toward: 'left' | 'right') => (
    <panel
      style={{
        verticalAlign: 'center',
        width: shown ? 230 : 0,
        height: 2,
        gradient: { shape: toward, colors: [deepGold, '#c9a55a00'] },
        transition: { seconds: 2.2, delay: shown ? 0.9 : 0, easing: 'out' },
      }}
    />
  )
  const diamond = (
    <panel
      style={{
        verticalAlign: 'center',
        width: 13,
        height: 13,
        margin: [0, 18, 0, 18],
        rotate: 45,
        background: gold,
        boxShadow: { blur: glow ? 16 : 8, color: glow ? '#f0c25acc' : '#c9a55a88' },
        opacity: shown ? 1 : 0,
        transition: { seconds: shown ? 1.6 : 0.6, delay: shown ? 0.7 : 0, easing: 'out' },
      }}
    />
  )
  return (
    <panel style={{ width: '100%', height: '100%' }}>
      <panel
        style={{
          width: '100%',
          height: '34%',
          gradient: { shape: 'down', colors: ['#000000b4', '#00000066', '#00000000'] },
          opacity: shown ? 1 : 0,
          transition: { seconds: 2.0, easing: 'inOut' },
        }}
      />
      <panel style={{ width: '100%', y: `${bar + 2}%`, flow: 'down' }}>
        <panel style={{ horizontalAlign: 'center', flow: 'right' }}>
          {rule('left')}
          {diamond}
          <label
            style={{
              verticalAlign: 'center',
              noWrap: true,
              face: 'serif',
              fontSize: 118,
              uppercase: true,
              letterSpacing: shown ? 24 : 64,
              margin: [0, 0, 0, 24],
              color: glow ? '#fff1c8' : gold,
              opacity: shown ? 1 : 0,
              scale: shown ? 1 : 1.06,
              textShadow: glow ? { x: 0, y: 0, blur: 42, color: '#f0b445d9' } : { x: 0, y: 0, blur: 26, color: '#b23a1fb3' },
              transition: { seconds: 3.0, easing: 'inOut' },
            }}
          >
            {o.title.text}
          </label>
          {diamond}
          {rule('right')}
        </panel>
        <panel
          style={{
            horizontalAlign: 'center',
            width: shown ? 760 : 0,
            height: 1,
            margin: [12, 0, 0, 0],
            gradient: { shape: 'right', colors: ['#c9a55a00', deepGold, '#c9a55a00'] },
            transition: { seconds: 2.4, delay: shown ? 1.2 : 0, easing: 'out' },
          }}
        />
        <panel
          style={{
            horizontalAlign: 'center',
            width: shown ? 420 : 0,
            height: 1,
            margin: [5, 0, 0, 0],
            gradient: { shape: 'right', colors: ['#c9a55a00', '#c9a55aaa', '#c9a55a00'] },
            transition: { seconds: 2.4, delay: shown ? 1.5 : 0, easing: 'out' },
          }}
        />
      </panel>
    </panel>
  )
}

/**
 * titleSize fits a title on one line: DOTALOCK's eight letters stand 160 px
 * tall, and longer titles ("Radiant Victory") shrink to the same width, so
 * none wraps onto a second line.
 */
function titleSize(text: string): number {
  return Math.round(Math.min(160, 1280 / Math.max(1, text.length)))
}
