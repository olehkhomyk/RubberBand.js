export interface EmscriptenModule {
  HEAPF32: Float32Array;
  HEAPU32: Uint32Array;
  _malloc(bytes: number): number;
  _free(pointer: number): void;
  _rubberband_new(sampleRate: number, channels: number, options: number, timeRatio: number, pitchScale: number): number;
  _rubberband_delete(handle: number): void;
  _rubberband_reset(handle: number): void;
  _rubberband_get_engine_version(handle: number): number;
  _rubberband_set_time_ratio(handle: number, ratio: number): void;
  _rubberband_set_pitch_scale(handle: number, scale: number): void;
  _rubberband_set_expected_input_duration(handle: number, frames: number): void;
  _rubberband_set_max_process_size(handle: number, frames: number): void;
  _rubberband_get_samples_required(handle: number): number;
  _rubberband_get_preferred_start_pad(handle: number): number;
  _rubberband_get_start_delay(handle: number): number;
  _rubberband_study(handle: number, channelPointers: number, frames: number, finalBlock: number): void;
  _rubberband_process(handle: number, channelPointers: number, frames: number, finalBlock: number): void;
  _rubberband_available(handle: number): number;
  _rubberband_retrieve(handle: number, channelPointers: number, frames: number): number;
}

export interface EmscriptenModuleOptions {
  locateFile?: (path: string, scriptDirectory: string) => string;
}

export default function createRubberBandModule(options?: EmscriptenModuleOptions): Promise<EmscriptenModule>;
