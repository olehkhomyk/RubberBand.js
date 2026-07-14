import type { AdvancedRubberBandOptions, QualityPreset } from "../types.js";

const OPTION = {
  realtime: 0x00000001,
  transientsMixed: 0x00000100,
  transientsSmooth: 0x00000200,
  detectorPercussive: 0x00000400,
  detectorSoft: 0x00000800,
  phaseIndependent: 0x00002000,
  threadingNever: 0x00010000,
  windowShort: 0x00100000,
  windowLong: 0x00200000,
  smoothing: 0x00800000,
  formantsPreserved: 0x01000000,
  pitchQuality: 0x02000000,
  pitchConsistency: 0x04000000,
  channelsTogether: 0x10000000,
  engineFiner: 0x20000000
} as const;

export function makeNativeOptions(
  realtime: boolean,
  quality: QualityPreset,
  advanced?: AdvancedRubberBandOptions
): number {
  let bits = OPTION.threadingNever | (realtime ? OPTION.realtime : 0);

  if (quality === "balanced") bits |= OPTION.pitchQuality;
  if (quality === "high") bits |= OPTION.engineFiner | OPTION.channelsTogether | OPTION.pitchConsistency;

  if (advanced?.engine === "r3") bits |= OPTION.engineFiner;
  if (advanced?.engine === "r2") bits &= ~OPTION.engineFiner;
  if (advanced?.transients === "mixed") bits |= OPTION.transientsMixed;
  if (advanced?.transients === "smooth") bits |= OPTION.transientsSmooth;
  if (advanced?.detector === "percussive") bits |= OPTION.detectorPercussive;
  if (advanced?.detector === "soft") bits |= OPTION.detectorSoft;
  if (advanced?.phase === "independent") bits |= OPTION.phaseIndependent;
  if (advanced?.window === "short") bits |= OPTION.windowShort;
  if (advanced?.window === "long") bits |= OPTION.windowLong;
  if (advanced?.smoothing) bits |= OPTION.smoothing;
  if (advanced?.formants === "preserved") bits |= OPTION.formantsPreserved;
  if (advanced?.channels === "together") bits |= OPTION.channelsTogether;
  if (advanced?.channels === "apart") bits &= ~OPTION.channelsTogether;
  if (advanced?.pitch === "quality") bits |= OPTION.pitchQuality;
  if (advanced?.pitch === "consistency") bits |= OPTION.pitchConsistency;
  if (advanced?.pitch === "speed") bits &= ~(OPTION.pitchQuality | OPTION.pitchConsistency);

  return bits;
}
