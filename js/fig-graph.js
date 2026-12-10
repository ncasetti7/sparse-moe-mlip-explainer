// Figure: animated pass of a molecule through a graph-based MLIP or a graph-free transformer.
function figGraph(root, data) {
  const W = 860, H = 430, CUTOFF = 3.0;
  const mol = data.molecule;
  const n = mol.symbols.length;
  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  let mode = "graph";
  segmented(controls.node(), [["graph", "Graph-based MLIP"], ["transformer", "Graph-free transformer"]], mode, (v) => {
    mode = v;
    play();
  });
  controls.append("button").attr("class", "plain").attr("type", "button").text("Replay").on("click", () => play());
  const svg = makeSvg(body, W, H);
  arrowMarker(svg, "graph-force", C.moe);
  arrowMarker(svg, "graph-flow", C.muted);

  const home = moleculePixels(mol, 280, 200, 26);
  const edges = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [mol.xyz[i], mol.xyz[j]];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= CUTOFF) edges.push([i, j]);
    }
  // Illustrative force on each atom.
  const rnd = hashRandom("forces");
  const force = d3.range(n).map(() => {
    const a = rnd() * 2 * Math.PI, len = 12 + 18 * rnd();
    return [Math.cos(a) * len, Math.sin(a) * len];
  });
  // Token order for the transformer: heavy atoms, then hydrogens.
  const order = d3.range(n).sort((a, b) => (mol.symbols[a] === "H") - (mol.symbols[b] === "H") || a - b);
  const slot = new Map(order.map((i, k) => [i, k]));
  const tokenX = (i) => 60 + slot.get(i) * 29;
  const TY = 215;

  const layers = {
    arcs: svg.append("g"),
    edges: svg.append("g"),
    ffn: svg.append("g"),
    bonds: svg.append("g"),
    msgs: svg.append("g"),
    atoms: svg.append("g"),
    forces: svg.append("g"),
    labels: svg.append("g"),
  };
  const status = svg.append("text").attr("x", 30).attr("y", 30).style("fill", C.ink).style("font-size", "14px");
  const bonds = layers.bonds.selectAll("line").data(mol.bonds).join("line").attr("stroke", "#9a9a9a").attr("stroke-width", 2.2);
  const atoms = layers.atoms.selectAll("circle").data(d3.range(n)).join("circle")
    .attr("r", (i) => RADIUS[mol.symbols[i]])
    .attr("fill", (i) => C.atoms[mol.symbols[i]])
    .attr("stroke", (i) => C.atomEdge[mol.symbols[i]]).attr("stroke-width", 1.2);

  // Output panel.
  const out = svg.append("g").attr("transform", "translate(680,150)");
  out.append("rect").attr("width", 150).attr("height", 70).attr("rx", 6).attr("fill", C.faint).attr("stroke", C.ink2);
  out.append("text").attr("x", 75).attr("y", 30).attr("text-anchor", "middle").style("fill", C.ink).style("font-size", "15px").style("font-weight", 600).text("Energy");
  out.append("text").attr("x", 75).attr("y", 52).attr("text-anchor", "middle").style("fill", C.muted).style("font-size", "12px").text("and a force on each atom");
  const flow = svg.append("line").attr("x1", 600).attr("x2", 672).attr("y1", 185).attr("y2", 185)
    .attr("stroke", C.muted).attr("stroke-width", 1.5).attr("marker-end", "url(#graph-flow)");

  // Share of inference time in per-atom operations.
  const BY = 372, BX = 200, BW = 460;
  const bar = svg.append("g");
  bar.append("text").attr("x", BX).attr("y", BY - 10).style("fill", C.ink).text("Share of inference time spent on individual atoms");
  bar.append("rect").attr("x", BX).attr("y", BY).attr("width", BW).attr("height", 20).attr("fill", "#e9e9e9");
  const share = bar.append("rect").attr("x", BX).attr("y", BY).attr("height", 20).attr("fill", C.moeFace).attr("stroke", C.moe);
  const shareText = bar.append("text").attr("x", BX + BW + 10).attr("y", BY + 15).style("fill", C.ink).style("font-size", "15px");
  const model = bar.append("text").attr("x", BX).attr("y", BY + 38).style("fill", C.muted).style("font-size", "12px");

  let timers = [];
  const after = (ms, fn) => timers.push(setTimeout(fn, ms));

  function place(pos, t = 0) {
    atoms.transition("move").duration(t).attr("cx", (i) => pos[i][0]).attr("cy", (i) => pos[i][1]);
    bonds.transition("move").duration(t)
      .attr("x1", (b) => pos[b[0]][0]).attr("y1", (b) => pos[b[0]][1])
      .attr("x2", (b) => pos[b[1]][0]).attr("y2", (b) => pos[b[1]][1]);
  }

  function reset() {
    timers.forEach(clearTimeout);
    timers = [];
    svg.selectAll("*").interrupt();
    for (const g of [layers.arcs, layers.edges, layers.ffn, layers.msgs, layers.forces, layers.labels]) g.selectAll("*").remove();
    place(home);
    bonds.attr("opacity", 1);
    out.attr("opacity", 0);
    flow.attr("opacity", 0);
    share.attr("width", 0);
    shareText.text("");
    model.text("");
    status.text("");
  }

  function showForces(pos) {
    layers.forces.selectAll("line").data(d3.range(n)).join("line")
      .attr("x1", (i) => pos[i][0]).attr("y1", (i) => pos[i][1])
      .attr("x2", (i) => pos[i][0]).attr("y2", (i) => pos[i][1])
      .attr("stroke", C.moe).attr("stroke-width", 2).attr("marker-end", "url(#graph-force)")
      .transition().duration(600)
      .attr("x2", (i) => pos[i][0] + force[i][0]).attr("y2", (i) => pos[i][1] + force[i][1]);
  }

  function finish(fraction, label, who) {
    flow.transition().duration(400).attr("opacity", 1);
    out.transition().delay(300).duration(400).attr("opacity", 1);
    showForces(home);
    after(900, () => {
      share.transition().duration(600).attr("width", Math.max(2, BW * fraction));
      shareText.text(label);
      model.text(who);
    });
  }

  function messages(round) {
    status.text(`Message passing, layer ${round + 1}`);
    const dots = edges.flatMap(([i, j]) => [[i, j], [j, i]]);
    layers.msgs.selectAll("circle").data(dots).join("circle")
      .attr("r", 2.6).attr("fill", C.moe)
      .attr("cx", (d) => home[d[0]][0]).attr("cy", (d) => home[d[0]][1]).attr("opacity", 1)
      .transition().duration(900).ease(d3.easeCubicInOut)
      .attr("cx", (d) => home[d[1]][0]).attr("cy", (d) => home[d[1]][1])
      .transition().duration(150).attr("opacity", 0);
  }

  function playGraph() {
    const c = 3;  // the nitrogen
    status.text(`Connect atoms closer than ${CUTOFF.toFixed(0)} Å`);
    layers.labels.append("circle").attr("cx", home[c][0]).attr("cy", home[c][1]).attr("r", 0)
      .attr("fill", "none").attr("stroke", C.ink2).attr("stroke-dasharray", "4 3")
      .transition().duration(1000).attr("r", CUTOFF * 26)
      .transition().delay(900).duration(500).attr("opacity", 0);
    after(1100, () =>
      layers.edges.selectAll("line").data(edges).join("line")
        .attr("x1", (e) => home[e[0]][0]).attr("y1", (e) => home[e[0]][1])
        .attr("x2", (e) => home[e[1]][0]).attr("y2", (e) => home[e[1]][1])
        .attr("stroke", C.moe).attr("stroke-width", 1).attr("opacity", 0)
        .transition().duration(700).attr("opacity", 0.35)
    );
    after(2200, () => messages(0));
    after(3400, () => messages(1));
    after(4600, () => messages(2));
    after(5900, () => {
      status.text("Predict the energy and forces");
      finish(data.profile.graph, "0.4%", "eSEN-sm, measured on OMol25 validation molecules");
    });
  }

  function playTransformer() {
    const row = d3.range(n).map((i) => [tokenX(i), TY]);
    status.text("Each atom becomes a token");
    bonds.transition("fade").duration(500).attr("opacity", 0);
    after(300, () => place(row, 1100));
    const ffn = layers.ffn.selectAll("rect").data(d3.range(n)).join("rect")
      .attr("x", (i) => tokenX(i) - 11).attr("y", TY + 22).attr("width", 22).attr("height", 30).attr("rx", 3)
      .attr("fill", "#fff").attr("stroke", C.moe).attr("opacity", 0);
    after(1400, () => ffn.transition().duration(400).attr("opacity", 1));
    const pairs = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
    const arcs = layers.arcs.selectAll("path").data(pairs).join("path")
      .attr("fill", "none").attr("stroke", C.moe).attr("stroke-width", 0.6).attr("opacity", 0)
      .attr("d", ([i, j]) => {
        const [x0, x1] = [tokenX(i), tokenX(j)].sort((a, b) => a - b);
        return `M${x0},${TY - 12} A${(x1 - x0) / 2},${((x1 - x0) / 560) * 115} 0 0 1 ${x1},${TY - 12}`;
      });
    const pass = (layer, t0) => {
      after(t0, () => {
        status.text(`Attention over all pairs of atoms, layer ${layer}`);
        arcs.transition().duration(500).attr("opacity", 0.35).transition().delay(500).duration(400).attr("opacity", 0.08);
      });
      after(t0 + 1300, () => {
        status.text(`Feed-forward layer on each atom separately, layer ${layer}`);
        ffn.transition().delay((i) => slot.get(i) * 35).duration(200).attr("fill", C.moeFace)
          .transition().duration(400).attr("fill", "#fff");
      });
    };
    pass(1, 1900);
    pass(2, 4000);
    after(6200, () => {
      status.text("Predict the energy and forces");
      arcs.transition().duration(400).attr("opacity", 0);
      ffn.transition().duration(400).attr("opacity", 0);
      place(home, 1000);
      bonds.transition("fade").delay(800).duration(400).attr("opacity", 1);
    });
    after(7300, () => finish(data.profile.transformer, "89%", "1.28B-parameter graph-free transformer, measured on the same molecules"));
  }

  function play() {
    reset();
    if (mode === "graph") playGraph();
    else playTransformer();
  }

  // Start when the figure scrolls into view.
  new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting) {
      play();
      obs.disconnect();
    }
  }, { threshold: 0.4 }).observe(root);
  reset();
}
