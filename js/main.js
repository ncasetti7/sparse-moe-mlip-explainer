Promise.all([d3.json("data/site.json"), d3.json("data/ala15.json")]).then(([data, ala]) => {
  const figures = {
    "fig-mlip": figMlip,
    "fig-moe": figMoe,
    "fig-graph": figGraph,
    "fig-element": figElement,
    "fig-router": figRouter,
    "fig-convert": figConvert,
    "fig-results": figResults,
  };
  for (const [id, draw] of Object.entries(figures)) {
    const root = document.getElementById(id);
    if (root) draw(root, data);
  }
  const ala15 = document.getElementById("fig-ala15");
  if (ala15) figAla15(ala15, ala);
});
