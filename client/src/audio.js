export function createAmbientAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return { setEnabled: async () => {} };

  let context = null;
  let source = null;
  let gain = null;

  async function setEnabled(enabled) {
    if (!enabled) {
      if (source && gain && context) {
        const oldSource = source;
        gain.gain.setTargetAtTime(0, context.currentTime, 0.08);
        source = null;
        gain = null;
        setTimeout(() => oldSource.stop(), 350);
      }
      return;
    }

    if (source) return;
    context ||= new AudioContext();
    await context.resume();

    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) {
      samples[index] = (Math.random() * 2 - 1) * 0.35;
    }

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const ambientGain = context.createGain();
    ambientGain.gain.value = 0;
    ambientGain.gain.setTargetAtTime(0.018, context.currentTime, 0.7);

    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    noise.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(context.destination);
    noise.start();

    source = noise;
    gain = ambientGain;
  }

  return { setEnabled };
}
