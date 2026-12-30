# Shazil Shahzad portfolio

A single-page portfolio built around Hokusai's *The Great Wave off Kanagawa* (about 1831, public domain). Plain HTML, CSS and JavaScript, with no build step.

- **Hero:** the painting moves in a WebGL shader and can be seen as a painting, edges, numbers or six colours.
- **ArtSense AI:** k-means clustering runs in the browser and sorts the painting's squares by colour.
- **DocChat:** a scripted example shows how a question finds the closest pieces of a PDF and cites their pages.
- **Motion:** can be paused, and respects the visitor's reduced-motion setting.

## Files
`index.html`, `style.css`, `script.js`, `wave.jpg`, `photo.jpg`, `favicon.svg`, `Shazil-Shahzad-CV.pdf`

## Run locally
Run `python -m http.server` in this folder and open http://localhost:8000. Opening `index.html` directly shows the still painting only, because browsers block the animation on local files.
