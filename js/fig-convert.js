// Figure: converting one dense feed-forward layer into an expert, step by step.
function figConvert(root, data) {
  const W = 860, H = 340;
  const UNITS = 48, KEEP = 6, CELL = 10;
  const STEPS = [
    "1. The atoms routed to this expert pass through the dense layer.",
    "2. Rank the dense layer's hidden units by their mean absolute activation on these atoms.",
    "3. Copy the most active units into the expert.",
    "4. Refit the expert's output weights and distill it against the dense layer's output.",
  ];
  const NAMES = ["Hydrogen", "Carbon", "Oxygen", "Nitrogen", "Halogens", "Other p-block", "Transition metals", "Other metals"];
  const SYMBOL = ["H", "C", "O", "N", "Cl", "S", "Fe", "Na"];
  const conv = data.conversion.element;
  let step = 0, expert = 1, layer = 7, ready = false;

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  const back = controls.append("button").attr("class", "plain").attr("type", "button").text("Back");
  const next = controls.append("button").attr("class", "plain").attr("type", "button").text("Next");
  const expertSel = controls.append("label");
  expertSel.append("span").text("Expert ");
  const select = expertSel.append("select").style("font", "inherit");
  select.selectAll("option").data(NAMES).join("option").attr("value", (_, i) => i).text((d) => d);
  select.property("value", expert).on("change", () => {
    expert = +select.property("value");
    reset();
  });
  const layerWrap = controls.append("span");
  slider(layerWrap.node(), "Layer", { min: 1, max: 12, step: 1, value: layer }, (v) => {
    layer = v;
    if (ready) {
      drawErrors();
      drawStrip();
    }
    return `${v} of 12`;
  });
  const caption = d3.select(body).append("div").attr("class", "sans")
    .style("font-size", "0.9rem").style("color", C.ink).style("min-height", "1.4em").style("margin", "0.2rem 0 0.4rem");
  const svg = makeSvg(body, W, H);

  const X0 = 40, ROW_Y = 92, EXP_Y = 220;
  const atomsG = svg.append("g");
  const denseG = svg.append("g");
  denseG.append("rect").attr("x", X0 - 8).attr("y", ROW_Y - 30).attr("width", UNITS * CELL + 16).attr("height", 62)
    .attr("rx", 5).attr("fill", "none").attr("stroke", C.dense);
  denseG.append("text").attr("x", X0 - 8).attr("y", ROW_Y + 48).style("fill", C.ink).text("Dense feed-forward layer: hidden units");
  const expertG = svg.append("g");
  const expW = KEEP * CELL + 16;
  const expX = X0 + (UNITS * CELL) / 2 - expW / 2;
  expertG.append("rect").attr("x", expX).attr("y", EXP_Y - 22).attr("width", expW).attr("height", 44).attr("rx", 5)
    .attr("fill", C.moeFace).attr("stroke", C.moe);
  const expLabel = expertG.append("text").attr("x", expX + expW / 2).attr("y", EXP_Y + 40).attr("text-anchor", "middle").style("fill", C.moe);
  const cellsG = svg.append("g");
  const chart = svg.append("g").attr("transform", "translate(600,40)");
  const strip = svg.append("g").attr("transform", `translate(${X0 - 8},300)`);

  let acts = [];
  function activations() {
    const r = hashRandom("expert" + expert + "layer" + layer);
    // Heavy-tailed: most units weakly active, a few strongly.
    return d3.range(UNITS).map(() => Math.pow(r(), 3.2));
  }

  function cellX(rank) {
    return X0 + rank * CELL;
  }

  function drawCells(sorted) {
    const order = d3.range(UNITS).sort((a, b) => acts[b] - acts[a]);
    const rankOf = new Map(order.map((u, r) => [u, r]));
    const color = d3.scaleSequential(d3.interpolateGreys).domain([-0.05, 1]);
    const kept = new Set(order.slice(0, KEEP));
    cellsG
      .selectAll("rect")
      .data(d3.range(UNITS), (u) => u)
      .join("rect")
      .attr("width", CELL - 1)
      .attr("height", 22)
      .attr("fill", (u) => color(acts[u]))
      .attr("stroke", (u) => (sorted && kept.has(u) ? C.moe : "none"))
      .attr("stroke-width", 1.5)
      .transition()
      .duration(700)
      .attr("x", (u) => {
        if (step >= 2 && kept.has(u)) return expX + 8 + rankOf.get(u) * CELL;
        return cellX(sorted ? rankOf.get(u) : u);
      })
      .attr("y", (u) => (step >= 2 && kept.has(u) ? EXP_Y - 11 : ROW_Y - 11))
      .attr("opacity", (u) => (step >= 2 && !kept.has(u) ? 0.25 : 1));
  }

  function drawAtoms() {
    const sym = SYMBOL[expert];
    const show = step === 0;
    atomsG.selectAll("*").remove();
    if (!show) return;
    const xs = d3.range(6).map((i) => X0 + 60 + i * 70);
    atomsG.selectAll("circle").data(xs).join("circle")
      .attr("cx", (x) => x).attr("cy", 22).attr("r", 9)
      .attr("fill", C.experts[expert]).attr("stroke", "#fff");
    atomsG.selectAll("text").data(xs).join("text")
      .attr("x", (x) => x).attr("y", 26).attr("text-anchor", "middle").style("fill", "#fff").style("font-size", "10px").text(sym);
    atomsG.selectAll("line").data(xs).join("line")
      .attr("x1", (x) => x).attr("x2", (x) => x).attr("y1", 33).attr("y2", ROW_Y - 32)
      .attr("stroke", C.muted).attr("stroke-dasharray", "2 2");
  }

  function drawErrors() {
    chart.selectAll("*").remove();
    if (step < 3) return;
    const e = conv[layer - 1];
    const vals = [
      { label: "Top units only", v: e.top[expert] },
      { label: "Refit and distilled", v: e.distill[expert] },
    ];
    const max = Math.max(0.1, d3.max(vals, (d) => d.v) * 1.15);
    const y = d3.scaleLinear().domain([0, max]).range([190, 20]);
    chart.append("text").attr("x", 0).attr("y", 0).style("fill", C.ink).style("font-weight", 600).text("Held-out relative error");
    chart.append("text").attr("x", 0).attr("y", 15).style("fill", C.muted).style("font-size", "11px")
      .text(`${NAMES[expert]} expert, layer ${layer}`);
    const g = chart.selectAll("g.b").data(vals).join("g").attr("class", "b").attr("transform", (_, i) => `translate(${20 + i * 120},0)`);
    g.append("rect").attr("width", 70).attr("y", (d) => y(d.v)).attr("height", (d) => 190 - y(d.v))
      .attr("fill", (_, i) => (i ? C.moe : "#bdbdbd"));
    g.append("text").attr("x", 35).attr("y", (d) => y(d.v) - 5).attr("text-anchor", "middle").style("fill", C.ink)
      .text((d) => (d.v < 0.001 ? "<0.001" : d.v.toFixed(3)));
    g.append("text").attr("x", 35).attr("y", 206).attr("text-anchor", "middle").style("font-size", "11px").text((d) => d.label);
  }

  function drawStrip() {
    strip.selectAll("*").remove();
    strip.append("text").attr("y", -6).style("font-size", "11px").style("fill", C.muted)
      .text("Transformer blocks, converted in order");
    strip.selectAll("rect").data(d3.range(12)).join("rect")
      .attr("x", (i) => i * 40).attr("width", 36).attr("height", 14).attr("rx", 2)
      .attr("fill", (i) => (i < layer - 1 ? C.moe : i === layer - 1 ? C.moeFace : "#ededed"))
      .attr("stroke", (i) => (i === layer - 1 ? C.moe : "none"));
  }

  function render() {
    caption.text(STEPS[step]);
    back.property("disabled", step === 0);
    next.property("disabled", step === STEPS.length - 1);
    expLabel.text(`${NAMES[expert]} expert (keeps ${KEEP} of ${UNITS} units)`);
    expertG.style("opacity", step >= 2 ? 1 : 0.35);
    drawAtoms();
    drawCells(step >= 1);
    drawErrors();
    drawStrip();
  }

  function reset() {
    acts = activations();
    render();
  }

  back.on("click", () => ((step = Math.max(0, step - 1)), render()));
  next.on("click", () => ((step = Math.min(STEPS.length - 1, step + 1)), render()));
  ready = true;
  reset();
}
