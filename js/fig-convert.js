// Figure: converting the dense model into the sparse model, one expert and one block at a time.
function figConvert(root, data) {
  const W = 860, H = 440;
  const UNITS = 48, KEEP = 6, CELL = 10, K = 8, BLOCKS = 12;
  const EXPERT = 0;  // hydrogen
  const STEPS = [
    "The hydrogen atoms pass through the dense feed-forward layer of block 1.",
    "Rank the hidden units by their mean absolute activation on these atoms.",
    "Copy the most active units into the hydrogen expert.",
    "Refit the expert's output weights and distill it against the dense layer's output.",
    "Place the expert in the sparse model.",
    "Repeat for the other experts of block 1, then block by block for the rest of the model. The assembled model is then fine-tuned.",
  ];
  const conv = data.conversion.element;
  let step = 0, timers = [];

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  const back = controls.append("button").attr("class", "plain").attr("type", "button").text("Back");
  const next = controls.append("button").attr("class", "plain").attr("type", "button").text("Next");
  const caption = d3.select(body).append("div").attr("class", "sans")
    .style("font-size", "0.9rem").style("color", C.ink).style("min-height", "2.8em").style("margin", "0.2rem 0 0.2rem");
  const svg = makeSvg(body, W, H);

  // Left: the dense layer being converted and the expert being built.
  const X0 = 40, ROW_Y = 130, EXP_Y = 250;
  svg.append("rect").attr("x", X0 - 8).attr("y", ROW_Y - 22).attr("width", UNITS * CELL + 16).attr("height", 44)
    .attr("rx", 5).attr("fill", "none").attr("stroke", C.dense);
  const denseLabel = svg.append("text").attr("x", X0 - 8).attr("y", ROW_Y + 40).style("fill", C.ink2);
  const expW = KEEP * CELL + 16;
  const expX = X0 + 120;
  const expert = svg.append("g");
  expert.append("rect").attr("x", expX).attr("y", EXP_Y - 22).attr("width", expW).attr("height", 44).attr("rx", 5)
    .attr("fill", C.moeFace).attr("stroke", C.moe);
  expert.append("text").attr("x", expX + expW / 2).attr("y", EXP_Y + 40).attr("text-anchor", "middle").style("fill", C.moe)
    .text("Hydrogen expert");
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
  const blockLabel = blocks.append("text").attr("x", 0).attr("y", 12).style("font-size", "11px").text((b) => `Block ${b + 1}`);
  blocks.append("rect").attr("x", 48).attr("width", 24).attr("height", SLOT).attr("rx", 2).attr("fill", "#d9d9d9");
  const slots = blocks.selectAll("rect.slot").data((b) => d3.range(K).map((k) => ({ b, k }))).join("rect").attr("class", "slot")
    .attr("x", (d) => 78 + d.k * (SLOT + 3)).attr("width", SLOT).attr("height", SLOT).attr("rx", 2);
  svg.append("text").attr("x", MX + 48).attr("y", MY + BLOCKS * ROW + 6).style("font-size", "10px").style("fill", C.muted)
    .text("attention (copied)       experts 1–8");
  const slotX = (k) => MX + 78 + k * (SLOT + 3);
  const slotY = (b) => MY + b * ROW;

  const shade = d3.scaleSequential(d3.interpolateGreys).domain([-0.05, 1]);
  const cells = cellsG.selectAll("rect").data(d3.range(UNITS)).join("rect").attr("width", CELL - 1).attr("height", 22).attr("stroke-width", 1.5);
  let acts, rank, kept;
  function setBlock(b) {
    const r = hashRandom(`block${b}-hydrogen`);
    acts = d3.range(UNITS).map(() => Math.pow(r(), 3.2));
    const order = d3.range(UNITS).sort((x, y) => acts[y] - acts[x]);
    rank = new Map(order.map((u, i) => [u, i]));
    kept = new Set(order.slice(0, KEEP));
    cells.attr("fill", (u) => shade(acts[u]));
    denseLabel.text(`Dense model, block ${b + 1}: hidden units of the feed-forward layer`);
    blockLabel.style("font-weight", (j) => (j === b ? 600 : 400)).style("fill", (j) => (j === b ? C.ink : null));
  }

  // Draw stage s (0-4) of converting block b; `placed` lists the slots already filled.
  function stage(b, s, animate, placed) {
    const t = animate ? 700 : 0;
    atomsG.selectAll("*").remove();
    if (s === 0) {
      const xs = d3.range(6).map((i) => X0 + 50 + i * 75);
      atomsG.selectAll("line").data(xs).join("line").attr("x1", (x) => x).attr("x2", (x) => x).attr("y1", 52).attr("y2", ROW_Y - 24)
        .attr("stroke", C.muted).attr("stroke-dasharray", "2 2");
      atomsG.selectAll("circle").data(xs).join("circle").attr("cx", (x) => x).attr("cy", 40).attr("r", 10)
        .attr("fill", C.atoms.H).attr("stroke", C.atomEdge.H);
      atomsG.selectAll("text").data(xs).join("text").attr("x", (x) => x).attr("y", 44).attr("text-anchor", "middle")
        .style("fill", C.ink).style("font-size", "10px").text("H");
    }
    cells.interrupt().transition().duration(t)
      .attr("x", (u) => (s >= 2 && kept.has(u) ? expX + 8 + rank.get(u) * CELL : X0 + (s >= 1 ? rank.get(u) : u) * CELL))
      .attr("y", (u) => (s >= 2 && kept.has(u) ? EXP_Y - 11 : ROW_Y - 11))
      .attr("opacity", (u) => (s >= 4 && kept.has(u) ? 0 : s >= 2 && !kept.has(u) ? 0.5 : 1))
      .attr("stroke", (u) => (s >= 1 && kept.has(u) ? C.moe : "none"));

    chart.selectAll("*").remove();
    if (s === 3) {
      const e = conv[b];
      const vals = [
        { label: "Top units only", v: e.top[EXPERT] },
        { label: "Refit and distilled", v: e.distill[EXPERT] },
      ];
      const y = d3.scaleLinear().domain([0, Math.max(0.05, d3.max(vals, (d) => d.v) * 1.2)]).range([110, 10]);
      chart.append("text").attr("y", -6).style("fill", C.ink).style("font-weight", 600).text("Held-out relative error");
      const g = chart.selectAll("g").data(vals).join("g").attr("transform", (_, i) => `translate(${10 + i * 95},0)`);
      g.append("rect").attr("width", 56).attr("y", 110).attr("height", 0).attr("fill", (_, i) => (i ? C.moe : "#bdbdbd"))
        .transition().duration(t).attr("y", (d) => y(d.v)).attr("height", (d) => 110 - y(d.v));
      g.append("text").attr("x", 28).attr("y", (d) => y(d.v) - 5).attr("text-anchor", "middle").style("fill", C.ink)
        .text((d) => (d.v < 0.001 ? "< 0.001" : d.v.toFixed(3)));
      g.append("text").attr("x", 28).attr("y", 126).attr("text-anchor", "middle").style("font-size", "11px").text((d) => d.label);
    }

    const filled = new Set(placed.map(([pb, pk]) => `${pb}-${pk}`));
    const paint = () =>
      slots.interrupt()
        .attr("fill", (d) => (filled.has(`${d.b}-${d.k}`) ? C.experts[d.k] : "#fff"))
        .attr("stroke", (d) => (filled.has(`${d.b}-${d.k}`) ? "none" : C.rule));
    expert.interrupt();
    if (s === 4 && animate) {
      filled.delete(`${b}-${EXPERT}`);
      paint();
      filled.add(`${b}-${EXPERT}`);
      const sx = SLOT / expW, sy = SLOT / 44;
      expert.attr("opacity", 1).attr("transform", null)
        .transition().duration(900).ease(d3.easeCubicInOut)
        .attr("transform", `translate(${slotX(EXPERT) - expX * sx},${slotY(b) - (EXP_Y - 22) * sy}) scale(${sx},${sy})`)
        .transition().duration(150).attr("opacity", 0)
        .on("end", paint);
    } else {
      expert.attr("transform", null).attr("opacity", s >= 4 ? 0 : s >= 2 ? 1 : 0.35);
      paint();
    }
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function repeat() {
    // Finish block 1 expert by expert, show block 2's first expert in full, then fill the rest
    // block by block and expert by expert.
    const after = (ms, fn) => timers.push(setTimeout(fn, ms));
    const fillSlot = (b, k, t) =>
      slots.filter((d) => d.b === b && d.k === k).transition().delay(t).duration(200)
        .attr("fill", C.experts[k]).attr("stroke", "none");
    for (let k = 1; k < K; k++) fillSlot(0, k, (k - 1) * 220);
    const t0 = (K - 1) * 220 + 500;
    const placed = d3.range(K).map((k) => [0, k]);
    after(t0, () => {
      setBlock(1);
      stage(1, 0, false, placed);
    });
    for (let s = 1; s <= 4; s++) after(t0 + s * 1500, () => stage(1, s, true, placed));
    const t1 = t0 + 4 * 1500 + 1300;
    after(t1, () => {
      let t = 0;
      for (let b = 1; b < BLOCKS; b++) {
        for (let k = 0; k < K; k++) {
          if (b === 1 && k === EXPERT) continue;
          fillSlot(b, k, t);
          t += b === 1 ? 220 : 60;
        }
        t += 150;
      }
      after(t1 + t, () => blockLabel.style("font-weight", 400).style("fill", null));
    });
  }

  function render(animate) {
    clearTimers();
    caption.text(`${step + 1}. ${STEPS[step]}`);
    back.property("disabled", step === 0);
    next.property("disabled", step === STEPS.length - 1);
    if (step < 5) {
      setBlock(0);
      stage(0, step, animate, step >= 4 ? [[0, EXPERT]] : []);
    } else repeat();
  }

  back.on("click", () => ((step = Math.max(0, step - 1)), render(false)));
  next.on("click", () => ((step = Math.min(STEPS.length - 1, step + 1)), render(true)));
  render(false);
}
