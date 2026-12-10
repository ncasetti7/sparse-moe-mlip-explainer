// Figure: tokens of a sentence routed through a dense layer or a mixture of experts.
function figMoe(root) {
  const W = 860, H = 380;
  const tokens = ["Water", "boils", "at", "one", "hundred", "degrees", "Celsius"];
  const K = 8;
  // Fixed illustrative router scores per token and expert.
  const scores = tokens.map((t) => {
    const r = hashRandom(t + "-router");
    return d3.range(K).map(() => r());
  });
  const MODES = {
    dense: { k: 0, active: 1276, label: "Dense" },
    top3: { k: 3, active: 521, label: "Top-3 of 8" },
    top1: { k: 1, active: 218, label: "Top-1 of 8" },
  };
  const TOTAL = 1276;

  const body = root.querySelector(".figure-body");
  const controls = d3.select(body).append("div").attr("class", "controls");
  controls.append("span").text("Feed-forward layer:");
  segmented(controls.node(), Object.entries(MODES).map(([k, v]) => [k, v.label]), "dense", update);
  const svg = makeSvg(body, W, H);

  const tokY = d3.scalePoint().domain(d3.range(tokens.length)).range([60, 330]);
  const expY = d3.scalePoint().domain(d3.range(K)).range([50, 340]);
  const TOK_X = 40, TOK_W = 92, ROUTER_X = 190, EXP_X = 380, EXP_W = 120;

  svg.append("text").attr("x", TOK_X).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Tokens");
  svg.append("text").attr("x", EXP_X).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Feed-forward layer");
  svg.append("text").attr("x", 600).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Parameters");

  const linkLayer = svg.append("g");
  const tokG = svg
    .append("g")
    .selectAll("g")
    .data(tokens)
    .join("g")
    .attr("transform", (_, i) => `translate(${TOK_X},${tokY(i) - 13})`);
  tokG.append("rect").attr("width", TOK_W).attr("height", 26).attr("rx", 4).attr("fill", "#fff").attr("stroke", C.rule);
  tokG.append("text").attr("x", TOK_W / 2).attr("y", 17).attr("text-anchor", "middle").style("fill", C.ink).text((d) => d);

  const router = svg.append("g").attr("transform", `translate(${ROUTER_X},${(60 + 330) / 2 - 22})`);
  router.append("rect").attr("width", 90).attr("height", 44).attr("rx", 5).attr("fill", C.moeFace).attr("stroke", C.moe);
  router.append("text").attr("x", 45).attr("y", 27).attr("text-anchor", "middle").style("fill", C.moe).style("font-weight", 600).text("Router");

  const experts = svg
    .append("g")
    .selectAll("g")
    .data(d3.range(K))
    .join("g")
    .attr("transform", (k) => `translate(${EXP_X},${expY(k) - 14})`);
  experts.append("rect").attr("width", EXP_W).attr("height", 28).attr("rx", 4).attr("stroke", C.moe);
  experts.append("text").attr("x", EXP_W / 2).attr("y", 18).attr("text-anchor", "middle").text((k) => `Expert ${k + 1}`);

  const dense = svg.append("g");
  dense
    .append("rect")
    .attr("x", EXP_X).attr("y", 36).attr("width", EXP_W).attr("height", 318).attr("rx", 5)
    .attr("fill", "#e9e9e9").attr("stroke", C.dense);
  dense.append("text").attr("x", EXP_X + EXP_W / 2).attr("y", 192).attr("text-anchor", "middle").style("fill", C.ink).text("One dense");
  dense.append("text").attr("x", EXP_X + EXP_W / 2).attr("y", 208).attr("text-anchor", "middle").style("fill", C.ink).text("network");

  // Parameter bars.
  const bx = 600, bw = 230;
  const x = d3.scaleLinear().domain([0, TOTAL]).range([0, bw]);
  const bars = [
    { key: "total", y: 70, label: "Stored by the model" },
    { key: "active", y: 150, label: "Used for each token" },
  ];
  const barG = svg.append("g").selectAll("g").data(bars).join("g").attr("transform", (d) => `translate(${bx},${d.y})`);
  barG.append("text").attr("y", -8).text((d) => d.label);
  barG.append("rect").attr("width", bw).attr("height", 22).attr("fill", "#f2f2f2");
  const fill = barG.append("rect").attr("height", 22).attr("fill", C.moeFace).attr("stroke", C.moe);
  const value = barG.append("text").attr("y", 40).style("fill", C.ink).style("font-variant-numeric", "tabular-nums");
  const note = svg.append("text").attr("x", bx).attr("y", 230).style("fill", C.muted).style("font-size", "12px");
  const note2 = svg.append("text").attr("x", bx).attr("y", 247).style("fill", C.muted).style("font-size", "12px");

  function update(mode) {
    const m = MODES[mode];
    const moe = m.k > 0;
    experts.style("display", moe ? null : "none");
    dense.style("display", moe ? "none" : null);
    router.style("display", moe ? null : "none");
    const chosen = scores.map((s) => d3.range(K).sort((a, b) => s[b] - s[a]).slice(0, m.k));
    const used = new Set(chosen.flat());
    experts.select("rect").attr("fill", (k) => (used.has(k) ? C.moeFace : "#fff"));
    const RY = (60 + 330) / 2;
    const curve = (x0, y0, x1, y1) => {
      const mx = (x0 + x1) / 2;
      return `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
    };
    // Every token goes to the router (or straight into the dense layer); the router sends it on.
    const inbound = tokens.map((_, t) => ({
      t,
      d: moe
        ? curve(TOK_X + TOK_W, tokY(t), ROUTER_X, RY)
        : curve(TOK_X + TOK_W, tokY(t), EXP_X, tokY(t) * 0.6 + 195 * 0.4),
    }));
    const outbound = moe
      ? chosen.flatMap((ks, t) =>
          ks.map((k, r) => ({ t, r, d: curve(ROUTER_X + 90, RY + (t - 3) * 3, EXP_X, expY(k)) }))
        )
      : [];
    linkLayer
      .selectAll("path")
      .data([...inbound, ...outbound])
      .join("path")
      .attr("fill", "none")
      .attr("stroke", moe ? C.moe : C.dense)
      .attr("stroke-opacity", (d) => (d.r ? 0.3 : 0.7))
      .attr("stroke-width", 1.3)
      .attr("d", (d) => d.d);
    fill.transition().duration(400).attr("width", (d) => x(d.key === "total" ? TOTAL : m.active));
    value.text((d) => formatParams(d.key === "total" ? TOTAL : m.active) + " parameters");
    note.text(moe ? `Each token uses ${m.k} of ${K} experts plus the` : "Every token uses every parameter.");
    note2.text(moe ? "shared attention layers." : "");
  }
  update("dense");
}
