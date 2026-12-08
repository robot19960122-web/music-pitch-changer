'use client';
import { useRef, useState, useEffect } from 'react';
import type { CapabilityResult } from '../../lib/capability-runtime';
import { capabilityRunners, transposeContract } from '../../lib/capabilities';
import type { NativeRouteProps } from './registry';
import { Shell, Section, FAQ } from './Shell';
import { track, startAttempt } from '../../lib/site-events';
import BatchExport from './BatchExport';

const stamp = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
type Take = 'original' | 'shifted';
const [trackInput, shiftInput] = transposeContract.inputs;

export default function Home({ content }: NativeRouteProps) {
  const [file, setFile] = useState<File>();
  const [shift, setShift] = useState(shiftInput.defaultValue ?? '0');
  const [result, setResult] = useState<CapabilityResult['file']>();
  const [original, setOriginal] = useState('');
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [state, setState] = useState('idle');
  const [take, setTake] = useState<Take>('original');
  const [duration, setDuration] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const job = useRef<AbortController | null>(null);
  const pending = useRef<{ time: number; play: boolean; compare?: boolean } | null>(null);
  const compared = useRef(false);

  useEffect(() => () => { if (original) URL.revokeObjectURL(original); }, [original]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => () => job.current?.abort(), []);

  function choose(selectedFile?: File) {
    if (!selectedFile || job.current) return;
    audio.current?.pause();
    pending.current = null;
    compared.current = false;
    setFile(selectedFile);
    setResult(undefined);
    setOriginal(URL.createObjectURL(selectedFile));
    setTake('original');
    setDuration(0);
    setCursor(0);
    setStatus('');
    setState('idle');
    track('import_complete', { tool: 'transpose' });
  }

  function switchTake(next: Take, compare = false) {
    const player = audio.current;
    if (next === take || !player) return;
    pending.current ??= { time: player.currentTime, play: !player.paused };
    pending.current.compare = compare;
    setTake(next);
  }

  async function start() {
    if (!file || job.current) return;
    const attempt = startAttempt('transpose');
    const controller = new AbortController();
    job.current = controller;
    setProgress(0);
    setState('working');
    setStatus('Reading audio…');
    audio.current?.pause();
    if (pending.current) pending.current.play = false;
    const output = await capabilityRunners.transpose({ track: file, shift }, {
      params: transposeContract.params,
      signal: controller.signal,
      onProgress(percent) {
        setStatus(transposeContract.states.working);
        setProgress(percent);
      },
    });
    job.current = null;
    if (controller.signal.aborted) {
      if (output.file) URL.revokeObjectURL(output.file.url);
      return;
    }
    if (output.file) {
      if (take === 'shifted') switchTake('original');
      setResult(output.file);
      track('task_complete', attempt);
    } else if (output.status === 'error') {
      track('task_error', { ...attempt, reason: 'processing_error' });
    }
    setStatus(output.message ?? '');
    setState(output.status);
    setProgress(null);
  }

  return <Shell content={content}>
    <div className="container workbench" id="tool" data-tool={transposeContract.id} data-capability={transposeContract.id} data-operation={transposeContract.operation}>
      <div onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); choose(event.dataTransfer.files[0]); }}>
        <label className="track-picker">{trackInput.label}{' '}
          <input name={trackInput.id} data-input={trackInput.id} data-tool-input={trackInput.id} type="file" accept={trackInput.accept?.join(',')} disabled={progress !== null} onChange={event => choose(event.target.files?.[0])} />
        </label>
        <p>Drop an MP3 or PCM WAV here. Audio stays on this device.</p>
      </div>
      <form className="pitch-settings" onSubmit={event => { event.preventDefault(); void start(); }}>
        <label>{shiftInput.label}{' '}
          <input name={shiftInput.id} data-input={shiftInput.id} data-tool-input={shiftInput.id} type="number" min={shiftInput.min} max={shiftInput.max} step={shiftInput.step} required disabled={progress !== null} value={shift} onChange={event => setShift(event.target.value)} />
        </label>{' '}
        <button className="primary" type="submit" data-tool-submit disabled={!file || progress !== null}>Change pitch</button>
      </form>
      <p role="status" data-result data-tool-output data-state={state}>{status || transposeContract.states.idle}{duration > 0 && ` · ${stamp(duration)}`}</p>
      {progress !== null && <progress aria-label="Pitch change progress" max={100} value={progress} />}
      <div className="audition">
        <label>Listen to <select data-take value={take} disabled={!result || progress !== null} onChange={event => switchTake(event.target.value as Take, true)}>
          <option value="original">Original</option><option value="shifted">Shifted</option>
        </select></label>{' '}
        <button type="button" disabled={!original || progress !== null} onClick={() => {
          const player = audio.current;
          if (pending.current) {
            pending.current.play = !pending.current.play;
            setPlaying(pending.current.play);
          } else if (player?.paused) {
            void player.play().catch(() => setStatus('This recording could not be played.'));
          } else player?.pause();
        }}>{playing ? 'Pause' : 'Play'}</button>{' '}
        <label>Position <input type="range" min="0" max={duration || 1} step="0.01" value={cursor} disabled={!duration} onChange={event => {
          const next = Number(event.target.value);
          if (pending.current) pending.current.time = next;
          else if (audio.current) audio.current.currentTime = next;
          setCursor(next);
        }} /></label>{' '}
        <output>{stamp(cursor)} / {stamp(duration)}</output>
        {result && <>{' '}<a download={result.name} href={result.url} onClick={() => track('export', { tool: 'transpose', format: 'wav' })}>{transposeContract.outputs[0].label}</a></>}
      </div>
      <audio ref={audio} src={(take === 'original' ? original : result?.url) || undefined}
        onTimeUpdate={event => { if (!pending.current) setCursor(event.currentTarget.currentTime); }}
        onPlay={() => setPlaying(true)} onPause={() => { if (!pending.current) setPlaying(false); }} onEnded={() => setPlaying(false)}
        onError={() => { pending.current = null; setPlaying(false); setDuration(0); setCursor(0); }}
        onLoadedMetadata={event => {
          const player = event.currentTarget;
          setDuration(player.duration);
          const previous = pending.current;
          pending.current = null;
          if (previous) {
            player.currentTime = Math.min(player.duration, previous.time);
            setCursor(player.currentTime);
            if (previous.compare && !compared.current) {
              compared.current = true;
              track('compare_complete', { tool: 'transpose' });
            }
            setPlaying(false);
            if (previous.play) void player.play().catch(() => setStatus('This recording could not be played.'));
          }
        }} />
    </div>
    <BatchExport />
    <div className="reading"><div className="container">{content.sections.map(section => <Section key={section.id} section={section} />)}<FAQ content={content} /></div></div>
  </Shell>;
}
