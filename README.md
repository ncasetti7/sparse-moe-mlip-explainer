# Sparse MoE MLIP: interactive explainer

Static page (HTML, CSS, D3) introducing the method of *Sparse Mixture of Experts for
Accelerating Machine-Learned Interatomic Potentials*. No build step.

- `index.html`, `style.css`: text and layout
- `js/`: one file per figure, `common.js` for shared helpers, `main.js` to load the data
- `data/site.json`: numbers shown on the page, written by `tools/prep.py` from `data/raw/`
- `vendor/d3.min.js`: D3 v7.9.0

Preview locally with `python3 -m http.server` and open <http://localhost:8000>.
