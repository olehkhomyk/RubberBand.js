import { RubberBandDisposedError, RubberBandInitializationError, RubberBandProcessingError } from "../errors.js";
import type { AudioData, ProcessOptions } from "../types.js";
import type { WorkerRequest, WorkerResponse } from "./protocol.js";

interface PendingRequest {
  resolve(value: AudioData): void;
  reject(reason: Error): void;
}

/** Runs full-buffer Rubber Band processing in a dedicated Web Worker. */
export class RubberBandWorkerClient {
  private readonly pending = new Map<number, PendingRequest>();
  private nextId = 1;
  private isDisposed = false;

  private constructor(private readonly worker: Worker) {
    worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => this.onMessage(event.data));
    worker.addEventListener("error", (event) => {
      const error = new RubberBandProcessingError(event.message || "Rubber Band worker failed");
      this.rejectAll(error);
    });
  }

  static async create(workerUrl?: string | URL): Promise<RubberBandWorkerClient> {
    const worker = workerUrl === undefined
      ? new Worker(new URL("./rubber-band.worker.js", import.meta.url), { type: "module", name: "rubber-band-js" })
      : new Worker(workerUrl, { type: "module", name: "rubber-band-js" });
    const client = new RubberBandWorkerClient(worker);
    try {
      await new Promise<void>((resolve, reject) => {
        const onMessage = (event: MessageEvent<WorkerResponse>) => {
          if (event.data.type === "ready") {
            cleanup();
            resolve();
          } else if (event.data.type === "error") {
            cleanup();
            reject(new RubberBandInitializationError(event.data.message));
          }
        };
        const onError = (event: ErrorEvent) => {
          cleanup();
          reject(new RubberBandInitializationError(event.message || "worker initialization failed"));
        };
        const cleanup = () => {
          worker.removeEventListener("message", onMessage);
          worker.removeEventListener("error", onError);
        };
        worker.addEventListener("message", onMessage);
        worker.addEventListener("error", onError);
        worker.postMessage({ type: "init" } satisfies WorkerRequest);
      });
    } catch (error) {
      worker.terminate();
      throw error;
    }
    return client;
  }

  get disposed(): boolean { return this.isDisposed; }

  process(options: ProcessOptions): Promise<AudioData> {
    if (this.isDisposed) return Promise.reject(new RubberBandDisposedError("worker client is disposed"));
    const id = this.nextId++;
    const copiedChannels = options.channels.map((channel) => channel.slice());
    const request: WorkerRequest = { type: "process", id, options: { ...options, channels: copiedChannels } };
    const promise = new Promise<AudioData>((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.worker.postMessage(request, copiedChannels.map((channel) => channel.buffer));
    return promise;
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.worker.postMessage({ type: "dispose" } satisfies WorkerRequest);
    this.worker.terminate();
    this.rejectAll(new RubberBandDisposedError("worker client was disposed"));
  }

  private onMessage(response: WorkerResponse): void {
    if (response.type === "ready") return;
    if (response.type === "error") {
      if (response.id === undefined) {
        this.rejectAll(new RubberBandProcessingError(response.message));
        return;
      }
      const pending = this.pending.get(response.id);
      this.pending.delete(response.id);
      pending?.reject(new RubberBandProcessingError(response.message));
      return;
    }
    const pending = this.pending.get(response.id);
    this.pending.delete(response.id);
    pending?.resolve(response.result);
  }

  private rejectAll(error: Error): void {
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
  }
}
