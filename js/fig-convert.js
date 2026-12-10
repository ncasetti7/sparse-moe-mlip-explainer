// Figure: converting the dense model into the sparse model, one expert and one block at a time.
function figConvert(root, data) {
  const W = 860, H = 440;
  const UNITS = 48, KEEP = 6, CELL = 10, K = 8, BLOCKS = 12;
  const EXPERT = 1;  // carbon
  const STEPS = [
    "Block 1: the carbon atoms pass through the dense feed-forward layer.",
    "Rank the hidden units by their mean absolute activation on these atoms.",
    "Copy the most active units into the carbon expert.",
    "Refit the expert's output weights and distill it against the dense layer's output.",
    "Place the expert in the sparse model.",
    "Repeat for the other experts of block 1, then for blocks 2 to 12. The assembled model is then fine-tuned.",
  ];
  const conv = data.conversion.element;
  let step = 0, playing = null;

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  const back = controls.append("button").attr("class", "plain").attr("type", "button").text("Back");
  const next = controls.append("button").attr("class", "plain").attr("type", "button").text("Next");
  const play = controls.append("button").attr("class", "plain").attr("type", "button").text("Play all");
  const restart = controls.append("button").attr("class", "plain").attr("type", "button").text("Restart");
  const caption = d3.select(body).append("div").attr("class", "sans")
    .style("font-size", "0.9rem").style("color", C.ink).style("min-height", "2.8em").style("margin", "0.2rem 0 0.2rem");
  const svg = makeSvg(body, W, H);

  // Left: the dense layer of block 1 and the expert being built.
  const X0 = 40, ROW_Y = 130, EXP_Y = 250;
  svg.append("rect").attr("x", X0 - 8).attr("y", ROW_Y - 22).attr("width", UNITS * CELL + 16).attr("height", 44)
    .attr("rx", 5).attr("fill", "none").attr("stroke", C.dense);
  svg.append("text").attr("x", X0 - 8).attr("y", ROW_Y + 40).style("fill", C.ink2)
    .text("Dense model, block 1: hidden units of the feed-forward layer");
  const expW = KEEP * CELL + 16;
  const expX = X0 + 120;
  const expert = svg.append("g");
  expert.append("rect").attr("x", expX).attr("y", EXP_Y - 22).attr("width", expW).attr("height", 44).attr("rx", 5)
    .attr("fill", C.moeFace).attr("stroke", C.moe);
  expert.append("text").attr("x", expX + expW / 2).attr("y", EXP_Y + 40).attr("text-anchor", "middle").style("fill", C.moe)
    .text("Carbon expert");
  const atomsG = svg.append("g");
  const cellsG = svg.append("g");
  const chart = svg.append("g").attr("transform", `translate(${X0 + 290},200)`);

  // Right: the sparse model being assembled.
  const MX = 600, MY = 60, ROW = 29, SLOT = 15;
  svg.append("text").attr("x", MX).attr("y", 30).style("fill", C.ink).style("font-weight", 600).text("Sparse model");
  svg.append("g").selectAll("text").data(d3.range(1, K + 1)).join("text")
    .attr("x", (_, k) => MX + 78 + k * (SLOT + 3) + SLOT / 2).attr("y", MY - 8).attr("text-anchor", "middle")
    .style("font-size", "10px").text((d) => d);
  const blocks = svg.append("g").selectAll("g").data(d3.range(BLOCKS)).join("g").attr("transform", (b) => `translate(${MX},${MY + b * ROW})`);
  blocks.append("text").attr("x", 0).attr("y", 12).style("font-size", "11px").text((b) => `Block ${b + 1}`);
  blocks.append("rect").attr("x", 48).attr("width", 24).attr("height", SLOT).attr("rx", 2).attr("fill", "#d9d9d9");
  const slots = blocks.selectAll("rect.slot").data((b) => d3.range(K).map((k) => ({ b, k }))).join("rect").attr("class", "slot")
    .attr("x", (d) => 78 + d.k * (SLOT + 3)).attr("width", SLOT).attr("height", SLOT).attr("rx", 2)
    .attr("fill", "#fff").attr("stroke", C.rule);
  svg.append("text").attr("x", MX + 48).attr("y", MY + BLOCKS * ROW + 6).style("font-size", "10px").style("fill", C.muted)
    .text("attention (copied)       experts 1–8");
  const slotX = (k) => MX + 78 + k * (SLOT + 3);
  const slotY = (b) => MY + b * ROW;

  const r = hashRandom("block1-carbon");
  const acts = d3.range(UNITS).map(() => Math.pow(r(), 3.2));
  const order = d3.range(UNITS).sort((a, b) => acts[b] - acts[a]);
  const rank = new Map(order.map((u, i) => [u, i]));
  const kept = new Set(order.slice(0, KEEP));
  const shade = d3.scaleSequential(d3.interpolateGreys).domain([-0.05, 1]);
  const cells = cellsG.selectAll("rect").data(d3.range(UNITS)).join("rect")
    .attr("width", CELL - 1).attr("height", 22).attr("fill", (u) => shade(acts[u])).attr("stroke-width", 1.5);

  function cellsTo(s, t) {
    cells.transition().duration(t)
      .attr("x", (u) => (s >= 2 && kept.has(u) ? expX + 8 + rank.get(u) * CELL : X0 + (s >= 1 ? rank.get(u) : u) * CELL))
      .attr("y", (u) => (s >= 2 && kept.has(u) ? EXP_Y - 11 : ROW_Y - 11))
      .attr("opacity", (u) => (s >= 4 && kept.has(u) ? 0 : s >= 2 && !kept.has(u) ? 0.5 : 1))
      .attr("stroke", (u) => (s >= 1 && kept.has(u) ? C.moe : "none"));
  }

  function drawAtoms(s) {
    atomsG.selectAll("*").remove();
    if (s !== 0) return;
    const xs = d3.range(6).map((i) => X0 + 50 + i * 75);
    atomsG.selectAll("line").data(xs).join("line").attr("x1", (x) => x).attr("x2", (x) => x).attr("y1", 52).attr("y2", ROW_Y - 24)
      .attr("stroke", C.muted).attr("stroke-dasharray", "2 2");
    atomsG.selectAll("circle").data(xs).join("circle").attr("cx", (x) => x).attr("cy", 40).attr("r", 10)
      .attr("fill", C.atoms.C).attr("stroke", C.atomEdge.C);
    atomsG.selectAll("text").data(xs).join("text").attr("x", (x) => x).attr("y", 44).attr("text-anchor", "middle")
      .style("fill", "#fff").style("font-size", "10px").text("C");
  }

  function drawErrors(s) {
    chart.selectAll("*").remove();
    if (s !== 3) return;
    const e = conv[0];
    const vals = [
      { label: "Top units only", v: e.top[EXPERT] },
      { label: "Refit and distilled", v: e.distill[EXPERT] },
    ];
    const y = d3.scaleLinear().domain([0, Math.max(0.05, d3.max(vals, (d) => d.v) * 1.2)]).range([110, 10]);
    chart.append("text").attr("y", -6).style("fill", C.ink).style("font-weight", 600).text("Held-out relative error");
    const g = chart.selectAll("g").data(vals).join("g").attr("transform", (_, i) => `translate(${10 + i * 95},0)`);
    g.append("rect").attr("width", 56).attr("y", 110).attr("height", 0).attr("fill", (_, i) => (i ? C.moe : "#bdbdbd"))
      .transition().duration(600).attr("y", (d) => y(d.v)).attr("height", (d) => 110 - y(d.v));
    g.append("text").attr("x", 28).attr("y", (d) => y(d.v) - 5).attr("text-anchor", "middle").style("fill", C.ink)
      .text((d) => (d.v < 0.001 ? "< 0.001" : d.v.toFixed(3)));
    g.append("text").attr("x", 28).attr("y", 126).attr("text-anchor", "middle").style("font-size", "11px").text((d) => d.label);
  }

  function fillSlots(s, animate) {
    slots.interrupt();
    const filled = (d) => s >= 5 || (s >= 4 && d.b === 0 && d.k === EXPERT);
    if (s >= 5 && animate) {
      // Block by block, every expert of a block before the next block.
      slots.filter((d) => !(d.b === 0 && d.k === EXPERT))
        .attr("fill", "#fff").attr("stroke", C.rule)
        .transition().delay((d) => d.b * 420 + d.k * 45).duration(200)
        .attr("fill", (d) => C.experts[d.k]).attr("stroke", "none");
      slots.filter((d) => d.b === 0 && d.k === EXPERT).attr("fill", C.experts[EXPERT]).attr("stroke", "none");
      return;
    }
    slots.attr("fill", (d) => (filled(d) ? C.experts[d.k] : "#fff")).attr("stroke", (d) => (filled(d) ? "none" : C.rule));
  }

  function moveExpert(s, animate) {
    expert.interrupt();
    if (s >= 4 && animate && s === 4) {
      const sx = SLOT / expW, sy = SLOT / 44;
      const tx = slotX(EXPERT) - expX * sx, ty = slotY(0) - (EXP_Y - 22) * sy;
      cells.filter((u) => kept.has(u)).transition().duration(300).attr("opacity", 0);
      expert.attr("opacity", 1).transition().duration(900).ease(d3.easeCubicInOut)
        .attr("transform", `translate(${tx},${ty}) scale(${sx},${sy})`)
        .transition().duration(150).attr("opacity", 0)
        .on("end", () => fillSlots(4, false));
      return;
    }
    expert.attr("transform", null).attr("opacity", s >= 4 ? 0 : s >= 2 ? 1 : 0.35);
    fillSlots(s, animate);
  }

  function render(animate) {
    caption.text(`${step + 1}. ${STEPS[step]}`);
    back.property("disabled", step === 0);
    next.property("disabled", step === STEPS.length - 1);
    drawAtoms(step);
    cellsTo(step, animate ? 700 : 0);
    drawErrors(step);
    if (step === 4 && animate) {
      slots.attr("fill", "#fff").attr("stroke", C.rule);
      moveExpert(step, true);
    } else moveExpert(step, animate);
  }

  function stopPlay() {
    if (playing) clearInterval(playing);
    playing = null;
  }
  back.on("click", () => (stopPlay(), (step = Math.max(0, step - 1)), render(false)));
  next.on("click", () => (stopPlay(), (step = Math.min(STEPS.length - 1, step + 1)), render(true)));
  restart.on("click", () => (stopPlay(), (step = 0), render(false)));
  play.on("click", () => {
    stopPlay();
    if (step === STEPS.length - 1) step = 0;
    render(false);
    playing = setInterval(() => {
      step += 1;
      render(true);
      if (step === STEPS.length - 1) stopPlay();
    }, 2400);
  });
  render(false);
}
