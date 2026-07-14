import { createRubberBand } from "rubber-band-js";
import { audioBufferToAudioData, audioDataToAudioBuffer } from "rubber-band-js/browser";

const context = new AudioContext();
const file = document.querySelector<HTMLInputElement>("input[type=file]")!;

file.onchange = async () => {
  const selected = file.files?.[0];
  if (!selected) return;
  const decoded = await context.decodeAudioData(await selected.arrayBuffer());
  const engine = await createRubberBand();
  try {
    const processed = await engine.process({
      ...audioBufferToAudioData(decoded),
      timeRatio: 1.15,
      pitchSemitones: -2,
      quality: "high"
    });
    const source = context.createBufferSource();
    source.buffer = audioDataToAudioBuffer(context, processed);
    source.connect(context.destination);
    source.start();
  } finally {
    engine.dispose();
  }
};
