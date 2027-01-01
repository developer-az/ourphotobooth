<h1 align="center">OurPhotobooth</h1>

<p align="center">
  A Korean-style self photo studio in your browser.<br>
  <a href="https://ourphotobooth.vercel.app/"><strong>들어가기 · Come in</strong></a> &nbsp; · &nbsp;
  <a href="#getting-started">Run locally</a> &nbsp; · &nbsp;
  <a href="#how-it-works">How it works</a>
</p>

[![Studio entrance with a wall of photo strips surrounding the OurPhotobooth mirror](docs/entrance.webp)](https://ourphotobooth.vercel.app/)

Pick a booth, pose for the timer, then choose your favorite shots. Decorate the print and take it home as a PNG, JPG or moving GIF. **Your photos stay on your device.** The browser blocks connections, images and form submissions to other sites.

| Choose a booth | Choose a frame |
| :--- | :--- |
| [![Sky blue studio panorama and the five booth choices](docs/studio.webp)](docs/studio.webp) | [![Four print layouts and eight frame designs, including the seasonal First snow frame](docs/frames.webp)](docs/frames.webp) |

## The visit

1. **Entrance.** The shop wall and the mirror. One way in.
2. **Booth.** Sky blue, navy, red box, elevator, or your own room without a backdrop. You stand inside the booth and look around it: drag, use the arrow keys, or on a phone tap once and move it.
3. **Frame.** The paper: 2×2 card (4 cuts), long strip (4), 3-cut strip, or 6-cut card. And the frame on it: Studio white, Gallery black, Lift steel, Contact film, Hanji, Jelly, Admission and, from December to February, First snow. Each booth starts with the frame that suits it.
4. **Shoot.** A live view with the backdrop already behind you, mirrored if the camera faces you. A 3, 5 or 8 second timer on the display next to the picture, flash and shutter sound. The booth takes 8 cuts for a 4-cut frame, 6 for the 3-cut strip and 10 for the 6-cut card. "Take it now" works like the corded remote. "Stop" pauses the shoot and keeps the cuts, and so does losing the camera.
   The elevator has a rendered camera station instead of that desk: the monitor shows the live picture, the timer, sound, camera, way out and stop are lift buttons on the console, and the wired remote starts the shoot and takes a cut early. Space and Enter press the remote. A ring around the lens fills as the cut comes closer, and the strobes light the whole booth.
5. **Pick.** Tap cuts in print order. Tap two places on the print to swap them. Retake everything, or keep your picks and retake the rest.
6. **Decorate.** Tone filters, a flip that turns the visitors around, so writing on their clothes can be read, another frame, stickers, a caption, the date and, switched off at first, a QR code to this site.
7. **Print.** The print comes out of the slot. Save it as PNG, JPG or GIF. Strips can also be saved as two on a 4 × 6 inch sheet, and the preview shows that sheet when you choose it. Phones use the share sheet, so prints can go straight to Photos.

The browser's Back button goes one step back. Once there is a cut, leaving the visit asks first, because the photos only exist on that page.

Print sizes are 1200 × 1800 px for cards and 600 × 1800 px for strips (300 dpi). GIFs are 600 pixels wide.

## Getting started

Node.js 24 is required.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and allow the camera. Browsers only offer the camera on `localhost` or over https, so testing on a phone needs an https address.

- `npm run dev`: development server
- `npm run build`: production build
- `npm run start`: serve the production build
- `npm run lint`: ESLint

`dev` and `build` first run `scripts/copy-mediapipe.mjs`, which copies the MediaPipe runtime from `node_modules` to `public/mediapipe/wasm`. That folder is not committed. Calling `next build` directly on a fresh checkout skips the copy, and the backdrops then fall back to the plain room.

## How it works

- **One picture path.** `Studio` draws the camera, the cut-out and the backdrop to one canvas the size of a print cell. That canvas is both the live view and the photo, so the crop and mirroring always match. The finer edge, the tone and the frame come afterwards. A slow device lights the live view at half size, never the photo.
- **One light.** `light.ts` puts the visitor in the booth for the live view, the photos and every GIF frame. It reads the camera's haze, exposure, white balance and grain from the whole room, not from skin. Then it adds the wall's colour along the outline and on pale clothes, the lamp's direction, a shadow on the wall and matching grain. It changes colour and brightness only, never shapes. A room brings a picture and a `RoomLight`; the top of the file describes both. `measuredLight` makes that from what was measured in the 3D room.
- **Two cut-outs.** The live view uses a small, fast person model whose mask is only 256 pixels wide, so `cutout.ts` redraws its edge from the colours of the camera frame. MODNet, a portrait matting model that sees hair and the gaps between fingers, then redraws the edge of the very same frames in a worker. The live mask checks the result, because MODNet can lose a head in a grainy picture or take a white wall for a white shirt.
- **Every GIF frame gets the fine edge.** The booth always keeps the last ten small camera frames, a little over a second. `Darkroom` develops the ones that belong to picked cuts, in the background from the pick table on. Where nothing moves between two frames, the edge stays put too.
- **Slow devices still get everything.** If the frames would take more than 45 seconds, the GIF uses every second one, and beyond 90 seconds the live edge. If MODNet does not load, or the last cuts take more than 8 seconds, the photos keep the live edge. MODNet and its runtime are about 28 MB before compression and load once the live view runs.
- **GIFs.** One palette for the whole film, a fixed fine dither, and only pixels that really changed are drawn again. That keeps the wall still and the file small.
- **Several threads.** `next.config.ts` asks for cross-origin isolation, so browsers can develop photos on up to four threads. This means pages cannot embed anything from another site.
- **One print renderer.** `renderPrint` draws the editor preview, the PNG, the JPG and every GIF frame.
- **A frame is a small layout of its own.** `frames.ts` gives each one its photo sizes on every paper, its material, and places for the name, the caption, the date and the code. The camera shoots in the shape of the chosen frame. If the visitor changes the frame afterwards, `crop` trims the photos a little and keeps heads whole.
- **Materials are computed, not pictures.** Paper, steel, film and jelly are height fields lit from the top left (`materials.ts`). A full sheet takes a quarter of a second, so `sheets.ts` makes it once, in a worker, and keeps it. Little prints use a coarser sheet.
- **Stickers are made the same way.** `stickerArt.ts` inflates, presses or folds a shape, lays it on white vinyl and cuts around it. The shadow is separate, so it falls the same way however a sticker is turned.
- **Print type loads with the booth only.** `src/app/booth/layout.tsx` brings it, split into small Korean ranges, and nothing is drawn or saved before the ranges in use are there. The name and the word stickers are outlines and need no font.
- **Filters are pixel maths.** Safari does not reliably support `ctx.filter`, so nothing uses it.
- **A booth waits for its backdrop.** The first masked frame enables Start. Slow devices reduce live resolution and frame rate. A failure pauses the shoot and keeps completed cuts. Switching to My room asks for confirmation and starts a separate set of cuts. If fine processing fails, stills and motion keep their live masks. As with any person model, the edge can include parts of the surroundings.
- **The booths are 3D rooms.** Each is modelled at true size and path traced once, in advance. `scripts/rooms` holds the models and every step. The site only loads finished pictures: a 360 degree view for the Booth step, and the booth camera's view with a depth map for the Shoot step. Only the chosen booth's large files load, about 0.2 to 0.6 MB on a phone and 0.4 to 1.1 MB on a computer.
- **The background has depth.** `depth.ts` shifts near things more than far ones as the visitor's head moves, a few pixels and slowly. Each photo and GIF frame remembers the head position it was shown with, so it is developed with the same background. It stands still when the visitor asks for reduced motion.
- **A flip turns only the visitor.** Every photo and GIF frame is finished twice, the second time with the visitor mirrored in front of the same room, with a new shadow and new light. So the lift's floor number always reads correctly. In your own room there is no cut-out, and the whole picture turns.
- **The 360 view has no library.** `sphere.ts` is one small WebGL shader. Until its picture has loaded, or without WebGL, a still from the same angle stands in.
- **The station is a picture with switches.** `Station.tsx` lays the live picture onto the rendered monitor with a perspective matrix. `station.ts` is one shader that mixes a few renders of the same view: lamps on, light from the doorway, strobes fired, the monitor's own glow, all buttons lit, all buttons pressed. So a lit button really lights the steel around it. What is behind the monitor shifts a little with the visitor. There are three fit-outs: desktop, upright phone and sideways phone, where the lens sits beside the monitor like the phone's own. Each loads 0.2 to 0.6 MB, the station itself first. Without WebGL the plain picture stays and the buttons light up with CSS.
- **The way in never holds anyone up.** The curtain, the lamps and the monitor take 1.3 seconds while the camera and the backdrop load. Any key or touch ends it, a second visit skips it, and so does reduced motion.
- **One soft flash per cut.** Cuts are at least 0.9 seconds apart, so it never flickers. With reduced motion it is dimmer and slower.
- **Other art is drawn in code.** The name, the visitors on sample prints, frames and stickers are canvas or SVG, and so is "my room". The two cats are pixel images.

## Project structure

```text
scripts/copy-mediapipe.mjs   Copies the MediaPipe runtime into public/
public/mediapipe/            Live person model and its licence
public/matte/                Model that finishes the photos, and its licence
public/stickers/             The shop cat, and a picture of seven stickers for the entrance counter
public/rooms/                Pictures of the four booths, made by scripts/rooms
scripts/rooms/               The booths as 3D models, and how to render them
public/licenses.txt          Licence texts of everything in the table below
src/app/                     Entrance page, booth page, global styles, icons and share image
src/components/ShopWall.tsx  The wall of prints on the entrance
src/components/BackGate.tsx  Hears Back before the router does
src/components/booth/        One component per step, held together by Visit.tsx;
                             useVisitHistory.ts gives every step its own Back entry,
                             useShoot.ts runs the camera and the countdown for both
                             ShootStep.tsx (plain desk) and Station.tsx (rendered station)
src/lib/
  booths.ts                  Booth list, and the drawing of "my room"
  rooms.ts, rooms/           Loading a booth's pictures, and what was measured in it
  station.ts                 The rendered camera station and its lamps
  sphere.ts, depth.ts        The 360 degree view, and the background that shifts
  characters.ts, samples.ts  Drawn visitors for the sample prints
  camera.ts                  Opening the camera, and its error messages
  segmenter.ts, studio.ts    Live person model and live picture
  cutout.ts                  Edge and colour work for the cut-out
  light.ts                   The booth's light on the visitor
  darkroom.ts,
  develop.worker.ts          Photos and GIF frames, developed in the background
  layouts.ts, frames.ts      Sizes of paper, and the frames
  materials.ts, sheets.ts,
  sheet.worker.ts            Paper, steel, film and jelly, made once and kept
  wordmark.ts                The name and the seal as drawn lines
  filters.ts                 Tones
  stickers.ts, stickerArt.ts,
  letters.ts                 The sticker tray, how stickers are made, and their lettering
  print.ts                   The print renderer
  export.ts, gif.worker.ts   PNG, JPG, GIF and the share sheet
  sound.ts                   Synthesised booth sounds
```

## Third-party parts

The full licence texts are in `public/licenses.txt`, linked from the entrance page. Update that file together with this table.

| Part | Used for | Licence |
|---|---|---|
| [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 0.10.35 | Running the person model in the browser | Apache-2.0 |
| [MediaPipe Selfie Segmenter (square)](https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Square), `public/mediapipe/selfie_segmenter.tflite` | Finding the person in the live view | Apache-2.0 |
| [MODNet](https://github.com/ZHKKKe/MODNet), 16-bit ONNX export from [Xenova/modnet](https://huggingface.co/Xenova/modnet), `public/matte/modnet.onnx` | Cutting the person out of each photo | Apache-2.0, code and models |
| [ONNX Runtime Web](https://www.npmjs.com/package/onnxruntime-web) 1.31.1 | Running MODNet in the browser | MIT |
| [gifenc](https://github.com/mattdesl/gifenc) | GIF encoding | MIT |
| [ambientCG](https://ambientcg.com) surfaces and [Poly Haven](https://polyhaven.com) props, listed in `scripts/rooms/README.md` | Materials and a few objects inside the 3D booths. Only rendered pictures ship | CC0 |
| [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) avatars | Test visitors while building the booths. Nothing of them ships | MIT |
| Gothic A1, Gaegu, Gowun Batang, IBM Plex Mono | Type, downloaded at build time and served from this site. Gothic A1 Regular also supplies the lettering rendered into the booths. | SIL OFL 1.1 |
| Jua, Black Han Sans, Song Myung, Gowun Batang Bold | A few letters as outlines in `src/lib/letters.ts`, for the word stickers | SIL OFL 1.1 |

**Keep `@mediapipe/tasks-vision` pinned to 0.10.35.** From version 1.0.0 the package reports usage metrics to Google. The version used here has no such code. As a second guard, `next.config.ts` sends a Content Security Policy that limits connections, images, media and forms to this site.

## Deploying to Vercel

The connected GitHub repository deploys to [https://ourphotobooth.vercel.app](https://ourphotobooth.vercel.app). `package.json` sets `engines.node` to `24.x`, and `.node-version` is `24`.

If a build stops with `Node.js Version "20.x" is discontinued`, open the project settings, go to Build and Deployment, and set Node.js Version to 24.x. That setting chooses the build image.
