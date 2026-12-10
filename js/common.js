// Shared palette and helpers for the figures.
const C = {
  ink: "#161616",
  ink2: "#4a4a4a",
  muted: "#7a7a7a",
  rule: "#d4d4d4",
  faint: "#eeeeec",
  dense: "#7a7a7a",
  moe: "#8a5f91",
  moeFace: "#ece2ee",
  element: "#29476e",
  learned: "#2c6524",
  // Eight experts, muted and distinguishable.
  experts: ["#3b6ea5", "#c26a3d", "#b5483f", "#4f8f5b", "#7d62a6", "#8a6d3b", "#3f8c8c", "#b0892f"],
  atoms: { H: "#f4f4f4", C: "#5a5a5a", N: "#3f5f9e", O: "#c0503f" },
  atomEdge: { H: "#9a9a9a", C: "#3a3a3a", N: "#2d4677", O: "#8f3a2e" },
};

const RADIUS = { H: 6, C: 9, N: 9, O: 9 };

// Element of each expert group for element routing.
const GROUP_OF = { H: 0, C: 1, O: 2, N: 3 };
const GROUP_ELEMENTS = [
  "H",
  "C",
  "O",
  "N",
  "F, Cl, Br, I, At",
  "B, Si, P, S, Se, As, Te, noble gases, …",
  "Sc–Zn, Y–Cd, La–Hg, actinides",
  "Li, Na, Mg, Al, K, Ca, Sn, Pb, …",
];

function makeSvg(container, width, height) {
  return d3
    .select(container)
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet");
}

// Segmented control: options are [value, label]; calls onChange(value).
function segmented(container, options, initial, onChange) {
  const seg = d3.select(container).append("div").attr("class", "seg");
  const buttons = seg
    .selectAll("button")
    .data(options)
    .join("button")
    .attr("type", "button")
    .text((d) => d[1])
    .attr("aria-pressed", (d) => String(d[0] === initial))
    .on("click", (_, d) => {
      buttons.attr("aria-pressed", (o) => String(o[0] === d[0]));
      onChange(d[0]);
    });
  return seg;
}

function slider(container, label, { min, max, step, value }, onInput) {
  const wrap = d3.select(container).append("label");
  wrap.append("span").text(label + " ");
  const input = wrap
    .append("input")
    .attr("type", "range")
    .attr("min", min)
    .attr("max", max)
    .attr("step", step)
    .property("value", value);
  const out = wrap.append("span").attr("class", "readout");
  const update = () => out.text(" " + onInput(+input.property("value")));
  input.on("input", update);
  update();
  return input;
}

function tooltip() {
  const tip = d3.select("body").append("div").attr("class", "tooltip");
  return {
    show(event, html) {
      tip
        .html(html)
        .style("left", event.pageX + 12 + "px")
        .style("top", event.pageY - 10 + "px")
        .style("opacity", 1);
    },
    hide() {
      tip.style("opacity", 0);
    },
  };
}

function arrowMarker(svg, id, color) {
  svg
    .append("defs")
    .append("marker")
    .attr("id", id)
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 8)
    .attr("refY", 5)
    .attr("markerWidth", 6)
    .attr("markerHeight", 6)
    .attr("orient", "auto-start-reverse")
    .append("path")
    .attr("d", "M0,0 L10,5 L0,10 z")
    .attr("fill", color);
}

// Draw a 2D molecule. Returns the atom selection. `pos` maps atom index to [x, y] in pixels.
function drawMolecule(g, mol, pos, { atomFill, atomStroke } = {}) {
  const bonds = g
    .append("g")
    .selectAll("line")
    .data(mol.bonds)
    .join("line")
    .attr("stroke", "#9a9a9a")
    .attr("stroke-width", 2.2);
  const atoms = g
    .append("g")
    .selectAll("circle")
    .data(mol.symbols.map((s, i) => ({ s, i })))
    .join("circle")
    .attr("r", (d) => RADIUS[d.s])
    .attr("fill", (d) => (atomFill ? atomFill(d) : C.atoms[d.s]))
    .attr("stroke", (d) => (atomStroke ? atomStroke(d) : C.atomEdge[d.s]))
    .attr("stroke-width", 1.2);
  const place = () => {
    bonds
      .attr("x1", (b) => pos[b[0]][0])
      .attr("y1", (b) => pos[b[0]][1])
      .attr("x2", (b) => pos[b[1]][0])
      .attr("y2", (b) => pos[b[1]][1]);
    atoms.attr("cx", (d) => pos[d.i][0]).attr("cy", (d) => pos[d.i][1]);
  };
  place();
  return { atoms, bonds, place };
}

// Molecule coordinates scaled to pixels and centered at (cx, cy).
function moleculePixels(mol, cx, cy, scale) {
  const xs = mol.xy.map((p) => p[0]);
  const ys = mol.xy.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  return mol.xy.map(([x, y]) => [cx + (x - mx) * scale, cy - (y - my) * scale]);
}

// Deterministic pseudo-random numbers in [0, 1) from a string.
function hashRandom(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

function formatParams(m) {
  return m >= 1000 ? (m / 1000).toFixed(2) + "B" : Math.round(m) + "M";
}
