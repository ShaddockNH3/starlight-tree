# Interactive Xmas Tree 🎄✨

An interactive WebGL Christmas tree built with **Three.js** and **MediaPipe Hands**.  
Move your hand in front of the camera to scale, move, and “explode” the particle tree and glowing ornaments.

---

## Live Demo

Once you enable GitHub Pages, your demo link will look like:

`https://<your-username>.github.io/interactive-xmas-tree/`

For this repo it will be:

`https://HairuFan.github.io/interactive-xmas-tree/`

(After you enable **GitHub Pages → Deploy from a branch → `main` → `/ (root)`**.)

---

## Features

- 🌟 **Solid golden particle star** on the top of the tree  
- 🎄 Tree made entirely of shimmering particles, with a particle trunk and snow ring  
- 🔵 **Glowing ornaments** with soft halos, low-density but bright colors  
- ❄️ Floating snow particles on the ground  
- ✋ **Hand-gesture control** (via MediaPipe Hands):
  - Thumb–index distance → controls **tree scale** and **explosion intensity**
  - Move hand left/right/up/down → the whole tree follows your hand
  - No webcam? The tree runs in an automatic idle animation

---

## How to Run Locally （Mac)

1. Clone this repo:

   ```bash
   git clone https://github.com/HairuFan/interactive-xmas-tree.git
   cd interactive-xmas-tree
2.	Start a simple local server (choose one):
	•	Python 3: python -m http.server 8000
	•	Or Node (if you have npx): npx serve .
3.	Open the browser at: http://localhost:8000/index.html
4.	Allow camera permission when the browser asks. If you deny it, you will still see the automatic animation, but gestures will be disabled.
   
# Tech Stack
	•	Three.js￼ – WebGL rendering
	•	MediaPipe Hands￼ – Real-time hand tracking
	•	Vanilla HTML + CSS + JavaScript (single index.html file)

# License
This project is licensed under the **MIT License** – see the [MIT LICENSES] file for details.
MIT – feel free to fork, modify, and use it in your own holiday projects. 🎁
