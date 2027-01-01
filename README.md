<h1 align="center">OurPhotobooth</h1>

<p align="center">
  Make a photo strip in your browser. Save your favorite poses as an image or replay the countdown as a GIF.
</p>

<p align="center">
  <strong><a href="https://ourphotobooth.vercel.app/booth">Open the booth</a></strong> &nbsp; · &nbsp;
  <a href="#run-locally">Run locally</a> &nbsp; · &nbsp;
  <a href="#deployment">Deployment</a>
</p>

![The strip editor with four photos of the pixel cat mascot, border colors, stickers and download controls](docs/editor.webp)

## Inside the booth

| 01 · Choose a layout | 02 · Take your photos |
| --- | --- |
| ![Layout picker showing the four strip designs](docs/layouts.webp) | ![Live camera preview with the pixel cat and filter controls](docs/camera.webp) |
| Pick a three- or four-shot diagonal strip, a four-shot square, or a six-shot grid. | Allow camera access, choose Normal, B/W, Soft, or Vintage, then press **Start Capture**. Each shot gets a three-second countdown. |

**03 · Finish your strip.** Pick a border color, then drag and resize stickers. Download a **PNG** or **JPG** for the final pose in each frame. Choose **GIF** to include the moments leading up to each shot.

<sub>The screenshots use the project’s pixel cat as a simulated camera feed.</sub>

## Run locally

Use **Node.js 24** and npm. From the repository root:

```bash
npm ci
npm run dev
```

Open [localhost:3000/booth](http://localhost:3000/booth) and select a layout to trigger the camera permission prompt.

Run `npm run lint` to check the code. To preview a production build, run `npm run build` followed by `npm start`.

## How it works

The app uses Next.js 16 (App Router), React 19, TypeScript, and CSS Modules.

- [Booth page](src/app/booth/page.tsx) tracks the selected layout, filter, and photo bursts across all three steps.
- [Camera](src/components/Camera.tsx) uses `react-webcam` to capture a frame every 100 ms during the countdown, plus a final still at zero.
- [Photo editor](src/components/PhotoEditor.tsx) renders the decorated strip with `html2canvas`, encodes animated frames with `gif.js`, and saves downloads with `file-saver`.

## Deployment

The [live site](https://ourphotobooth.vercel.app) deploys from GitHub to Vercel. Keep the project’s **Build and Deployment → Node.js Version** set to **24.x** to match `package.json` and `.node-version`. If a build fails before installation with a discontinued Node.js 20 warning, update that setting and redeploy.

Keep [`public/gif.worker.js`](public/gif.worker.js) available at `/gif.worker.js` so the browser can encode animated strips.
