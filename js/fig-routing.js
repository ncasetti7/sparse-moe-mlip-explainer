// Figures: an atom routed by element or by a learned router, and the learned-routing heatmap.

// Routing-analysis row of each atom: element plus bonding environment for H and C.
function atomTypes(mol, rows) {
  const nbr = mol.symbols.map(() => []);
  mol.bonds.forEach(([i, j]) => (nbr[i].push(j), nbr[j].push(i)));
  return mol.symbols.map((s, i) => {
    let name = s;
    if (s === "H") name = mol.symbols[nbr[i][0]] === "C" ? "H (C–H)" : "H (X–H)";
    if (s === "C") name = nbr[i].length === 4 ? "C (sp³)" : nbr[i].length === 3 ? "C (sp²)" : "C (sp)";
    return { name, row: rows.indexOf(name) };
  });
}

function routingFigure(root, data, kind) {
  const W = 860, H = 340, K = 8;
  const mol = data.molecule;
  const n = mol.symbols.length;
  const LAYER = 6;  // layer 7, the layer with the most element specialization
  const types = atomTypes(mol, data.routing.rows);
  const scores = types.map((t) => data.routing.assign[LAYER][t.row]);
  const expertOf = (i) =>
    kind === "element" ? GROUP_OF[mol.symbols[i]] : d3.maxIndex(scores[i]);
  // Share of all atoms per expert: training-set element shares, or the learned layer's loads.
  const loads =
    kind === "element"
      ? data.element_shares
      : d3.range(K).map((k) => {
          const a = data.routing.atoms;
          return d3.sum(a, (c, r) => c * data.routing.assign[LAYER][r][k]) / d3.sum(a);
        });

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  controls.append("button").attr("class", "plain").attr("type", "button").text("Replay").on("click", () => run());
  const svg = makeSvg(body, W, H);

  const home = moleculePixels(mol, 150, 185, 22);
  const color = d3.range(n).map(() => null);
  const view = drawMolecule(svg.append("g"), mol, home);
  view.atoms.style("cursor", "pointer").on("click", (_, d) => {
    stop();
    route(d.i);
  });
  svg.append("text").attr("x", 150).attr("y", 30).attr("text-anchor", "middle").style("fill", C.ink).style("font-weight", 600)
    .text("Acetaminophen");

  const ey = d3.scalePoint().domain(d3.range(K)).range([70, 300]);
  const EX = 640, EW = 96;
  svg.append("text").attr("x", EX).attr("y", 30).style("fill", C.ink).style("font-weight", 600).text("Experts");
  svg.append("text").attr("x", EX + EW + 14).attr("y", 30).style("fill", C.muted).style("font-size", "11px").text("share of atoms");
  const experts = svg.append("g").selectAll("g").data(d3.range(K)).join("g").attr("transform", (k) => `translate(${EX},${ey(k) - 12})`);
  const expRect = experts.append("rect").attr("width", EW).attr("height", 24).attr("rx", 4).attr("fill", "#fff").attr("stroke", C.moe);
  experts.append("text").attr("x", EW / 2).attr("y", 16).attr("text-anchor", "middle").text((k) => `Expert ${k + 1}`);
  const lx = d3.scaleLinear().domain([0, 0.5]).range([0, 90]);
  experts.append("rect").attr("x", EW + 14).attr("y", 6).attr("height", 12).attr("width", (k) => Math.max(1, lx(loads[k])))
    .attr("fill", kind === "element" ? C.element : C.learned).attr("opacity", 0.75);
  experts.append("text").attr("x", (k) => EW + 20 + Math.max(1, lx(loads[k]))).attr("y", 16).style("font-size", "11px")
    .text((k) => (loads[k] >= 0.01 ? Math.round(loads[k] * 100) + "%" : (loads[k] * 100).toFixed(1) + "%"));

  // Middle: the element lookup table, or the router with its scores.
  const mid = svg.append("g");
  let target;  // (i) => [x, y] where the atom copy stops in the middle
  let highlight;  // (i) => void
  if (kind === "element") {
    const names = ["H", "C", "O", "N", "F, Cl, Br, I", "B, Si, P, S, …", "Sc–Zn, Y–Cd, …", "Li, Na, Mg, …"];
    const MX = 330, MW = 200;
    mid.append("text").attr("x", MX).attr("y", 30).style("fill", C.ink).style("font-weight", 600).text("Element lookup");
    mid.append("rect").attr("x", MX).attr("y", ey(0) - 18).attr("width", MW).attr("height", ey(K - 1) - ey(0) + 36).attr("rx", 5)
      .attr("fill", "#fff").attr("stroke", C.element);
    const rowsG = mid.selectAll("g.row").data(d3.range(K)).join("g").attr("class", "row");
    const rowBg = rowsG.append("rect").attr("x", MX + 4).attr("y", (k) => ey(k) - 11).attr("width", MW - 8).attr("height", 22)
      .attr("rx", 3).attr("fill", "transparent");
    rowsG.append("text").attr("x", MX + 40).attr("y", (k) => ey(k) + 4).style("fill", C.ink).text((k) => names[k]);
    rowsG.append("text").attr("x", MX + MW - 12).attr("y", (k) => ey(k) + 4).attr("text-anchor", "end").text((k) => `→ ${k + 1}`);
    target = (i) => [MX + 20, ey(expertOf(i))];
    highlight = (i) => rowBg.attr("fill", (k) => (k === expertOf(i) ? "#dfe6ef" : "transparent"));
  } else {
    const RX = 300, RW = 90, RY = (ey(0) + ey(K - 1)) / 2;
    mid.append("text").attr("x", RX).attr("y", 30).style("fill", C.ink).style("font-weight", 600).text("Router");
    mid.append("rect").attr("x", RX).attr("y", RY - 30).attr("width", RW).attr("height", 60).attr("rx", 5)
      .attr("fill", "#e3ece1").attr("stroke", C.learned);
    mid.append("text").attr("x", RX + RW / 2).attr("y", RY + 4).attr("text-anchor", "middle").style("fill", C.learned).text("linear layer");
    const SX = 420, sx = d3.scaleLinear().domain([0, 1]).range([0, 160]);
    mid.append("text").attr("x", SX).attr("y", 30).style("fill", C.ink).style("font-weight", 600).text("Score per expert");
    const bars = mid.selectAll("rect.score").data(d3.range(K)).join("rect").attr("class", "score")
      .attr("x", SX).attr("y", (k) => ey(k) - 7).attr("height", 14).attr("width", 0).attr("fill", "#c9d7c6");
    const vals = mid.selectAll("text.score").data(d3.range(K)).join("text").attr("class", "score")
      .attr("x", SX).attr("y", (k) => ey(k) + 4).style("font-size", "11px");
    mid.append("line").attr("x1", SX).attr("x2", SX).attr("y1", ey(0) - 12).attr("y2", ey(K - 1) + 12).attr("stroke", C.rule);
    target = () => [RX + RW / 2, RY - 44];
    highlight = (i) => {
      const best = expertOf(i);
      bars.transition().duration(400).attr("width", (k) => sx(scores[i][k]))
        .attr("fill", (k) => (k === best ? C.learned : "#c9d7c6"));
      vals.transition().duration(400).attr("x", (k) => SX + sx(scores[i][k]) + 5)
        .text((k) => (scores[i][k] * 100).toFixed(2) + "%");
    };
  }

  const flyer = svg.append("g");
  let timers = [];
  const after = (ms, fn) => timers.push(setTimeout(fn, ms));
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function route(i) {
    const s = mol.symbols[i];
    const k = expertOf(i);
    flyer.selectAll("*").interrupt().remove();
    expRect.attr("fill", "#fff");
    const copy = flyer.append("circle").attr("r", RADIUS[s] + 1).attr("fill", C.atoms[s]).attr("stroke", C.atomEdge[s])
      .attr("cx", home[i][0]).attr("cy", home[i][1]);
    const [mx, my] = target(i);
    copy.transition().duration(700).ease(d3.easeCubicInOut).attr("cx", mx).attr("cy", my)
      .on("end", () => highlight(i))
      .transition().delay(600).duration(700).ease(d3.easeCubicInOut).attr("cx", EX - 14).attr("cy", ey(k))
      .on("end", () => {
        expRect.attr("fill", (j) => (j === k ? C.moeFace : "#fff"));
        color[i] = C.experts[k];
        view.atoms.attr("fill", (d) => color[d.i] || C.atoms[d.s]).attr("stroke", (d) => (color[d.i] ? "#fff" : C.atomEdge[d.s]));
      });
  }

  function run() {
    stop();
    color.fill(null);
    view.atoms.attr("fill", (d) => C.atoms[d.s]).attr("stroke", (d) => C.atomEdge[d.s]);
    // Heavy atoms first, then a few hydrogens.
    const seq = d3.range(n).filter((i) => mol.symbols[i] !== "H").concat(d3.range(n).filter((i) => mol.symbols[i] === "H").slice(0, 3));
    seq.forEach((i, t) => after(t * 2200, () => route(i)));
  }

  new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting) {
      run();
      obs.disconnect();
    }
  }, { threshold: 0.4 }).observe(root);
}

function figElement(root, data) {
  routingFigure(root, data, "element");
}

function figRouter(root, data) {
  routingFigure(root, data, "learned");
}
