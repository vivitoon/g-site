# StitchSketch

A React + Vite app for turning a photo of a knitted or crochet piece into a **draft stitch chart** and a **written row-by-row template**.

## Features

- Upload an image or take a photo on mobile
- Choose `crochet` or `knitting`
- Generate a symbol chart for each stitch cell
- Copy or download the written template
- Ready to deploy on **Vercel**

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

## Deploy to Vercel

1. Push this repository to GitHub.
2. Import the repo into Vercel.
3. Use the detected **Vite** framework preset.
4. Keep the build command as `npm run build`.
5. Keep the output directory as `dist`.

> Note: the current app uses browser-based image sampling to draft a pattern. It is designed as a strong starting point for manual review, not a perfect stitch-recognition engine.
