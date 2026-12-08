'use client';

import { useEffect, useRef, useState } from 'react';
import { capabilityRunners, transposeContract } from '../../lib/capabilities';

import { startAttempt, track as reportEvent } from '../../lib/site-events';

const batch = { tool: 'batch_export' };
const maxTracks = 5;
const shiftInput = transposeContract.inputs[1];
const unavailable = 'Batch access is not open yet. You can still change and download one track for free.';
type Entry = { name: string; bytes: Uint8Array<ArrayBuffer> };
type Prepared = { id: string; entries: Entry[] };

export default function BatchExport() {
  const [tracks, setTracks] = useState<File[]>([]);
  const [shift, setShift] = useState('0');
  const [state, setState] = useState('idle');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);
  const [prepared, setPrepared] = useState<Prepared>();
  const [authorizing, setAuthorizing] = useState(false);
  const job = useRef<AbortController | null>(null);
  const download = useRef<string | undefined>(undefined);
  const [zipUrl, setZipUrl] = useState('');
  useEffect(() => () => {
    job.current?.abort();
    if (download.current) URL.revokeObjectURL(download.current);
  }, []);

  function reset() {
    if (download.current) URL.revokeObjectURL(download.current);
    download.current = undefined;
    setZipUrl('');
    setPrepared(undefined);
    setMessage('');
    setState('idle');
  }

  async function prepare() {
    if (job.current || tracks.length < 1 || tracks.length > maxTracks) return;
    const attempt = startAttempt(batch.tool);
    reset();
    const controller = new AbortController();
    job.current = controller;
    setState('working');
    setProgress(0);
    const entries: Entry[] = [];
    try {
      for (const [index, track] of tracks.entries()) {
        controller.signal.throwIfAborted();
        setMessage(`Changing pitch for track ${index + 1} of ${tracks.length}…`);
        const output = await capabilityRunners.transpose({ track, shift }, {
          params: transposeContract.params,
          signal: controller.signal,
          onProgress: percent => setProgress((index + percent / 100) / tracks.length * 100),
        });
        if (output.file) {
          try {
            const wav = await fetch(output.file.url, { signal: controller.signal });
            // Numbering keeps names unique, even for files from different folders with the same name.
            const name = `${index + 1}-${output.file.name.replace(/[/\\\u0000-\u001f]/g, '_')}`;
            entries.push({ name, bytes: new Uint8Array(await wav.arrayBuffer()) });
          } finally {
            URL.revokeObjectURL(output.file.url);
          }
        }
        setProgress((index + 1) / tracks.length * 100);
      }
      controller.signal.throwIfAborted();
      const skipped = tracks.length - entries.length;
      if (!entries.length) throw new Error('No readable tracks');
      setPrepared({ id: crypto.randomUUID(), entries });
      setMessage(`${entries.length} ${entries.length === 1 ? 'WAV' : 'WAVs'} prepared locally.${skipped ? ` ${skipped} could not be processed.` : ''} ZIP download requires authorization.`);
      setState('success');
      reportEvent('task_complete', attempt);
    } catch {
      if (!controller.signal.aborted) {
        setMessage('Could not prepare this set. Try readable MP3 or PCM WAV files.');
        setState('error');
        reportEvent('task_error', { ...attempt, reason: 'processing_error' });
      }
    } finally {
      job.current = null;
    }
  }

  async function authorize() {
    if (!prepared || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setAuthorizing(true);
    setMessage('Checking batch access…');
    try {
      const count = prepared.entries.length;
      const response = await fetch('/api/batch/authorize', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_id: prepared.id, count }),
        signal: controller.signal,
      });
      if (response.status === 401) {
        setMessage(unavailable);
        return;
      }
      const grant = await response.json();
      if (!response.ok || grant?.authorized !== true || grant.batch_id !== prepared.id || grant.count !== count) {
        setMessage(response.status === 403 ? 'Batch export is not included in your current access or your allowance is used up.' : 'Batch export could not be authorized. Try again later.');
        return;
      }
      setMessage('Packing the authorized WAVs…');
      const { zipSync } = await import('fflate');
      controller.signal.throwIfAborted();
      const zip = zipSync(Object.fromEntries(prepared.entries.map(({ name, bytes }) => [name, bytes])), { level: 0 });
      const blob = new Blob([new Uint8Array(zip)], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      download.current = url;
      setZipUrl(url);
      setPrepared(undefined);
      setMessage(`${count} ${count === 1 ? 'WAV' : 'WAVs'} ready in your ZIP.`);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'rehearsal-set.zip';
      link.click();
      reportEvent('export', { ...batch, format: 'zip' });
    } catch {
      if (!controller.signal.aborted) setMessage('Could not download the ZIP. Try again.');
    } finally {
      job.current = null;
      setAuthorizing(false);
    }
  }

  const busy = state === 'working' || authorizing;
  return <details className="container workbench batch-workbench">
    <summary>Batch processing</summary>
    <div data-tool="set-export" data-capability="set-export" data-operation="set-export">
      <form onSubmit={event => { event.preventDefault(); void prepare(); }}>
        <p>{unavailable} Prepare up to five tracks at the same shift; audio stays on this device.</p>
        <label className="track-picker">Choose tracks{' '}
          <input type="file" name="tracks" data-input="tracks" data-tool-input="tracks" accept=".mp3,.wav,audio/mpeg,audio/wav" multiple required disabled={busy} onChange={event => {
            const next = Array.from(event.target.files ?? []);
            reset();
            setTracks(next);
            if (next.length && next.length <= maxTracks) reportEvent('import_complete', batch);
            if (next.length > maxTracks) {
              setState('error');
              setMessage('Choose at most five tracks.');
            }
          }} />
        </label>
        <div className="pitch-settings">
          <label>Semitones{' '}
            <input type="number" name="shift" data-input="shift" data-tool-input="shift" min={shiftInput.min} max={shiftInput.max} step={1} required disabled={busy} value={shift} onChange={event => { reset(); setShift(event.target.value); }} />
          </label>
          <button type="submit" data-tool-submit disabled={busy || !tracks.length || tracks.length > maxTracks}>Prepare rehearsal set</button>
        </div>
      </form>
      <p role="status" data-result data-tool-output data-state={state}>{message || 'Prepared tracks will appear here.'}</p>
      {state === 'working' && <progress aria-label="Batch pitch change progress" max={100} value={progress} />}
      {prepared && <button type="button" onClick={() => void authorize()} disabled={authorizing}>Authorize and download ZIP</button>}
      {zipUrl && <a href={zipUrl} download="rehearsal-set.zip" onClick={() => reportEvent('export', { ...batch, format: 'zip' })}>Download ZIP again</a>}
    </div>
  </details>;
}
