import { AlarmIntensity, BellTone } from '../types';
import { RingingToneService } from './ringingToneService';

export interface RingingPlaybackStatus {
  state: 'ready' | 'loading' | 'playing' | 'error';
  message: string;
}

class RecordedAudioEngine {
  private context: AudioContext | null = null;
  private muted = false;
  private volume = 0.85;
  private generation = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private audioElements = new Set<HTMLAudioElement>();
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private listeners = new Set<(status: RingingPlaybackStatus) => void>();
  private status: RingingPlaybackStatus = { state: 'ready', message: '' };

  private report(state: RingingPlaybackStatus['state'], message: string): void {
    this.status = { state, message }; this.listeners.forEach(listener => listener(this.status));
  }
  subscribe(listener: (status: RingingPlaybackStatus) => void): () => void {
    this.listeners.add(listener); listener(this.status);
    return () => { this.listeners.delete(listener); };
  }
  private getContext(): AudioContext {
    if (!this.context) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) throw new Error('Audio playback is unavailable in this browser.');
      this.context = new AudioCtx();
    }
    return this.context;
  }
  async unlock(): Promise<void> {
    try { await this.getContext().resume(); }
    catch (error) { this.fail('Could not enable laptop audio', error); }
  }
  setMuted(muted: boolean): void { this.muted = muted; if (muted) this.stopAllRecordedAudio(); }
  setVolume(volume: number): void { this.volume = Math.max(0, Math.min(1, volume)); }
  setIntensity(_intensity: AlarmIntensity): void {}
  async inspectAudio(bytes: ArrayBuffer): Promise<number> {
    try { return (await this.getContext().decodeAudioData(bytes.slice(0))).duration; }
    catch (error) { console.error('TIMEFLOW could not decode the imported ringing tone:', error); throw new Error('This file is not a supported audio recording. Use MP3, WAV, OGG or M4A.'); }
  }
  private async getBuffer(source: string): Promise<AudioBuffer> {
    if (!this.buffers.has(source)) {
      const promise = fetch(source).then(response => {
        if (!response.ok) throw new Error(`Audio download failed: HTTP ${response.status}`);
        return response.arrayBuffer();
      }).then(bytes => this.getContext().decodeAudioData(bytes));
      this.buffers.set(source, promise); promise.catch(() => this.buffers.delete(source));
    }
    return this.buffers.get(source)!;
  }
  async playTone(tone?: BellTone, _intensity?: AlarmIntensity, customVolume?: number, preview = false): Promise<void> {
    if (this.muted && !preview) return;
    const generation = this.generation;
    try {
      const context = this.getContext(); await context.resume();
      if (context.state !== 'running') throw new Error('Audio is blocked. Click Preview Bell once to enable it.');
      this.report('loading', 'Loading ringing tone…');
      const buffer = await this.getBuffer(RingingToneService.getSource(tone));
      if ((this.muted && !preview) || generation !== this.generation) return;
      const source = context.createBufferSource(); const gain = context.createGain();
      source.buffer = buffer; gain.gain.value = customVolume ?? this.volume;
      source.connect(gain); gain.connect(context.destination); this.sources.add(source);
      this.report('playing', 'Playing ringing tone.');
      await new Promise<void>(resolve => {
        source.onended = () => { this.sources.delete(source); gain.disconnect(); source.disconnect(); this.report('ready', 'Ringing tone playback completed.'); resolve(); };
        source.start();
      });
    } catch (error) { this.fail('Ringing tone playback failed', error); }
  }
  previewTone(tone?: BellTone, intensity?: AlarmIntensity): void {
    void this.playTone(tone, intensity, undefined, true);
  }
  playTimeUpAlarm(intensity?: AlarmIntensity, tone?: BellTone): void { void this.playTone(tone, intensity); }
  // Compatibility for older settings: the old generated/demo sounds are removed.
  playWarningChime(_tone?: BellTone): void {}
  playEscalationAlert(): void {}
  playTransitionChime(): void {}
  playGraceGrantedSound(): void {}
  playAudioDataUri(dataUri: string, onEnded?: () => void): HTMLAudioElement | null {
    if (this.muted) { onEnded?.(); return null; }
    try {
      const audio = new Audio(dataUri); audio.volume = this.volume; this.audioElements.add(audio);
      audio.onended = () => { this.audioElements.delete(audio); onEnded?.(); };
      audio.onerror = () => { this.audioElements.delete(audio); this.fail('Recorded voice playback failed', new Error(`Audio error ${audio.error?.code ?? 'unknown'}`)); onEnded?.(); };
      void audio.play().catch(error => { this.audioElements.delete(audio); this.fail('Recorded voice playback was blocked', error); onEnded?.(); });
      return audio;
    } catch (error) { this.fail('Could not create recorded voice playback', error); onEnded?.(); return null; }
  }
  stopAllRecordedAudio(): void {
    this.generation++;
    this.sources.forEach(source => { try { source.stop(); } catch (error) { console.error('TIMEFLOW could not stop a ringing tone:', error); } });
    this.sources.clear(); this.audioElements.forEach(audio => { audio.pause(); audio.currentTime = 0; }); this.audioElements.clear();
    this.report('ready', 'Audio stopped.');
  }
  private fail(operation: string, error: unknown): void {
    const cause = error instanceof Error ? error.message : String(error);
    console.error(`TIMEFLOW ${operation}:`, error); this.report('error', `${operation}: ${cause}`);
  }
}
export const AudioEngine = new RecordedAudioEngine();
