# Building Jago Wobble

Use Windows x64 and Microsoft Edge WebView2 Runtime. Install Node.js for the browser build and the .NET Framework C# compiler for the Windows host.

From this repository, run **Build.ps1** in PowerShell. The wrapper uses the included WebView2 SDK. Edit the files under **Source**, then rebuild; generated HTML is build output.

Keep licence notices with redistributed code and binaries.

## Refresher checks

Run `node --test Source/Tests/build.test.cjs` after building. With Playwright and Edge available, run `node Source/Tests/refresher-browser.cjs "path-to-extracted-Odd-Little-Marks-v1.5"`. `WOBBLE_TEST_OUTPUT` chooses an evidence folder. The test uses an isolated browser profile; it never edits the supplied brush pack.

For the existing Windows regression suite, run the built app with `--self-test` and a new, empty test folder. For the refresher probe, copy `Source/Native-probes/refresher.js` to `probe.js` in another new test folder and run the app with `--suite-test` and that folder. Set `JAGO_SUITE_ROOT` to a private test location. Never use a real drawing profile for tests.

## Interface (1.11)

`shell.html` holds every control. Feature scripts fill and wire them; they no longer add their own bars. `shell.js` runs last and handles slider rows, menus, Find and Send. `wobble.css` holds this studio's colours and parts.

`look.css`, `look.js` and `fonts` are copies of the look shared by every studio. Edit them in `Jago-Suite/Suite/Look` and run `sync.cjs` there. Run `node Source/Tests/shell-browser.cjs` and `node Source/Tests/authoring-browser.cjs` after interface changes.

## Fill and in-betweens (1.12)

`smart-fill.js` replaces the basic fill. Its area maths has no page parts, so `fill-between.test.cjs` runs it in Node. A fill in an empty area is an image mark with `behind: true`, drawn under what is already on the layer. `inbetweens.js` pairs marks by drawing order, or by nearness when the order differs, and moves each pair by its best turn and scale. Browser check: `Source/Tests/fill-between-browser.cjs`.

Ink line, Soft pencil and Charcoal live in `drawing-brushes.js` and join the flow tips. The dry tips work out how hard each pixel is pressed and compare it with a fixed 256 px paper height, so grain stays put while a line wobbles. The koi and moth examples in `authoring-studies.js` are drawn with them.

## Wet paint and Smudge (1.18)

`wet-paint.js` adds two stamp tips. `drawWithExtras` notes the layer canvas in `paintUnder` before a stroke is drawn; the bristles read it, carry the colour and mix it as pigment. Layers always redraw strokes in order, so the result repeats exactly. Only the active layer is picked up. Check: wet-paint-browser.cjs.

## Brush pictures (1.19)

`brush-shelf.js` puts every drawing brush at the top of Draw as a picture, painted by the real brush. The first four are rail tools; the rest are stamp tips from `flowTips`; Stamps opens the stamp list. Each keeps its own size and settings while the page is open (`shelfMemory`). Add a new drawing brush to `shelfBrushes` as well as `flowTips`.
