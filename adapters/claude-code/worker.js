import { parentPort, workerData } from "node:worker_threads";
import { scanTranscript } from "./scan.js";

parentPort.on("message", async (file) => {
  try { parentPort.postMessage(await scanTranscript(file, workerData.since)); } catch (e) { parentPort.postMessage({ file, error: e.message }); }
});
