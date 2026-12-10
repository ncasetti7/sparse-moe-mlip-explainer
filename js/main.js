d3.json("data/site.json").then((data) => {
  const figures = {
    "fig-mlip": figMlip,
    "fig-moe": figMoe,
    "fig-graph": figGraph,
    "fig-element": figElement,
    "fig-router": figRouter,
    "fig-learned": figLearned,
    "fig-convert": figConvert,
    "fig-results": figResults,
  };
  for (const [id, draw] of Object.entries(figures)) {
    const root = document.getElementById(id);
    if (root) draw(root, data);
  }
});
