/// <reference lib="webworker" />
import { createRubberBand } from "../core/engine.js";
import type { RubberBand } from "../types.js";
import type { WorkerRequest, WorkerResponse } from "./protocol.js";

const scope = self as DedicatedWorkerGlobalScope;
let engine: RubberBand | undefined;

function post(message: WorkerResponse, transfer: Transferable[] = []): void {
  scope.postMessage(message, transfer);
}

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    if (request.type === "init") {
      engine ??= await createRubberBand();
      post({ type: "ready" });
      return;
    }
    if (request.type === "dispose") {
      engine?.dispose();
      engine = undefined;
      scope.close();
      return;
    }
    engine ??= await createRubberBand();
    const result = await engine.process(request.options);
    post(
      { type: "result", id: request.id, result },
      result.channels.map((channel) => channel.buffer)
    );
  } catch (error) {
    const value = error instanceof Error ? error : new Error(String(error));
    post({
      type: "error",
      ...(request.type === "process" ? { id: request.id } : {}),
      name: value.name,
      message: value.message
    });
  }
};
