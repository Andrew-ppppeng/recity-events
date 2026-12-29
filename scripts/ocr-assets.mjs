import { mkdirSync, copyFileSync } from "node:fs";
const out = "public/events/ocr/";
mkdirSync(out, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz",
  "tesseract.js-core/LICENSE",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
]) {
  copyFileSync("node_modules/" + file, out + file.split("/").pop());
}
