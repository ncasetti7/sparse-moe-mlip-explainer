// Figure: molecule -> MLIP -> energy and forces, with a draggable toy spring model.
function figMlip(root, data) {
  const W = 860, H = 330, SCALE = 27;
  const mol = data.molecule;
  const body = root.querySelector(".figure-body");
  const svg = makeSvg(body, W, H);
  arrowMarker(svg, "mlip-arrow", C.muted);
  arrowMarker(svg, "force-arrow", C.moe);

  const pos = moleculePixels(mol, 190, 165, SCALE);
  const rest = pos.map((p) => [...p]);

  // Springs on bonds and on atoms two bonds apart, so the shape holds as well as bond lengths.
  const n = mol.symbols.length;
  const nbr = Array.from({ length: n }, () => new Set());
  mol.bonds.forEach(([i, j]) => (nbr[i].add(j), nbr[j].add(i)));
  const springs = mol.bonds.map(([i, j]) => ({ i, j, k: 4 }));
  for (let c = 0; c < n; c++) {
    const ns = [...nbr[c]];
    for (let a = 0; a < ns.length; a++)
      for (let b = a + 1; b < ns.length; b++) springs.push({ i: ns[a], j: ns[b], k: 1 });
  }
  springs.forEach((s) => (s.r0 = dist(rest[s.i], rest[s.j]) / SCALE));

  function dist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }

  function evaluate() {
    let energy = 0;
    const f = pos.map(() => [0, 0]);
    for (const s of springs) {
      const dx = (pos[s.j][0] - pos[s.i][0]) / SCALE;
      const dy = (pos[s.j][1] - pos[s.i][1]) / SCALE;
      const r = Math.hypot(dx, dy) || 1e-9;
      const dr = r - s.r0;
      energy += 0.5 * s.k * dr * dr;
      const g = (s.k * dr) / r;
      f[s.i][0] += g * dx;
      f[s.i][1] += g * dy;
      f[s.j][0] -= g * dx;
      f[s.j][1] -= g * dy;
    }
    return { energy, f };
  }

  // Panel frames and labels.
  const label = (x, y, text, opts = {}) =>
    svg
      .append("text")
      .attr("x", x)
      .attr("y", y)
      .attr("text-anchor", opts.anchor || "middle")
      .style("font-size", opts.size || "13px")
      .style("fill", opts.color || C.ink2)
      .style("font-weight", opts.weight || 400)
      .text(text);

  label(190, 22, "Atomic positions", { weight: 600, color: C.ink });
  label(510, 22, "Model", { weight: 600, color: C.ink });
  label(720, 22, "Energy and forces", { weight: 600, color: C.ink });

  svg
    .append("line")
    .attr("x1", 375).attr("y1", 165).attr("x2", 438).attr("y2", 165)
    .attr("stroke", C.muted).attr("stroke-width", 1.5).attr("marker-end", "url(#mlip-arrow)");
  svg
    .append("rect")
    .attr("x", 445).attr("y", 125).attr("width", 130).attr("height", 80).attr("rx", 6)
    .attr("fill", C.faint).attr("stroke", C.ink2).attr("stroke-width", 1.2);
  label(510, 162, "MLIP", { size: "18px", weight: 600, color: C.ink });
  label(510, 182, "(spring model here)", { size: "11px", color: C.muted });
  svg
    .append("line")
    .attr("x1", 582).attr("y1", 165).attr("x2", 640).attr("y2", 165)
    .attr("stroke", C.muted).attr("stroke-width", 1.5).attr("marker-end", "url(#mlip-arrow)");

  label(655, 120, "Energy, relative to rest", { anchor: "start", size: "12px" });
  const eText = label(655, 152, "", { anchor: "start", size: "26px", color: C.ink });
  eText.style("font-variant-numeric", "tabular-nums");
  label(655, 200, "Force on each atom", { anchor: "start", size: "12px" });
  svg
    .append("line")
    .attr("x1", 657).attr("y1", 220).attr("x2", 712).attr("y2", 220)
    .attr("stroke", C.moe).attr("stroke-width", 2).attr("marker-end", "url(#force-arrow)");
  label(722, 224, "drawn on the molecule", { anchor: "start", size: "12px", color: C.muted });

  const forceLayer = svg.append("g");
  const molLayer = svg.append("g");
  const view = drawMolecule(molLayer, mol, pos);
  label(190, 312, "Drag an atom", { size: "12px", color: C.muted });

  function render() {
    view.place();
    const { energy, f } = evaluate();
    eText.text(energy.toFixed(2) + " eV");
    const arrows = f.map((v, i) => {
      const mag = Math.hypot(v[0], v[1]);
      const len = Math.min(70, mag * 30);
      return { i, mag, x2: pos[i][0] + (v[0] / (mag || 1)) * len, y2: pos[i][1] + (v[1] / (mag || 1)) * len };
    });
    forceLayer
      .selectAll("line")
      .data(arrows.filter((a) => a.mag > 0.07), (a) => a.i)
      .join("line")
      .attr("x1", (a) => pos[a.i][0])
      .attr("y1", (a) => pos[a.i][1])
      .attr("x2", (a) => a.x2)
      .attr("y2", (a) => a.y2)
      .attr("stroke", C.moe)
      .attr("stroke-width", 2)
      .attr("marker-end", "url(#force-arrow)");
  }

  let timer = null;
  function relax() {
    if (timer) timer.stop();
    const v = pos.map(() => [0, 0]);
    timer = d3.timer(() => {
      const { f } = evaluate();
      let max = 0;
      for (let i = 0; i < n; i++) {
        for (const k of [0, 1]) {
          v[i][k] = 0.8 * v[i][k] + 0.35 * f[i][k];
          pos[i][k] += v[i][k];
        }
        max = Math.max(max, Math.hypot(f[i][0], f[i][1]));
      }
      render();
      if (max < 0.01) timer.stop();
    });
  }

  view.atoms
    .style("cursor", "grab")
    .call(
      d3
        .drag()
        .on("start", () => timer && timer.stop())
        .on("drag", (event, d) => {
          pos[d.i][0] = Math.max(20, Math.min(360, event.x));
          pos[d.i][1] = Math.max(40, Math.min(295, event.y));
          render();
        })
        .on("end", relax)
    );
  render();
}
