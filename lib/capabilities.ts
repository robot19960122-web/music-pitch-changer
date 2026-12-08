import type { CapabilityContract, CapabilityRunContext, CapabilityRunner, CapabilityValue, CapabilityResult } from './capability-runtime';

export const transposeContract: CapabilityContract = {
  id: 'transpose',
  title: 'Transpose a track',
  summary: 'Change pitch without changing tempo, then download a PCM WAV.',
  operation: 'transpose',
  params: {},
  execution: 'client',
  privacy: 'in-browser',
  privacyNote: 'Audio and file names stay on this device.',
  inputs: [
    { id: 'track', kind: 'file', label: 'Choose audio file', required: true, accept: ['.mp3', '.wav', 'audio/mpeg', 'audio/wav'] },
    { id: 'shift', kind: 'number', label: 'Semitones', required: true, min: -12, max: 12, step: 1, defaultValue: '0' },
  ],
  outputs: [{ kind: 'file', label: 'Download shifted WAV', mimeType: 'audio/wav' }],
  states: {
    idle: 'Your preview and WAV download will appear here.',
    working: 'Changing pitch…',
    success: 'Your shifted WAV is ready.',
    error: 'Could not process this recording. Try an MP3 or a PCM WAV.',
    empty: 'Choose an MP3 or a PCM WAV first.',
  },
  validation: [{ id: 'shift', rule: 'integer between -12 and 12', message: 'Choose a whole number of semitones from −12 to +12.' }],
  limits: { maxItems: 1 },
  telemetry: [],
};

type TransposeContext = CapabilityRunContext & { onProgress?: (percent: number) => void; signal?: AbortSignal };

async function transpose(values: Record<string, CapabilityValue>, { onProgress, signal }: TransposeContext): Promise<CapabilityResult> {
  const { track, shift: value } = values;
  if (!(track instanceof File)) return { status: 'empty', message: transposeContract.states.empty };
  const shift = typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isInteger(shift) || shift < -12 || shift > 12) {
    return { status: 'error', message: transposeContract.validation[0].message };
  }

  let context: AudioContext | undefined;
  try {
    signal?.throwIfAborted();
    context = new AudioContext();
    const decoded = await context.decodeAudioData(await track.arrayBuffer());
    signal?.throwIfAborted();
    const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, i) => decoded.getChannelData(i).slice());
    onProgress?.(0);
    const wav = await new Promise<ArrayBuffer>((resolve, reject) => {
      const worker = new Worker(new URL('./pitch.worker.ts', import.meta.url));
      function dispose() {
        worker.terminate();
        signal?.removeEventListener('abort', abort);
      }
      function abort() {
        dispose();
        reject(signal?.reason);
      }
      signal?.addEventListener('abort', abort, { once: true });
      function fail() {
        dispose();
        reject(new Error('Pitch processing failed'));
      }
      worker.onerror = fail;
      worker.onmessage = ({ data }) => {
        if (data.error) fail();
        else if (data.wav) {
          dispose();
          resolve(data.wav);
        } else onProgress?.(data.progress);
      };
      try {
        worker.postMessage({ channels, rate: decoded.sampleRate, shift }, channels.map(channel => channel.buffer));
      } catch {
        fail();
      }
    });
    const mimeType = 'audio/wav';
    const blob = new Blob([wav], { type: mimeType });
    return {
      status: 'success',
      message: transposeContract.states.success,
      file: { url: URL.createObjectURL(blob), name: `${track.name.replace(/\.[^.]+$/, '')}-shifted.wav`, bytes: blob.size, mimeType },
    };
  } catch {
    return { status: 'error', message: transposeContract.states.error };
  } finally {
    if (context) void context.close().catch(() => {});
  }
}

export const capabilityContracts = [transposeContract];
export const capabilityRunners = { transpose } satisfies Record<string, CapabilityRunner>;

export function capabilityById(id?: string): CapabilityContract | undefined {
  return capabilityContracts.find(contract => contract.id === id);
}
