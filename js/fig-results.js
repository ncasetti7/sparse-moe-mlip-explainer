// Figure: force error vs inference time, and time per atom by operation.
function figResults(root, data) {
  const W = 860, H = 340;
  const tip = tooltip();
  const body = root.querySelector(".figure-body");
  const svg = makeSvg(body, W, H);
  const colorOf = { dense: C.dense, element: C.element, learned: C.learned };
  const shortName = {
    "MoE, element routing, K = 8": "Element, K = 8",
    "MoE, learned routing, K = 8": "Learned, K = 8",
    "MoE, learned routing, K = 16": "Learned, K = 16",
  };
  const short = (n) => shortName[n] || n;

  // Left: scatter.
  const L = { x0: 60, x1: 400, y0: 40, y1: 290 };
  const x = d3.scaleLog().domain([2.4, 20]).range([L.x0, L.x1]);
  const y = d3.scaleLinear().domain([18, 26.5]).range([L.y1, L.y0]);
  svg.append("g").attr("transform", `translate(0,${L.y1})`).call(d3.axisBottom(x).tickValues([3, 5, 10, 15]).tickFormat(d3.format("~g")).tickSizeOuter(0))
    .call((g) => g.selectAll("text").style("fill", C.muted));
  svg.append("g").attr("transform", `translate(${L.x0},0)`).call(d3.axisLeft(y).ticks(5).tickSizeOuter(0))
    .call((g) => g.selectAll("text").style("fill", C.muted));
  svg.append("text").attr("x", (L.x0 + L.x1) / 2).attr("y", L.y1 + 36).attr("text-anchor", "middle").text("Time per atom (µs)");
  svg.append("text").attr("transform", `translate(${L.x0 - 42},${(L.y0 + L.y1) / 2}) rotate(-90)`).attr("text-anchor", "middle")
    .text("Force error (meV/Å)");

  const m = data.models;
  const byName = Object.fromEntries(m.map((d) => [d.name, d]));
  const dense = ["Dense 143M", "Dense 218M", "Dense 1.28B"].map((n) => byName[n]);
  svg.append("path").datum(dense).attr("fill", "none").attr("stroke", C.dense).attr("stroke-dasharray", "4 3")
    .attr("d", d3.line().x((d) => x(d.us)).y((d) => y(d.force)));
  const offsets = {
    "Dense 143M": [8, -8, "start"],
    "Dense 218M": [8, -8, "start"],
    "Dense 1.28B": [-8, -10, "end"],
    "MoE, element routing, K = 8": [10, 4, "start"],
    "MoE, learned routing, K = 8": [10, 12, "start"],
    "MoE, learned routing, K = 16": [10, 14, "start"],
  };
  const pts = svg.append("g").selectAll("g").data(m).join("g").attr("transform", (d) => `translate(${x(d.us)},${y(d.force)})`);
  pts.append("circle").attr("r", 6).attr("fill", (d) => colorOf[d.kind]).attr("stroke", "#fff").attr("stroke-width", 1.5)
    .on("mousemove", (event, d) =>
      tip.show(event, `<b>${d.name}</b><br>${formatParams(d.total)} total, ${formatParams(d.active)} active per atom<br>` +
        `force error ${d.force.toFixed(2)} meV/Å<br>energy error ${d.energy.toFixed(1)} meV<br>${d.us.toFixed(2)} µs per atom`))
    .on("mouseleave", tip.hide);
  pts.append("text").attr("x", (d) => offsets[d.name][0]).attr("y", (d) => offsets[d.name][1])
    .attr("text-anchor", (d) => offsets[d.name][2]).style("fill", (d) => colorOf[d.kind]).style("font-size", "12px")
    .text((d) => short(d.name));

  // Right: time breakdown.
  const R = { x0: 560, x1: 830, y0: 60 };
  const parts = [
    ["attention", "Attention", "#bdbdbd"],
    ["routing", "Routing", C.learned],
    ["feed_forward", "Feed-forward", C.moe],
    ["other", "Other", "#e4e4e4"],
  ];
  const bx = d3.scaleLinear().domain([0, 17]).range([R.x0, R.x1]);
  svg.append("text").attr("x", R.x0).attr("y", 22).style("fill", C.ink).style("font-weight", 600).text("Time per atom by operation (µs)");
  const rows = svg.append("g").selectAll("g").data(data.breakdown).join("g").attr("transform", (_, i) => `translate(0,${R.y0 + i * 62})`);
  rows.append("text").attr("x", R.x0).attr("y", 0).style("fill", C.ink).text((d) => short(d.name));
  rows.each(function (d) {
    let acc = 0;
    const g = d3.select(this);
    for (const [key, label, color] of parts) {
      const v = d[key];
      g.append("rect").attr("x", bx(acc)).attr("y", 8).attr("width", Math.max(0.5, bx(acc + v) - bx(acc))).attr("height", 22)
        .attr("fill", color)
        .on("mousemove", (event) => tip.show(event, `<b>${short(d.name)}</b><br>${label}: ${v.toFixed(3)} µs per atom`))
        .on("mouseleave", tip.hide);
      acc += v;
    }
    g.append("text").attr("x", bx(acc) + 6).attr("y", 24).style("fill", C.ink2).text(acc.toFixed(2));
  });
  const legend = svg.append("g").attr("transform", `translate(${R.x0},${R.y0 + 3 * 62 + 10})`);
  parts.forEach(([, label, color], i) => {
    const g = legend.append("g").attr("transform", `translate(${(i % 2) * 130},${Math.floor(i / 2) * 20})`);
    g.append("rect").attr("width", 12).attr("height", 12).attr("fill", color);
    g.append("text").attr("x", 18).attr("y", 10).style("font-size", "12px").text(label);
  });
}
