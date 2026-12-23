const MAX_RECORDING_MS = 30_000;
/** A pause this long after speech ends the recording. */
const PAUSE_MS = 1_500;
/** Gives up when nothing is said at all. */
const NO_SPEECH_MS = 8_000;
const LEVEL_INTERVAL_MS = 80;
/** Loudness (root mean square) above which sound counts as speech. */
const SPEECH_LEVEL = 0.012;
/** Speech stays clear at this rate, and 30 seconds stay near 120 KB. */
const BITS_PER_SECOND = 32_000;

export interface Recorder {
  /** Ends the recording and keeps it. */
  finish: () => void;
  /** Ends the recording and throws it away. */
  cancel: () => void;
  /** Resolves when the recording ends: empty if it was cancelled or nothing was said. */
  audio: Promise<Blob | undefined>;
}

export const canRecord = () => typeof MediaRecorder !== 'undefined' && 'mediaDevices' in navigator;

/** Records until the speaker pauses. Rejects when the microphone cannot be used. */
export async function startRecording(onLevel: (level: number) => void): Promise<Recorder> {
  // Created before the permission prompt, while the browser still counts the click as a gesture.
  const context = new AudioContext();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (error) {
    void context.close();
    throw error;
  }

  const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND });
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  void context.resume();

  const samples = new Float32Array(analyser.fftSize);
  const startedAt = performance.now();
  let lastSpeechAt: number | undefined;
  let isKept = true;

  const stop = (keep: boolean) => {
    if (recorder.state === 'inactive') return;
    isKept = keep;
    recorder.stop();
  };
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    const level = Math.sqrt(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length);
    onLevel(level);
    const now = performance.now();
    if (level > SPEECH_LEVEL) lastSpeechAt = now;
    if (now - startedAt > MAX_RECORDING_MS) stop(true);
    else if (lastSpeechAt === undefined) {
      if (now - startedAt > NO_SPEECH_MS) stop(false);
    } else if (now - lastSpeechAt > PAUSE_MS) stop(true);
  }, LEVEL_INTERVAL_MS);

  const audio = new Promise<Blob | undefined>((resolve) => {
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => {
      chunks.push(data);
    };
    recorder.onstop = () => {
      clearInterval(timer);
      for (const track of stream.getTracks()) track.stop();
      void context.close();
      resolve(isKept ? new Blob(chunks, { type: recorder.mimeType }) : undefined);
    };
  });
  recorder.start();

  return {
    audio,
    finish: () => {
      stop(true);
    },
    cancel: () => {
      stop(false);
    },
  };
}
