// Figure: graph-based message passing vs a graph-free transformer, and where inference time goes.
function figGraph(root, data) {
  const W = 860, H = 380;
  const mol = data.molecule;
  const n = mol.symbols.length;
  let mode = "graph", ready = false;
  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  segmented(controls.node(), [["graph", "Graph-based MLIP"], ["transformer", "Graph-free transformer"]], "graph", (v) => {
    mode = v;
    update();
  });
  const cutoffWrap = controls.append("span");
  let cutoff = 5;
  slider(cutoffWrap.node(), "Cutoff radius", { min: 1.6, max: 6, step: 0.1, value: cutoff }, (v) => {
    cutoff = v;
    update();
    return `${v.toFixed(1)} Å`;
  });
  const svg = makeSvg(body, W, H);

  const pairs = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const [a, b] = [mol.xyz[i], mol.xyz[j]];
      pairs.push({ i, j, r: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) });
    }

  // Graph view.
  const graph = svg.append("g");
  const gpos = moleculePixels(mol, 300, 150, 26);
  const edgeLayer = graph.append("g");
  drawMolecule(graph.append("g"), mol, gpos);
  const edgeCount = graph.append("text").attr("x", 560).attr("y", 120).style("fill", C.ink).style("font-size", "15px");
  graph.append("text").attr("x", 560).attr("y", 142).style("fill", C.muted).style("font-size", "12px")
    .text("Each connection is computed");
  graph.append("text").attr("x", 560).attr("y", 158).style("fill", C.muted).style("font-size", "12px")
    .text("in every message-passing layer.");

  // Transformer view: atoms as a row of tokens.
  const tf = svg.append("g");
  const order = d3.range(n).sort((a, b) => "HCNO".indexOf(mol.symbols[a]) - "HCNO".indexOf(mol.symbols[b]) || a - b);
  const tx = d3.scalePoint().domain(order).range([70, 790]);
  const TY = 170;
  tf.append("g")
    .selectAll("path")
    .data(pairs)
    .join("path")
    .attr("fill", "none")
    .attr("stroke", C.rule)
    .attr("stroke-width", 0.7)
    .attr("d", (p) => {
      const [x0, x1] = [tx(p.i), tx(p.j)].sort((a, b) => a - b);
      return `M${x0},${TY - 12} A${(x1 - x0) / 2},${((x1 - x0) / 720) * 105} 0 0 1 ${x1},${TY - 12}`;
    });
  tf.append("text").attr("x", 430).attr("y", 46).attr("text-anchor", "middle").style("fill", C.ink2)
    .text("Attention: every pair of atoms");
  tf.append("g")
    .selectAll("circle")
    .data(order)
    .join("circle")
    .attr("cx", (i) => tx(i))
    .attr("cy", TY)
    .attr("r", (i) => RADIUS[mol.symbols[i]])
    .attr("fill", (i) => C.atoms[mol.symbols[i]])
    .attr("stroke", (i) => C.atomEdge[mol.symbols[i]]);
  tf.append("g")
    .selectAll("g")
    .data(order)
    .join("g")
    .attr("transform", (i) => `translate(${tx(i) - 13},${TY + 24})`)
    .call((g) => {
      g.append("line").attr("x1", 13).attr("x2", 13).attr("y1", -10).attr("y2", 0).attr("stroke", C.muted);
      g.append("rect").attr("width", 26).attr("height", 34).attr("rx", 3).attr("fill", C.moeFace).attr("stroke", C.moe);
    });
  tf.append("text").attr("x", 430).attr("y", TY + 78).attr("text-anchor", "middle").style("fill", C.moe)
    .text("Feed-forward layer: each atom on its own");

  // Share of inference time in per-atom operations.
  const BY = 318, BX = 200, BW = 460;
  svg.append("text").attr("x", BX).attr("y", BY - 10).style("fill", C.ink).text("Share of inference time spent on individual atoms");
  svg.append("rect").attr("x", BX).attr("y", BY).attr("width", BW).attr("height", 20).attr("fill", "#e9e9e9");
  const share = svg.append("rect").attr("x", BX).attr("y", BY).attr("height", 20).attr("fill", C.moeFace).attr("stroke", C.moe);
  const shareText = svg.append("text").attr("x", BX + BW + 10).attr("y", BY + 15).style("fill", C.ink).style("font-size", "15px");
  const model = svg.append("text").attr("x", BX).attr("y", BY + 38).style("fill", C.muted).style("font-size", "12px");

  function update() {
    if (!ready) return;
    const isGraph = mode === "graph";
    graph.style("display", isGraph ? null : "none");
    tf.style("display", isGraph ? "none" : null);
    cutoffWrap.style("visibility", isGraph ? "visible" : "hidden");
    const edges = pairs.filter((p) => p.r <= cutoff);
    edgeLayer
      .selectAll("line")
      .data(edges, (p) => `${p.i}-${p.j}`)
      .join("line")
      .attr("x1", (p) => gpos[p.i][0])
      .attr("y1", (p) => gpos[p.i][1])
      .attr("x2", (p) => gpos[p.j][0])
      .attr("y2", (p) => gpos[p.j][1])
      .attr("stroke", C.moe)
      .attr("stroke-opacity", 0.35)
      .attr("stroke-width", 1);
    edgeCount.text(`${edges.length} connected pairs of ${n} atoms`);
    const f = isGraph ? data.profile.graph : data.profile.transformer;
    share.transition().duration(400).attr("width", Math.max(2, BW * f));
    shareText.text(isGraph ? "0.4%" : "89%");
    model.text(isGraph ? "eSEN-sm, measured on OMol25 validation molecules" : "1.28B-parameter graph-free transformer, measured on the same molecules");
  }
  ready = true;
  update();
}
