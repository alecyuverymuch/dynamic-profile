# Shattered-glass interactive resume: design

Date: 2026-12-21
Owner: Alec Yu
Status: draft, awaiting approval

## Intent

A personal website that is Alec's resume, made to be explored. It is for recruiters
and engineers at frontier AI labs (Anthropic, OpenAI, Meta, NVIDIA, Google/Gemini).
It should show, by how it is built, that Alec ships polished, technically ambitious
work, and it should let a reader get to any part of his history in one click.

## Goals

- A hero that looks like a real pane of glass broken by one impact, in real-time 3D.
- Five institution icons in the hero. Each one leads to its section.
- A scroll-driven "explosion" from the hero into a detailed, readable resume.
- Resume text that is real HTML: sharp, selectable, searchable, accessible.
- A small socials footer with a spinning ASCII globe.
- Content that is model-agnostic. It should read well to all five target labs.

## Non-goals

- No blog, CMS, contact form, analytics or backend.
- No random fracture per visit. The pattern is fixed.
- No per-engagement icons in the hero (Alec chose the 5 institutions only).

## Anti-goals

- Reading as Claude- or Anthropic-centric. Vendor-specific tools may be named as
  facts, but never as the headline or the framing.
- Glass that looks "geometric" or like a flat vector drawing. Alec rejected that twice.
- The default glassmorphism look: purple-blue gradients, neon glow, frosted cards.
- Icons that float or drift at random. Alec asked for an even ring.
- Effects that make the resume text hard to read.

## Constraints

- Lives in `/Users/alecyu/Documents/Job-Hunt/personal-site/` (currently empty apart
  from `.superpowers/`). Not a git repo yet; the builder should `git init` there and
  add `.superpowers/` to `.gitignore`.
- Static site, hostable anywhere. Host and domain are not chosen yet.
- Content source of truth: `../career-ops/cv.md`. Supporting: `../career-ops/config/profile.yml`
  (headline, superpowers, proof points). LinkedIn is not reachable from here; `cv.md`
  already matches it. Client names are confidential and are not in `cv.md`; do not add any.
- Must stay usable on phones and with `prefers-reduced-motion`.

## Approaches

1. **Hybrid: fixed WebGL scene behind real HTML (chosen).** One canvas draws the
   glass. Resume sections are HTML on top. Trade-off: the 3D scene and the DOM must
   be kept in step (icon docking, scroll). Chosen because a resume must keep real text.
2. **Everything in WebGL.** Most cohesive glass, but text is blurry, unselectable,
   invisible to search and slow on phones. Rejected.
3. **CSS-only glass, no WebGL.** Lightest, but cannot produce the realistic refracting
   glass Alec approved in the prototypes. Rejected.

## What Alec decided

### Look (approved from prototype v5)

Reference prototype: `.superpowers/brainstorm/99591-1797916602/content/mirror-glass-spike-v5.html`.
It is a throwaway. Reuse its ideas and numbers, not its code structure.

- **Ground:** near-black, with a dark, blurred-mirror backing plane behind the glass.
- **Glass:** individual clear, see-through pieces with real thickness. They are seen
  mostly by their bright edges, scratches and dust, and by how they bend what is behind.
- **Fracture pattern:** one impact point. Many radial cracks with uneven spacing make
  long, narrow, sharp wedges. A few slanted, broken cross-breaks cut them. Dense
  splinters at the impact. Some pieces are missing. Each piece has its own small tilt
  and lift.
- **Name:** "ALEC YU" in very large, heavy type behind the glass, off-center (low and
  left). The impact point sits up and to the right. Cracks cut across the letters.
- **Icon ring:** the 5 institutions, evenly spaced on one circle around the impact
  point, same size, upright. Order: Accenture, Troutwood, Johnson Controls, Carnegie
  Mellon, UW-Madison. They must not overlap the name at common desktop sizes.
- **Light:** dark studio with a few thin strip lights, so glints are sparse and sharp.
  The whole pane tilts gently toward the pointer so reflections slide.
- **More realism than the prototype:** Alec said the prototype is still too geometric.
  The build must go further: curved crack lines, rippled fracture faces on the edges,
  uneven thickness, stronger bending of the name through the glass.

### Hero interactions

- **Hover an icon:** a border of glass shards forms around that icon. The shards shift
  around the icon as the pointer moves, following it.
- **Click an icon:** the page scrolls smoothly to that institution's section.

### Scroll: the exploded view

1. As the reader scrolls, the shards lift off the backing and fly apart toward the camera.
2. They clear, and five sections appear in resume order: Accenture, Troutwood, Johnson
   Controls, CMU, UW-Madison. Each is a glass panel with its institution's icon docked
   at a corner.
3. Accenture's 10 engagements sit inside its panel as smaller shards. Clicking one
   opens its details.

### Footer

A small socials section with an ASCII animation of a spinning globe. Links: LinkedIn
(`linkedin.com/in/alec-yu-03a161b6`) and Medium (`medium.com/@alecyuverymuch`).

### Contact and download

- The site shows Alec's phone number and email address (both in `cv.md`).
- The site offers a PDF download of the resume.
- No GitHub link.

### Build approach and tools

- Approach 1 above.
- Reference repos for designs, animation and components: `MengTo/threeui`,
  `greensock/gsap`, `DavidHDev/react-bits`.
- Design skills to apply during the build: `design-taste-frontend`, `impeccable`,
  `motion`, and `antialgorithm` for open creative choices.
- **Model routing for the work:** the plan may be written with a cost-effective model.
  Development of 3D effects and rendering uses the most capable model. Simple tasks,
  such as filling section cards with content, use a cost-effective model. The plan
  must tag each task with its tier.

## Claude's calls (not yet confirmed by Alec)

- **Stack:** Vite, React, TypeScript. React Three Fiber and drei for the scene.
  `MeshTransmissionMaterial` for the glass. GSAP ScrollTrigger for scroll-linked
  motion. Motion (already in the parent `package.json`) for DOM interactions.
  Light bloom and film grain in post-processing.
- **Shard geometry:** fractured in Blender (installed at `/Applications/Blender.app`),
  driven by a headless Python script so the result is repeatable, then exported as a
  GLB and committed. The script sets the impact-fracture pattern from the prototype
  (radial wedges, slanted cross-breaks, splinters) and adds the realism the prototype
  lacks: curved cracks, rippled fracture faces, uneven thickness. Alec can open the
  `.blend` file to hand-tune pieces.
- **Icons:** each institution's real logo as a one-color light mark on a dark glass
  tile. The builder sources official SVGs; where one is not available, use a clean
  wordmark or monogram. Alec reviews them.
- **Content framing:** lead with skills that transfer across labs: agentic systems,
  evals, guardrails, context engineering, forward-deployed delivery, team leadership.
  Name tools from several vendors side by side (OpenAI and Anthropic models, LangGraph,
  MCP, NVIDIA Omniverse). The Omniverse digital-twin project gets normal weight, not
  buried. The "Claude Certified Architect" certification is listed plainly with the others.
- **Content beyond the five sections:** a short summary line near the hero; skills,
  certifications, projects (Proof-of-Stake study, Squirelfeed) and the three Medium
  posts appear after the five institution sections, before the footer.
- **Contact placement:** phone, email and the PDF download sit in the footer beside
  the socials, and the download is also reachable from the hero. Phone and email are
  plain `tel:` and `mailto:` links.
- **Which PDF:** `../career-ops/output/cv-alec-yu-general.pdf`, copied into the site.
  It is the model-agnostic version; the Anthropic-tailored one is not used.
- **Phones and low-power devices:** same composition with cheaper glass (no true
  transmission, fewer shards, no post-processing).
- **Reduced motion:** no idle drift or fly-apart; sections fade in; the globe holds still.
- **No WebGL:** a static image of the hero, with the same HTML sections below.
- **Content data:** resume content lives in one typed data file, so sections are
  rendered from data and not hand-written per card.

## Left to the builder

- Exact timings, easing and camera moves for the explosion.
- How the hover shard border is drawn (3D in the scene or 2D over it), as long as it
  matches the glass and follows the pointer.
- How icons dock from the ring to their panels.
- The fracture generator's parameters and how realism is reached (normal maps,
  shaders, geometry detail).
- The ASCII globe implementation.
- Typography, within the anti-goals. The prototype's heavy grotesque is a placeholder.
- Panel layout and the engagement-detail interaction.
- Performance budget and device tiers; test approach.

## Success

- Alec opens it and says the glass looks real, not geometric.
- Every icon click lands on the right section.
- All resume text can be selected and read with the 3D turned off.
- A reader at any of the five labs would not call it a "Claude resume".
