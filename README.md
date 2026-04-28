# AcoustiQ - Dynamic Audio Calibration

AcoustiQ is a lightweight, AI-powered web application designed for home cinema enthusiasts and audiophiles. It analyzes your room's real-time acoustic feedback and utilizes the **Google Gemini AI API** to generate a studio-quality parametric EQ calibration profile—completely eliminating the need for expensive, complex manual calibration tools.

## Features
- **Real-Time Frequency Analysis:** Uses your device's microphone and the browser's native Web Audio API to capture room responses.
- **Automated Test Sweeps:** Built-in oscillator plays a 20Hz - 20kHz test tone sweep to accurately measure your room's acoustic profile.
- **AI-Powered Insights:** Integrates with the `gemini-2.5-flash` model to analyze the frequency data and suggest specific corrective adjustments (Gain and Q values) to eliminate bass distortion, phase cancellation, and dead zones.
- **Live Audio Demo:** Listen to the AI's suggested EQ curve applied instantly in the browser using Web Audio `BiquadFilter` nodes before dialing the settings into your physical receiver.
- **Zero Dependencies:** Pure Vanilla HTML, CSS, and JavaScript. No build steps or heavy frameworks required.

## How to Run Locally
Since this app is built with pure Vanilla JS, there is no installation required!
1. Clone or download this repository.
2. Open the `index.html` file directly in any modern web browser.
3. Obtain a free [Google AI Studio API Key](https://aistudio.google.com/app/apikey).
4. Paste your key into the app to unlock the calibration features.

## Hosting on Firebase
This project includes a `firebase.json` file, making it ready to deploy on Firebase Hosting.
1. Install the Firebase CLI.
2. Run `firebase login`.
3. Run `firebase init hosting` and link your project.
4. Run `firebase deploy --only hosting`.

## Tech Stack
- **Structure:** HTML5
- **Styling:** Vanilla CSS (CSS Variables, Glassmorphism, Responsive Grid)
- **Logic:** Vanilla JavaScript (ES6)
- **Audio Processing:** Web Audio API (`AnalyserNode`, `OscillatorNode`, `BiquadFilterNode`)
- **AI Engine:** Google Gemini REST API (`gemini-2.5-flash`)

## License
MIT License
