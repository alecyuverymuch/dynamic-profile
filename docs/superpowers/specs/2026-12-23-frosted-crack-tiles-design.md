# Frosted tiles that crack on hover

Status: draft for Alec's approval, 2026-12-23. Extends `2026-12-21-shattered-glass-resume-design.md`.

## Intent

The hover effect today is a ring of glass splinters drawn around a tile (`HoverShards`). It reads as
glass wrapped around an icon, not as the icon breaking, and the three social tiles get only a brighter
outline. Alec wants the tiles themselves to be glass: each one a frosted glass asset that cracks under
the pointer. All eight tiles (five institutions on the ring, three socials on the outer arc) behave the
same way. Realistic glass stays the top priority for the site, as in the parent spec.

## Goals

- Each tile is a slab of frosted glass in the 3D scene, made from the same glass as the pane: the
  broken mirror and the name show through it blurred, and the logo is sandblasted into its face.
- Hover cracks the tile from the point on its edge where the pointer came in, the way struck glass
  breaks: long radial cracks fanning out from that point, crossed by a few broken rings; small pieces
  near the strike, long shards further in. The crack runs across in about a third of a second, and the
  broken edges flash green, then dim.
- While the pointer stays, the tile tilts towards it, and the pieces under the pointer press in and
  tip away from it. Broken edges are clear glass and catch the light; the faces stay frosted.
- On leave, the pieces settle back, frost grows back over the cracks, and the tile is whole. Every
  hover breaks it differently.
- Social tiles crack exactly as the institution tiles do. They still never dock.

## Values Alec set (from the prototype)

- Frost (face roughness) **0.25**. Pieces (fracture density) **1**. Spread (separation) **1**.
- Prototype: `/Users/alecyu/Documents/Job-Hunt/personal-site/spike/tile-crack.ts` (git-ignored, so absent from worktrees; copy it in if needed). Its fracture, timings and piece motion are the
  reference for the look: radial fan of 200 degrees from the entry point, 8 sectors, rings at
  0.2 / 0.46 / 0.84 / 1.32 / 1.95 of the tile's half-width, about 45% of ring segments skipped to make
  long shards; crack run 0.34 s `power2.out`; settle 0.6 s `power3.inOut`; edge flash from 1.1 to 0.12.

## Non-goals

- No change to the ring or arc layout, tile sizes, docking path or scroll explosion.
- The splinter border is not kept alongside: the crack replaces it.

## Anti-goals

- Flat, vector-looking glass: cracks drawn as lines on a flat tile. That is why this is built in 3D.
- Cobblestone-like cracks (even cells all over): the first prototype pass looked like that.
- Every edge lit evenly: the flash decays and only edges facing the light keep a glint.
- Any drop in frame rate at rest: the intact tiles must cost about what the HTML tiles did.

## Constraints

- Tiles stay real buttons and links in the page: the HTML elements remain the click, keyboard and
  screen reader targets, at the same positions as the 3D tiles, and keep their focus outline. On the
  live tiers their own fill and logo are hidden while the 3D tile shows.
- No extra full-scene render pass per tile. The high tier's glass shares one transmission buffer
  (`GlassCapture` in `glassMaterial.tsx`); the frosted tile material reads that same buffer.
- The low tier uses plain, non-transmissive materials, as the rest of the low tier does.
- Frame budget as the parent spec: the existing `perf` checks still pass.
- `drei` stays pinned at 10.7.9.

## Approaches

1. **3D tiles in the glass scene (chosen).** Real frosted glass from the shared buffer, real pieces
   that move and catch light. Costs: a hand-off to the HTML tile when docking starts, more geometry,
   and the biggest change since the scroll explosion.
2. **Page styling only.** Blur behind the tile, cracks as drawn lines, pieces as clipped regions that
   slide. Cheap and touches nothing else, but the cracks look drawn and flat, which Alec ruled out.
3. **A small canvas per tile.** Real 3D cracks, but each tile would render its own scene and could not
   see the pane behind it, so it could not be frosted glass over the mirror. Dropped.

Alec chose approach 1 after seeing the prototype.

## Design

- **Where the tiles live.** A new scene component draws the eight tiles in front of the pane, at the
  depth the splinter border uses now, scaled so each covers its HTML button exactly (the method
  `HoverShards` uses for `DEPTH` and `SEEN`). Like the HTML tiles, they do not turn with the pane's
  pointer tilt; each tilts on its own when hovered.
- **At rest.** One slab per tile, a rounded square matching the HTML tile's corner radius, with the
  logo as an etched (rougher, brighter) area of the face.
- **Hover.** On pointer entry the tile is cut into pieces from the entry point (as in the prototype),
  swapped in for the slab and animated. Pieces exist only while a tile is cracked or mending; at most
  two tiles at once (one cracking, one mending).
- **Mending.** Pieces settle, then the edges go frosted and the pieces give way to the whole slab. The
  frost should visibly creep in from the tile's edges, not simply fade (Alec liked the idea; the
  prototype only fades).
- **Lamp.** The green hover lamp (`hoverLamp`) follows the pointer over the cracked tile, as it does
  now over the border.
- **Docking.** When a tile starts its flight into its section, the 3D tile goes and the HTML tile shows
  in the same place, so the flight is unchanged. Scrolling back reverses it.
- **Social tiles.** They fade out with the hero summary on scroll, as now.
- **While scrolling.** A tile cracks for as long as it is shown: institution tiles until they start
  flying to their panels, social tiles until they have faded with the hero. A cracked tile that goes
  loses its pieces at once. (Changed 2026-12-23 after Alec found hover dead as soon as the page moved.)
- **Keyboard focus.** Cracks the tile as a hover does, with the strike at the top edge's centre.
- **Touch.** A tap cracks the tile briefly and navigates, as the border flashes now.
- **Reduced motion.** The crack appears at once with no movement, tilt or flash; it goes at once.
- **No WebGL (`none` tier).** The HTML tiles get a frosted look at rest (blur of the still image behind
  them) and a brighter edge on hover; no crack.
- **Remove** `HoverShards`, `hoverPlacement` and their tests; replace the DEV hook
  `window.__hoverBorder` with one that reports the cracked tile, its state and piece count, so the
  browser tests can wait on it.

## Left to the builder

- How the frosted face is made from the shared buffer (a frosted variant of the transmission material,
  or sampling a blurred level of the buffer), within the one-buffer constraint.
- How the low tier fakes the frost.
- Geometry details: bevel, thickness, piece count limits, pooling.
- Test design, as long as hover, focus, touch, reduced motion, docking hand-off and the `none` tier are
  each covered, and screenshots of rest, cracking, held and mended are captured for Alec.

## Calls I made (Claude), for Alec to check

- Keyboard focus strikes from the top edge.
- Reduced motion shows the crack with no motion, rather than no crack.
- The `none` tier gets a frosted look but no crack.
- At most two tiles hold pieces at a time.
