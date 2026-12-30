# Descent: an animated background behind the sections

Approved direction: option B from the mockups, built inside the existing 3D canvas.

## Why

Alec wants the page below the hero to move. It has to fit the dark shattered-glass look,
say "AI engineer" to someone hiring for AI software roles, and stay quiet: the hero, the
tiles and the sections lead, and the background never competes with them.

## What it is

Faint contour lines of a slowly shifting landscape, like a loss surface, fill the dark
behind the sections. One small point of light works its way downhill to a low spot and
leaves a short fading trail. When it settles, the terrain drifts to a new shape and the
point starts again somewhere else. To someone who has trained a model it reads as gradient
descent; to anyone else it's a calm topographic map.

## Goals

- It appears only once the glass has cleared, behind the sections. The hero is unchanged.
- It matches the mockup: thin lines in the glass green (about `rgba(190,220,210,0.12)`
  before tone mapping), one soft point with a trail of about two seconds, all motion slow.
- On the M1 at the bottom of the page it costs no more than about 2 ms of GPU time a
  frame, and it adds nothing to frame time in the hero or during the explosion.

## Non-goals

- No change to the hero, the tiles, the explosion or the sections.
- Nothing reacts to the cursor or to scrolling beyond fading in and out.
- The glass model optimisations from the Blender audit are separate work.

## Anti-goals (it has failed even if it works)

- Anything that pulls the eye off a section: bright lines, fast motion, flashes, or a
  point that blooms into a visible glow.
- Any slowdown in the hero, or any jank while scrolling.
- Readable text, numbers, axes or labels. It's a landscape, not a chart.

## Approaches

1. **Inside the existing 3D canvas (picked).** A full-screen layer behind everything
   draws the contours on the graphics card, adding a single draw call. It fades in as
   the explosion finishes, and it inherits the quality tiers and the effect chain, so it
   gets the same tone mapping as the rest of the scene. Lines stay sharp at any pixel
   ratio. Cost: it touches the scene code and changes how the canvas idles once the
   glass has cleared.
2. **A separate 2D canvas behind the sections**, as in the mockup. Isolated from the 3D
   code, and it would also run on devices without 3D. But it computes the contours on
   the main thread every frame, competing with scrolling, and is softer on Retina screens.
3. **A pre-rendered looping video.** Cheapest to build, but the loop shows, the terrain
   can't vary, and it adds download weight. Dropped.

## How it works (decided)

- **Terrain:** a sum of about six soft wells and one or two bumps that drift slowly. The
  shader draws contour lines from that function with antialiasing that holds at any
  pixel ratio. The same function runs in JS to move the point.
- **The point:** steps downhill along the gradient at a slow, steady pace. Once it has
  been still for about 2.5 s, or leaves the screen, the terrain picks new wells and the
  point restarts. The change is a slow crossfade of about 3 s, not a jump.
- **Fade:** the layer's opacity follows the explosion's drawn progress, from 0 at about
  0.85 to 1 at 1, and goes back down as you scroll up.
- **Idle cost:** today the canvas stops drawing once the glass has cleared. With the
  background it keeps drawing, but only about 30 frames a second, which is enough for
  motion this slow. It stops entirely when the tab is hidden.

## My calls (Alec can overrule)

- **Where the point travels:** on wide screens the low spots and start points keep to
  the dark margins either side of the sections, so the descent isn't hidden behind a
  panel. Phones have no margin, so there they can be anywhere.
- **Reduced motion:** the canvas only covers the hero there, so nothing changes behind
  the sections: they stay plain dark.
- **Devices without 3D:** also plain dark, as today.
- **Low tier:** the same background, so phones and older laptops get it too. It's cheap.
- **Glow:** the point is kept dim enough that the bloom pass doesn't spread it into a
  halo.

## Left to the builder

- Uniform layout, the exact well count and sizes, contour spacing and line width, within
  the look above.
- How the trail is stored and drawn.
- How the 30-frame-a-second redraw is scheduled, as long as it stops when the tab is
  hidden and doesn't slow the hero.
- Tests: the fade follows the explosion; nothing is drawn before about 0.85; the idle
  redraw rate; the point always ends at a low spot; reduced motion and no-3D keep the
  sections plain.
