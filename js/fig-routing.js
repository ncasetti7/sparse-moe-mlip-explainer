// Figures: element routing (molecule colored by expert, expert loads) and learned routing heatmap.
function figElement(root, data) {
  const W = 860, H = 330;
  const mol = data.molecule;
  const tip = tooltip();
  const body = root.querySelector(".figure-body");
  const svg = makeSvg(body, W, H);
  const expertOf = (s) => GROUP_OF[s];

  svg.append("text").attr("x", 170).attr("y", 22).attr("text-anchor", "middle").style("font-weight", 600).style("fill", C.ink)
    .text("Acetaminophen, colored by expert");
  const pos = moleculePixels(mol, 170, 170, 25);
  const view = drawMolecule(svg.append("g"), mol, pos, {
    atomFill: (d) => C.experts[expertOf(d.s)],
    atomStroke: () => "#fff",
  });

  const X0 = 430, X1 = 840, Y0 = 50, Y1 = 270;
  svg.append("text").attr("x", X0).attr("y", 22).style("font-weight", 600).style("fill", C.ink)
    .text("Share of training atoms per expert");
  const x = d3.scaleBand().domain(d3.range(8)).range([X0, X1]).padding(0.25);
  const y = d3.scaleLinear().domain([0, 0.5]).range([Y1, Y0]);
  svg.append("g").attr("transform", `translate(${X0 - 6},0)`).call(d3.axisLeft(y).ticks(5, "%").tickSize(0))
    .call((g) => g.select(".domain").remove())
    .call((g) => g.selectAll("text").style("fill", C.muted));
  svg.append("g").selectAll("line").data(y.ticks(5)).join("line")
    .attr("x1", X0).attr("x2", X1).attr("y1", y).attr("y2", y).attr("stroke", "#eee");
  svg.append("line").attr("x1", X0).attr("x2", X1).attr("y1", y(1 / 8)).attr("y2", y(1 / 8))
    .attr("stroke", C.learned).attr("stroke-dasharray", "4 3");
  svg.append("text").attr("x", X1).attr("y", y(1 / 8) - 6).attr("text-anchor", "end").style("fill", C.learned).style("font-size", "11px")
    .text("balanced (1/8)");

  const bars = svg.append("g").selectAll("rect").data(data.element_shares).join("rect")
    .attr("x", (_, k) => x(k)).attr("width", x.bandwidth())
    .attr("y", (v) => y(Math.max(v, 0.002))).attr("height", (v) => Y1 - y(Math.max(v, 0.002)))
    .attr("fill", (_, k) => C.experts[k]);
  svg.append("g").selectAll("text").data(data.element_shares).join("text")
    .attr("x", (_, k) => x(k) + x.bandwidth() / 2).attr("y", (v) => y(v) - 5).attr("text-anchor", "middle")
    .style("font-size", "11px").style("fill", C.ink2)
    .text((v) => (v >= 0.01 ? Math.round(v * 100) + "%" : (v * 100).toFixed(1) + "%"));
  const names = ["H", "C", "O", "N", "Halogens", "Other p-block", "Transition metals", "Other metals"];
  svg.append("g").selectAll("text").data(names).join("text")
    .attr("transform", (_, k) => `translate(${x(k) + x.bandwidth() / 2},${Y1 + 14}) rotate(-30)`)
    .attr("text-anchor", "end").style("font-size", "11px").text((d) => d);

  // Hover targets covering each column.
  svg.append("g").selectAll("rect").data(d3.range(8)).join("rect")
    .attr("x", (k) => x(k) - 4).attr("width", x.bandwidth() + 8).attr("y", Y0).attr("height", Y1 - Y0)
    .attr("fill", "transparent")
    .on("mousemove", (event, k) => {
      tip.show(event, `<b>Expert ${k + 1}</b>: ${GROUP_ELEMENTS[k]}<br>${(data.element_shares[k] * 100).toFixed(2)}% of training atoms`);
      bars.attr("opacity", (_, j) => (j === k ? 1 : 0.35));
      view.atoms.attr("opacity", (d) => (expertOf(d.s) === k ? 1 : 0.25));
    })
    .on("mouseleave", () => {
      tip.hide();
      bars.attr("opacity", 1);
      view.atoms.attr("opacity", 1);
    });
}

function figLearned(root, data) {
  const r = data.routing;
  const W = 860, rowH = 24, top = 50, left = 170, cellW = 62;
  const H = top + rowH * r.rows.length + 40;
  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  const svg = makeSvg(body, W, H);
  const tip = tooltip();
  const color = d3.scaleSequential(d3.interpolateRgb("#ffffff", C.learned)).domain([0, 1]);

  svg.append("text").attr("x", left).attr("y", 20).style("font-weight", 600).style("fill", C.ink).text("Expert");
  svg.append("g").selectAll("text").data(d3.range(8)).join("text")
    .attr("x", (k) => left + k * cellW + cellW / 2).attr("y", top - 10).attr("text-anchor", "middle").text((k) => k + 1);
  svg.append("g").selectAll("text").data(r.rows).join("text")
    .attr("x", left - 10).attr("y", (_, i) => top + i * rowH + rowH / 2 + 4).attr("text-anchor", "end")
    .style("fill", C.ink).text((d) => d);
  const cells = svg.append("g").selectAll("rect")
    .data(r.rows.flatMap((_, i) => d3.range(8).map((k) => ({ i, k }))))
    .join("rect")
    .attr("x", (d) => left + d.k * cellW + 1).attr("y", (d) => top + d.i * rowH + 1)
    .attr("width", cellW - 2).attr("height", rowH - 2)
    .on("mousemove", (event, d) =>
      tip.show(event, `${r.rows[d.i]} → expert ${d.k + 1}: ${(r.assign_now[d.i][d.k] * 100).toFixed(1)}% of ${r.atoms[d.i].toLocaleString()} atoms`))
    .on("mouseleave", tip.hide);

  // Legend.
  const lx = left + 8 * cellW + 40;
  const grad = svg.append("defs").append("linearGradient").attr("id", "learned-grad").attr("x1", 0).attr("x2", 0).attr("y1", 1).attr("y2", 0);
  grad.append("stop").attr("offset", 0).attr("stop-color", color(0));
  grad.append("stop").attr("offset", 1).attr("stop-color", color(1));
  svg.append("rect").attr("x", lx).attr("y", top).attr("width", 14).attr("height", 160).attr("fill", "url(#learned-grad)").attr("stroke", C.rule);
  svg.append("text").attr("x", lx + 20).attr("y", top + 10).text("100%");
  svg.append("text").attr("x", lx + 20).attr("y", top + 160).text("0%");
  svg.append("text").attr("x", lx).attr("y", top + 185).style("font-size", "11px").text("share of the row's atoms");

  slider(controls.node(), "Layer", { min: 1, max: 12, step: 1, value: 7 }, (layer) => {
    r.assign_now = r.assign[layer - 1];
    cells.attr("fill", (d) => color(r.assign_now[d.i][d.k]));
    return `${layer} of 12`;
  });
}
