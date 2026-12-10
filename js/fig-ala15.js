// Figure: Ac-Ala15-LysH+ simulations with the element-routed model at each temperature.
function figAla15(root, ala) {
  const W = 860, H = 380, SCALE = 15, FPS = 6;
  const sym = ala.symbols;
  const heavy = d3.range(sym.length).filter((i) => sym[i] !== "H");
  const onBackbone = new Set(ala.backbone);
  const bbBond = (i, j) => onBackbone.has(i) && onBackbone.has(j);
  const heavyBonds = ala.bonds.filter(([i, j]) => sym[i] !== "H" && sym[j] !== "H");
  let T = 300, frame = 0, playing = true;

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  controls.append("span").text("Temperature:");
  segmented(controls.node(), ala.temps.map((t) => [t, `${t} K`]), T, (t) => {
    T = t;
    frame = 0;
    draw();
  });
  const toggle = controls.append("button").attr("class", "plain").attr("type", "button").text("Pause")
    .on("click", () => {
      playing = !playing;
      toggle.text(playing ? "Pause" : "Play");
    });
  const svg = makeSvg(body, W, H);

  // Left: the peptide.
  const CX = 265, CY = 185;
  svg.append("text").attr("x", 20).attr("y", 24).style("fill", C.ink).style("font-weight", 600)
    .text("Element-routed MoE");
  const readout = svg.append("text").attr("x", 20).attr("y", 350).style("fill", C.ink2);
  const clock = svg.append("text").attr("x", 510).attr("y", 350).attr("text-anchor", "end").style("fill", C.muted)
    .style("font-variant-numeric", "tabular-nums");
  const bondG = svg.append("g");
  const hbG = svg.append("g");
  const atomG = svg.append("g");
  const px = (p) => [CX + p[0] * SCALE, CY - p[1] * SCALE];

  // Right: helical H-bonds against temperature for each model.
  const R = { x0: 600, x1: 835, y0: 50, y1: 300 };
  const x = d3.scaleLinear().domain([300, 900]).range([R.x0, R.x1]);
  const y = d3.scaleLinear().domain([0, 12]).range([R.y1, R.y0]);
  svg.append("rect").attr("x", x(600)).attr("width", x(800) - x(600)).attr("y", R.y0).attr("height", R.y1 - R.y0)
    .attr("fill", "#f0ebf1");
  svg.append("text").attr("x", (x(600) + x(800)) / 2).attr("y", R.y0 + 12).attr("text-anchor", "middle")
    .style("font-size", "10px").style("fill", C.moe).text("DFT, GEMS");
  svg.append("line").attr("x1", x(725)).attr("x2", x(725)).attr("y1", R.y0).attr("y2", R.y1)
    .attr("stroke", C.ink2).attr("stroke-dasharray", "4 3");
  svg.append("text").attr("x", x(725) + 4).attr("y", R.y0 + 26).style("font-size", "10px").text("experiment");
  svg.append("g").attr("transform", `translate(0,${R.y1})`).call(d3.axisBottom(x).tickValues([300, 500, 700, 900]).tickSizeOuter(0))
    .call((g) => g.selectAll("text").style("fill", C.muted));
  svg.append("g").attr("transform", `translate(${R.x0},0)`).call(d3.axisLeft(y).ticks(4).tickSizeOuter(0))
    .call((g) => g.selectAll("text").style("fill", C.muted));
  svg.append("text").attr("x", (R.x0 + R.x1) / 2).attr("y", R.y1 + 34).attr("text-anchor", "middle").text("Temperature (K)");
  svg.append("text").attr("transform", `translate(${R.x0 - 30},${(R.y0 + R.y1) / 2}) rotate(-90)`).attr("text-anchor", "middle")
    .text("Helical H-bonds (of 14)");
  const style = {
    "Dense 218M": [C.dense, 1.2, "3 2"],
    "Dense 1.28B": [C.dense, 1.2, null],
    "MoE, element routing": [C.element, 2.4, null],
    "eSEN-sm": ["#b0892f", 1.2, null],
  };
  const line = d3.line().x((_, i) => x(ala.temps[i])).y((v) => y(v));
  for (const [name, vals] of Object.entries(ala.curves)) {
    const [color, width, dash] = style[name];
    svg.append("path").datum(vals).attr("d", line).attr("fill", "none").attr("stroke", color)
      .attr("stroke-width", width).attr("stroke-dasharray", dash);
  }
  const legend = svg.append("g").attr("transform", `translate(${R.x0},${R.y1 + 48})`);
  Object.entries(style).forEach(([name, [color, width, dash]], i) => {
    const g = legend.append("g").attr("transform", `translate(${(i % 2) * 130},${Math.floor(i / 2) * 16})`);
    g.append("line").attr("x2", 18).attr("y1", -4).attr("y2", -4).attr("stroke", color).attr("stroke-width", width).attr("stroke-dasharray", dash);
    g.append("text").attr("x", 24).style("font-size", "11px").text(name === "MoE, element routing" ? "Element-routed MoE" : name);
  });
  const marker = svg.append("circle").attr("r", 5).attr("fill", C.element).attr("stroke", "#fff").attr("stroke-width", 1.5);

  function draw() {
    const frames = ala.frames[T];
    const f = frames[frame % frames.length];
    const p = f.xy.map(px);
    bondG.selectAll("line").data(heavyBonds).join("line")
      .attr("x1", (b) => p[b[0]][0]).attr("y1", (b) => p[b[0]][1])
      .attr("x2", (b) => p[b[1]][0]).attr("y2", (b) => p[b[1]][1])
      .attr("stroke", (b) => (bbBond(...b) ? "#5d5d5d" : "#b5b5b5"))
      .attr("stroke-width", (b) => (bbBond(...b) ? 3 : 1.6))
      .attr("stroke-linecap", "round");
    hbG.selectAll("line").data(f.hb).join("line")
      .attr("x1", (h) => p[h[0]][0]).attr("y1", (h) => p[h[0]][1])
      .attr("x2", (h) => p[h[1]][0]).attr("y2", (h) => p[h[1]][1])
      .attr("stroke", C.moe).attr("stroke-width", 1.8).attr("stroke-dasharray", "3 2");
    const shown = heavy.concat(f.hb.map((h) => h[1])).sort((a, b) => f.z[a] - f.z[b]);
    atomG.selectAll("circle").data(shown, (i) => i).join("circle")
      .attr("cx", (i) => p[i][0]).attr("cy", (i) => p[i][1])
      .attr("r", (i) => (sym[i] === "H" ? 2.5 : onBackbone.has(i) ? 3.6 : 3))
      .attr("fill", (i) => C.atoms[sym[i]]).attr("stroke", (i) => C.atomEdge[sym[i]]).attr("stroke-width", 0.8)
      .order();
    readout.text(`Helical H-bonds in this frame: ${f.hb.length} of 14`);
    clock.text(`${T} K, ${ala.from_ps + frame * ala.every_ps} ps`);
    const k = ala.temps.indexOf(T);
    marker.attr("cx", x(T)).attr("cy", y(ala.curves["MoE, element routing"][k]));
  }

  draw();
  let last = 0;
  d3.timer((elapsed) => {
    if (!playing || elapsed - last < 1000 / FPS) return;
    last = elapsed;
    frame = (frame + 1) % ala.frames[T].length;
    draw();
  });
}
