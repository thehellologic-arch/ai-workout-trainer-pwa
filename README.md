# FormCoach AI — Camera Workout Trainer PWA

A standalone, camera-first AI Workout Trainer Progressive Web App designed for **hands-free tripod workouts** on iPhone Safari and modern mobile/desktop browsers.

## Features
- **On-Device Body Detection & Framing Calibration**: Place your phone on a tripod and open the front camera. MediaPipe `PoseLandmarker` (33 landmarks via WebGL/WASM) runs 100% locally on your device — camera video never leaves your phone.
- **50 / 50 Split-Screen Coaching Interface**:
  - **Upper Half**: Procedural athletic Trainer Avatar demonstrating ideal form + dynamic **green posture correction guides** (alignment lines, overhead targets, directional arrows) whenever your form drifts.
  - **Lower Half**: Mirrored live front-camera feed with color-coded pose skeleton (green = clean, amber/red = fix), giant tripod-readable Rep/Timer & Posture Score counters, and live trainer subtitles.
- **AI Voice Coach & Automatic Rep Counter**: Announces warm-ups (*"Okay, now let's get started! Warm-up: Jumping Jacks..."*), counts every rep aloud, detects posture faults in real time, and rewards you when you fix them.
- **Adaptive Overload ("Boost") Sets**: When you crush your planned sets with strong form, FormCoach AI challenges you to **1 extra bonus heavy/overload set** tailored to your home equipment (Lifeline machine, dumbbells, or bodyweight) — accept hands-free by holding your hand overhead!
- **Interactive Demo Mode**: Preview the complete AI calibration, posture fault detection, rep counting, and boost set flow anywhere without needing a camera.

## Install on iPhone (Safari)
1. Open the live GitHub Pages URL (`https://thehellologic-arch.github.io/ai-workout-trainer-pwa/`) in **iPhone Safari**.
2. Tap **Share** → **Add to Home Screen**.
3. Open **FormCoach AI**, prop your phone on a tripod 2–2.5m away, and tap **Start Live Front-Camera Session**.

## Local Development
Zero build step required — serve with any static HTTP server:
```bash
python3 -m http.server 8000
```
