# Equation playground: UI redesign (before / after)

Method: the [impeccable](https://github.com/pbakaus/impeccable) design skill (v4.11), applied by hand from its
reference docs (SKILL.md, craft-floor, operate / mode-operate, audit, critique, layout, typeset, colorize, clarify,
onboard, polish). Its launcher binary was not run (it downloads an executable), so there is no detector score; the
audit below was done against rendered screenshots (Playwright, Chromium, 1400x900 and 390x844) and the source.
Surface mode: **Operate** (a working tool), so familiar controls and precision over expression.

| Before | After |
|---|---|
| ![before desktop](ui-before-desktop.png) | ![after desktop](ui-desktop.png) |
| ![before mobile](ui-before-mobile.png) | ![after mobile](ui-mobile.png) |

## What the audit found (before)

- **P0 Flow:** one long scroll. Equation and sliders in the sidebar, ~25 equal-weight inputs in three columns under
  "Make it", then Build, Check, Clay, Cost, 3D preview and downloads stacked below. No sense of order or of what to do
  next; the preview scrolls away while you edit the settings that change it.
- **P0 Phone:** the equation lives in the collapsed sidebar, so on a phone the main input is hidden.
- **P1 Clarity:** the check report is a 12-row table of raw values (`True / True`, `1 / 1`) with warnings in
  engineering shorthand ("feature 0.70 mm < 1.0 mm") and no fix. Cost shows a table of zeros until prices are entered.
- **P1 Progressive disclosure:** controls that do not apply are still shown greyed out (loop for surfaces, texture
  sliders with no pattern, relief for curves), so the wall of inputs is longer than the task.
- **P1 Preview:** the 3D camera crops the piece at desktop and phone widths; axis ticks and grid boxes compete with
  the form.
- **P2 Theme:** Streamlit default red accent (reads as error), default grey ground, Viridis surface, red clay-ball
  circles; no dark-mode consideration in the plots.
- **P2 Hierarchy:** "Make it" h1 the same weight as everything; three h2 column headings; primary Build button
  stranded under the texture column.
- Positive: solid behaviour (live 3D, morph animation, memory guard, warnings), sensible defaults, plain units.

## What changed and why

**Flow (shape / onboard / layout).** Two columns: the six steps on the left as tabs, the live preview and a summary
tag pinned on the right (CSS `position: sticky` on wide screens). On phones the preview column comes first, then the
steps. Steps are numbered because the order carries meaning (impeccable bans decorative section numbers only).

1. **Design** - example, equation (with kind chip and rendered formula), parameter sliders; slider ranges and plot
   range / samples / equal aspect / animate changes in expanders.
2. **Shape** - presets (Earring 25 mm, Pendant 40 mm, Charm 18 mm; set size, strand, loop and pair), size and strand,
   hanging loop (details only when the loop is on, none for surfaces), turn and mirror (2D kinds only), draft under
   Fine-tune.
3. **Texture** - pattern; its sliders appear only once a pattern is chosen, seed only for Stipple.
4. **Mould** - form type, pair, pins up front; wall / margin / overflow / vents / pockets under "Fine-tune the
   mould"; lid thickness and base plate under "Flat-back options".
5. **Build** - one primary Build and a secondary Draft build, Pixel under "Build quality"; results as a plain-language
   checklist (problems first, each with a Fix line naming the control and step), all raw measurements in an expander,
   then the part viewer.
6. **Clay & export** - an explanatory empty state until there is a build; then clay balls, cost (prices in a
   remembered expander, a prompt instead of zeros when unpriced), downloads, zip, and the press / bake guide.

Each step ends with a "Next:" line. The summary tag always shows the current piece (size, strand, mould, texture
before a build; finished size, clay grams and balls, resin ml, check status and cost per piece after) and a status
line: not built yet / settings changed / draft / N things to look at / ready to print. Hidden controls keep their
values (keyed session state), so switching kinds or patterns does not reset anything.

**Visual world (colorize / typeset / craft floor).** Warm unbaked-porcelain ground, ink text, one verdigris accent
(the patina on copper findings) used only for primary actions, selection and pass state; amber for warnings. Light
and dark themes are each composed in `.streamlit/config.toml` (`[theme.light]` / `[theme.dark]`) and mirrored as CSS
tokens in `ui.py`, picked from `st.context.theme` so custom HTML and Plotly match. All text pairs pass WCAG AA (a test
checks the tokens, 5.2:1 or better). One family (Streamlit's bundled Source Sans, no network font), a tight fixed rem
scale, tabular numerals for data. Browser surfaces themed: selection, caret, focus ring. Signature move: the summary
is a jeweller's swing tag, punched where the hanging loop would go. Refused per the skill: eyebrow labels, gradient
text, glass, side-stripe borders, hero-metric tiles, emoji icons, card grids.

**Plots.** Transparent backgrounds, muted axes, clay-coloured mesh, accent-coloured curves, sand-to-verdigris surface
scale, accent ball markers; the 3D camera now frames the whole piece; axes hidden on mesh previews.

**Copy (clarify).** Lead lines per step, help text that answers "why" ("1.2 mm or more takes a jump ring"), errors
that say what happened and what is shown instead. Test-relied labels (Size (mm), Pixel (mm), Form type, Build,
Draft build, Hanging loop, ...) were kept.

## Remaining issues

- Streamlit tabs cannot be switched from code on older versions, so "Next" is guidance text, not a button.
- On a phone the preview plus tag take about one screen before the steps; the plot height is fixed in Python.
- The sticky preview and phone reordering rely on CSS `:has()` and Streamlit's `data-testid` names; older browsers
  or a future Streamlit DOM change fall back to the plain stacked layout (still usable).
- The 2D morph / sweep views are Plotly HTML in an iframe and do not follow the dark theme.
- Older Streamlit (before the light / dark theme sections) gets the accent on the default light theme only and logs
  a warning for the unknown theme keys.
- No automated detector pass (launcher not run); contrast was checked by computation, not with a pixel scanner.
