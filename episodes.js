// The episodes the page shows: their index, their data (site/build_episodes.py) and their 3D replays
// (coact_bench/tools/export_scene.py), each fetched once.
import { loadEpisode } from "./stage.js";
import { getJSON } from "./common.js";

export const FEATURED = "which_cup_full_easy_s3";
export const loadIndex = () => getJSON("data/episodes/index.json");
export const loadData = (id) => getJSON(`data/episodes/${id}.json`);
export const loadResults = () => getJSON("data/episodes/results.json");

const three = new Map();
export function load3D(id, onProgress) {
  if (!three.has(id)) three.set(id, loadEpisode(`media/3d/${id}_coact/`, onProgress));
  return three.get(id);
}
