# CoAct: project page

The project page of CoAct, two coding agents sharing one two-armed robot. It is a static site: GitHub Pages
serves this repository as it is.

Every picture and 3D replay comes from a real episode in simulation (RoboTwin 2.0 on SAPIEN 3). The page is
built from the CoAct repository: `site/build_episodes.py` makes `data/episodes/` from the episodes' logs,
`coact_bench/tools/export_scene.py` makes the 3D replays in `media/3d/`, and `scripts/site_publish.sh` copies
the page here.

To look at it locally:

    python3 -m http.server 8000    # then open http://localhost:8000
