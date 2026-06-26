# AI-Powered Video Accessibility

A Next.js 15 demo that achieves a **100/100 WCAG 2.1 A/AA score** for video accessibility using Cloudinary's AI transcription and native video player.

## What it does

- **AI captions** — one API call triggers Cloudinary's transcription pipeline, which generates a `.transcript` JSON and `.vtt` WebVTT file automatically
- **Paced subtitles** — the Cloudinary Video Player reads the transcript natively and renders word-highlighted, karaoke-style captions (`maxWords: 5, wordHighlight: true`) with no manual VTT authoring
- **AI chaptering** — `auto_chaptering: true` creates chapter markers; the player discovers them via `textTracks()` polling and populates the chapters button and sidebar
- **Live synced transcript** — a sidebar panel follows word timing in real time; clicking any line seeks the player
- **Caption style picker** — 6 presets (default transparent, subtle, yellow, high-contrast, large-print, dark); styles inject dynamically via `<style>` without re-sourcing the player
- **WCAG self-audit** — a live `runWcagAudit()` function evaluates all 7 criteria and updates the compliance panel as state changes

## WCAG 2.1 coverage

| Criterion | Level | How it passes |
|---|---|---|
| 1.2.2 Captions | A | AI transcript → native VTT discovery |
| 1.2.3 Media Alternative | A | Live synced transcript panel |
| 1.2.5 Audio Description | AA | Speaker narration confirmed via transcript |
| 2.1.1 Keyboard | A | Video.js player controls |
| 2.2.2 Pause, Stop, Hide | A | No autoplay; pause always visible |
| 1.4.3 Contrast Minimum | AA | High-contrast player color theme |
| 4.1.2 Name, Role, Value | A | `aria-label` on video element |

## Stack

- **Next.js 15** App Router with server actions (`'use server'`)
- **Cloudinary SDK v2** — `uploader.explicit()` for transcription trigger; `api.resource()` for Admin API polling
- **cloudinary-video-player v4** — native transcript discovery, chapters button, keyboard controls
- **React 19** / TypeScript

## Setup

```bash
npm install
```

Create `.env.local`:

```
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## How transcription works

Upload a video → the app calls `triggerTranscriptionAction(publicId)`, which hits the Cloudinary Admin API:

```typescript
await cloudinary.uploader.explicit(publicId, {
  resource_type: 'video',
  type: 'upload',
  auto_transcription: true,
  auto_chaptering: true,
})
```

The app then polls `getTranscriptAction(publicId)` every 4 seconds. Once the `.transcript` JSON appears, the player is re-sourced with native caption discovery enabled — no VTT URL needed.

## Default video

The preloaded example is a talking-head tutorial (`governance/uploads/b4pe9nqlkdpbnvokqepf`, 141s, 2560×1440). Transcription and chaptering were triggered on 2026-06-26 and are ready without waiting.
