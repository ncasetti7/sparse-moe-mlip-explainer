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
  // Mode buttons double as a timer: a bar runs around the active one, then the next mode starts.
  const CYCLE = 8000;
  const modeKeys = Object.keys(MODES);
  const cycler = controls.append("div").attr("class", "cycler");
  const modeBtn = cycler.selectAll("button").data(modeKeys).join("button").attr("type", "button")
    .on("click", (_, k) => setMode(k));
  modeBtn.append("span").text((k) => MODES[k].label);
  const ring = modeBtn.append("svg").attr("class", "ring").attr("aria-hidden", "true")
    .append("rect").attr("x", 1).attr("y", 1).attr("rx", 5).attr("pathLength", 1);
  let playing = true;
  const toggle = controls.append("button").attr("class", "plain").attr("type", "button").text("Pause")
    .on("click", () => {
      playing = !playing;
      toggle.text(playing ? "Pause" : "Play");
    });
  const svg = makeSvg(body, W, H);

  const tokY = d3.scalePoint().domain(d3.range(tokens.length)).range([60, 330]);
  const expY = d3.scalePoint().domain(d3.range(K)).range([50, 340]);
  const TOK_X = 40, TOK_W = 92, ROUTER_X = 190, EXP_X = 380, EXP_W = 120;

  svg.append("text").attr("x", TOK_X).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Tokens");
  svg.append("text").attr("x", EXP_X).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Feed-forward layer");
  svg.append("text").attr("x", 600).attr("y", 22).style("font-weight", 600).style("fill", C.ink).text("Parameters");

  const linkLayer = svg.append("g");
  const ballLayer = svg.append("g");
  const tokColor = (t) => C.experts[t % C.experts.length];
  const tokG = svg
    .append("g")
    .selectAll("g")
    .data(tokens)
    .join("g")
    .attr("transform", (_, i) => `translate(${TOK_X},${tokY(i) - 13})`);
  tokG.append("rect").attr("width", TOK_W).attr("height", 26).attr("rx", 4).attr("fill", "#fff").attr("stroke", C.rule);
  tokG.append("circle").attr("cx", 11).attr("cy", 13).attr("r", 4).attr("fill", (_, t) => tokColor(t));
  tokG.append("text").attr("x", TOK_W / 2 + 5).attr("y", 17).attr("text-anchor", "middle").style("fill", C.ink).text((d) => d);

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

  let mode = "dense", clock = 0, chosen = [], inPaths = [], outPaths = [];
  function setMode(next) {
    mode = next;
    clock = 0;
    modeBtn.attr("aria-pressed", (k) => String(k === mode));
    const m = MODES[mode];
    const moe = m.k > 0;
    experts.style("display", moe ? null : "none");
    dense.style("display", moe ? "none" : null);
    router.style("display", moe ? null : "none");
    chosen = scores.map((s) => d3.range(K).sort((a, b) => s[b] - s[a]).slice(0, m.k));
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
    const links = linkLayer
      .selectAll("path")
      .data([...inbound, ...outbound])
      .join("path")
      .attr("fill", "none")
      .attr("stroke", moe ? C.moe : C.dense)
      .attr("stroke-opacity", (d) => (d.r ? 0.3 : 0.7))
      .attr("stroke-width", 1.3)
      .attr("d", (d) => d.d);
    inPaths = tokens.map((_, t) => links.filter((d) => d.t === t && d.r === undefined).node());
    outPaths = tokens.map((_, t) => chosen[t].map((k, r) => links.filter((d) => d.t === t && d.r === r).node()));
    fill.transition().duration(400).attr("width", (d) => x(d.key === "total" ? TOTAL : m.active));
    value.text((d) => formatParams(d.key === "total" ? TOTAL : m.active) + " parameters");
    note.text(moe ? `Each token uses ${m.k} of ${K} experts plus the` : "Every token uses every parameter.");
    note2.text(moe ? "shared attention layers." : "");
  }
  // Each token sends a ball every PERIOD ms: into the router, then on to its chosen experts
  // (or straight into the dense network). Positions depend only on the clock, so pausing freezes them.
  const PERIOD = 2000, IN = 800, HOLD = 150, OUT = 800;
  const at = (path, f) => {
    const L = path.getTotalLength();
    return path.getPointAtLength(Math.max(0, Math.min(1, f)) * L);
  };
  function frame() {
    const moe = MODES[mode].k > 0;
    const balls = [];
    const glow = new Array(K).fill(null);
    tokens.forEach((_, t) => {
      const offset = (t * 290) % PERIOD;
      for (let e = offset; e <= clock; e += PERIOD) {
        const a = clock - e;
        if (a < IN) {
          const p = at(inPaths[t], a / IN);
          balls.push({ id: `${e}-${t}-in`, t, x: p.x, y: p.y, r: 5 });
        } else if (!moe) {
          if (a < IN + 250) {
            const p = at(inPaths[t], 1);
            balls.push({ id: `${e}-${t}-in`, t, x: p.x + (a - IN) / 10, y: p.y, r: 5 * (1 - (a - IN) / 250) });
          }
        } else if (a >= IN + HOLD && a < IN + HOLD + OUT) {
          outPaths[t].forEach((path, r) => {
            const p = at(path, (a - IN - HOLD) / OUT);
            balls.push({ id: `${e}-${t}-${r}`, t, x: p.x, y: p.y, r: chosen[t].length > 1 ? 4 : 5 });
          });
        } else if (a >= IN + HOLD + OUT) {
          const since = a - IN - HOLD - OUT;
          if (since < 600)
            chosen[t].forEach((k) => {
              if (!glow[k] || glow[k].since > since) glow[k] = { t, since };
            });
        }
      }
    });
    ballLayer.selectAll("circle").data(balls, (d) => d.id).join("circle")
      .attr("fill", (d) => tokColor(d.t)).attr("stroke", "#fff").attr("stroke-width", 1)
      .attr("cx", (d) => d.x).attr("cy", (d) => d.y).attr("r", (d) => Math.max(0, d.r));
    if (moe) {
      const used = new Set(chosen.flat());
      experts.select("rect").attr("fill", (k) => {
        const base = used.has(k) ? C.moeFace : "#fff";
        const g = glow[k];
        return g ? d3.interpolateRgb(base, tokColor(g.t))(0.45 * (1 - g.since / 600)) : base;
      });
    }
    ring.attr("stroke-dasharray", (k) => (k === mode ? `${Math.min(1, clock / CYCLE)} 1` : "0 1"));
  }

  function sizeRings() {
    modeBtn.each(function () {
      const { width, height } = this.getBoundingClientRect();
      d3.select(this).select("rect").attr("width", Math.max(0, width - 2)).attr("height", Math.max(0, height - 2));
    });
  }
  new ResizeObserver(sizeRings).observe(cycler.node());

  setMode("dense");
  let last = null;
  d3.timer((now) => {
    const dt = last === null ? 0 : Math.min(100, now - last);
    last = now;
    if (!playing) return;
    clock += dt;
    if (clock >= CYCLE) {
      setMode(modeKeys[(modeKeys.indexOf(mode) + 1) % modeKeys.length]);
    }
    frame();
  });
}
