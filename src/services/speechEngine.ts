// Offline Text-to-Speech Voice Engine using browser SpeechSynthesis API
// Supports multiple voice profiles: Commanding Female, Commanding Male, and Nigerian Commanding Voice
import { VoiceProfileType } from '../types';
import { buildStartAnnouncement } from '../utils/announcements';

export interface GeneratedAnnouncement {
  event: string;
  durationMinutes: number;
  instruction: string;
  text: string;
}

export interface VoicePlaybackStatus {
  state: 'ready' | 'speaking' | 'finished' | 'error';
  voiceName: string;
  message: string;
}

class VoiceEngine {
  private enabled: boolean = true;
  private volume: number = 0.9;
  private rate: number = 1.0;
  private pitch: number = 1.0;
  private profile: VoiceProfileType = 'nigerian_commanding';
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private availableVoices: SpeechSynthesisVoice[] = [];
  private preferredVoiceURI = '';
  private requestId = 0;
  private playbackStatus: VoicePlaybackStatus = { state: 'ready', voiceName: 'System default voice', message: 'Ready to test the laptop voice.' };
  private listeners = new Set<(status: VoicePlaybackStatus) => void>();

  public subscribe(listener: (status: VoicePlaybackStatus) => void): () => void {
    this.listeners.add(listener);
    listener({ ...this.playbackStatus, voiceName: this.getSelectedVoiceName() });
    return () => { this.listeners.delete(listener); };
  }

  private report(state: VoicePlaybackStatus['state'], message: string): void {
    this.playbackStatus = { state, message, voiceName: this.getSelectedVoiceName() };
    this.listeners.forEach(listener => listener({ ...this.playbackStatus }));
  }

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        this.loadVoices();
        this.selectVoiceForProfile(this.profile);
      };
      this.loadVoices();
      this.selectVoiceForProfile(this.profile);
    }
  }

  private loadVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.availableVoices = window.speechSynthesis.getVoices();
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (this.availableVoices.length === 0) {
      this.loadVoices();
    }
    return this.availableVoices;
  }

  public setConfig(
    enabled: boolean,
    volume: number,
    rate: number,
    pitch: number,
    profile?: VoiceProfileType,
    preferredVoiceURI?: string
  ): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    this.rate = Math.max(0.5, Math.min(2, rate));
    this.pitch = Math.max(0.5, Math.min(2, pitch));
    if (preferredVoiceURI !== undefined) this.preferredVoiceURI = preferredVoiceURI;
    if (profile && profile !== this.profile) {
      this.profile = profile;
      this.selectVoiceForProfile(profile);
    }
    this.selectVoiceForProfile(this.profile);
  }

  public setPreferredVoice(voiceURI: string): void {
    this.preferredVoiceURI = voiceURI;
    this.selectVoiceForProfile(this.profile);
  }

  public setProfile(profile: VoiceProfileType): void {
    this.profile = profile;
    this.selectVoiceForProfile(profile);
  }

  public getProfile(): VoiceProfileType {
    return this.profile;
  }

  public getSelectedVoiceName(): string {
    return this.selectedVoice?.name || 'System default voice (no named voice available yet)';
  }

  public selectVoiceForProfile(profile: VoiceProfileType): void {
    if (this.availableVoices.length === 0) {
      this.loadVoices();
    }
    const voices = this.availableVoices;
    if (voices.length === 0) {
      this.selectedVoice = null;
      this.report('ready', 'Waiting for Windows to provide its installed voices.');
      return;
    }
    const isMicrosoft = (voice: SpeechSynthesisVoice) => voice.name.toLowerCase().includes('microsoft');
    const isEnglish = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().startsWith('en');
    const isNatural = (voice: SpeechSynthesisVoice) => voice.name.toLowerCase().includes('natural');
    const preferred = voices.find(voice => voice.voiceURI === this.preferredVoiceURI);
    if (preferred) {
      this.selectedVoice = preferred;
      this.report('ready', 'Using your selected laptop voice.');
      return;
    }

    if (profile === 'nigerian_commanding') {
      this.selectedVoice =
        voices.find(v => isMicrosoft(v) && v.lang.toLowerCase() === 'en-ng' && v.name.toLowerCase().includes('ezinne')) ||
        voices.find(v => isMicrosoft(v) && (v.lang.toLowerCase() === 'en-ng' || v.name.toLowerCase().includes('nigeria'))) ||
        voices.find(v => v.lang.toLowerCase() === 'en-ng' || v.name.toLowerCase().includes('nigeria')) ||
        voices.find(v => isMicrosoft(v) && isEnglish(v) && isNatural(v)) ||
        voices.find(v => isMicrosoft(v) && isEnglish(v) && ['zira', 'susan', 'catherine', 'aria', 'jenny'].some(name => v.name.toLowerCase().includes(name))) ||
        voices.find(v => isMicrosoft(v) && ['en-gb', 'en-us', 'en-za', 'en-gh'].includes(v.lang.toLowerCase())) ||
        voices.find(isEnglish) ||
        voices[0];
      this.report('ready', this.selectedVoice.lang.toLowerCase() === 'en-ng'
        ? 'Nigerian English voice is available.'
        : 'Nigerian English is not installed; using the available English voice shown above.');
      return;
    }

    if (profile === 'commanding_male') {
      // Look for authoritative male voices
      const maleNames = ['david', 'george', 'mark', 'guy', 'ryan', 'james', 'abeo'];
      const male = voices.find(v => isMicrosoft(v) && isEnglish(v) && isNatural(v) && maleNames.some(name => v.name.toLowerCase().includes(name))) || voices.find(v =>
        isMicrosoft(v) && isEnglish(v) &&
        maleNames.some(name => v.name.toLowerCase().includes(name))
      ) || voices.find(v => isMicrosoft(v) && isEnglish(v)) || voices.find(isEnglish);
      this.selectedVoice = male || voices[0];
      this.report('ready', 'Ready to test the selected laptop voice.');
      return;
    }

    // Default to commanding female
    const femaleNames = ['zira', 'susan', 'catherine', 'aria', 'jenny', 'sonia', 'ezinne'];
    const female = voices.find(v => isMicrosoft(v) && isEnglish(v) && isNatural(v) && femaleNames.some(name => v.name.toLowerCase().includes(name))) || voices.find(v =>
      isMicrosoft(v) && isEnglish(v) &&
      femaleNames.some(name => v.name.toLowerCase().includes(name))
    ) || voices.find(v => isMicrosoft(v) && isEnglish(v)) || voices.find(isEnglish);
    this.selectedVoice = female || voices[0];
    this.report('ready', 'Ready to test the selected laptop voice.');
  }

  public stop(): void {
    this.requestId++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public speak(phrase: string, overridePitch?: number, overrideRate?: number, queue: boolean = false): void {
    if (!this.enabled || !phrase.trim()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      const message = 'Speech is unavailable in this browser. Open TIMEFLOW in Microsoft Edge or the Windows desktop app.';
      console.error(`TIMEFLOW voice: ${message}`);
      this.report('error', message);
      return;
    }

    try {
      if (!queue) this.stop();
      const requestId = this.requestId;
      const utterance = new SpeechSynthesisUtterance(phrase.trim());
      utterance.onerror = (event) => {
        if (requestId !== this.requestId) return;
        const message = `Speech failed: ${event.error}. Selected voice: ${this.getSelectedVoiceName()}.`;
        console.error(`TIMEFLOW ${message}`);
        this.report('error', message);
      };
      utterance.onstart = () => {
        if (requestId === this.requestId) this.report('speaking', 'Playing through the laptop audio output.');
      };
      utterance.onend = () => {
        if (requestId === this.requestId) this.report('finished', 'Voice playback completed.');
      };

      // Ensure profile voice is matched
      if (!this.selectedVoice) {
        this.selectVoiceForProfile(this.profile);
      }
      if (this.selectedVoice) {
        utterance.voice = this.selectedVoice;
      }

      utterance.volume = this.volume;

      // Keep the actual voice's natural timbre; do not simulate an accent or
      // artificially deepen its pitch. Short sentences provide clear pauses.
      utterance.lang = this.selectedVoice?.lang || 'en-GB';
      utterance.rate = overrideRate ?? this.rate;
      utterance.pitch = overridePitch ?? this.pitch;

      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.error('TIMEFLOW could not start Microsoft speech synthesis:', err);
      this.report('error', `Could not start speech: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Announcement Generator: Given Event, Duration, and Instruction, build an authoritative announcement
  public generateAnnouncementText(
    eventName: string,
    durationMinutes: number,
    instruction?: string
  ): string {
    const title = eventName.trim() || 'The session';
    const dur = durationMinutes > 0
      ? `You have ${durationMinutes} ${durationMinutes === 1 ? 'minute' : 'minutes'}.`
      : '';
    const instr = instruction && instruction.trim() ? ` ${instruction.trim()}` : '';

    return `Attention please. ${title} begins now. ${dur}${instr}`.trim();
  }

  public announceSegmentStart(name: string, customPhrase?: string): void {
    const phrase = customPhrase && customPhrase.trim() 
      ? customPhrase.replace('{name}', name)
      : buildStartAnnouncement(name);
    // Let the preceding time-up announcement finish before the next title.
    this.speak(phrase, undefined, undefined, true);
  }

  public announceWarning(remainingMinutesText: string, customPhrase?: string): void {
    const phrase = customPhrase && customPhrase.trim()
      ? customPhrase.replace('{time}', remainingMinutesText)
      : `Attention: ${remainingMinutesText} remaining.`;
    this.speak(phrase);
  }

  public announceTimeUp(customPhrase?: string): void {
    const text = customPhrase && customPhrase.trim() 
      ? customPhrase 
      : 'Your allocated time has ended. Please conclude.';
    this.speak(text, undefined, undefined, true);
  }

  public testVoice(phrase?: string, profile?: VoiceProfileType): void {
    if (profile) {
      this.setProfile(profile);
    }
    const sampleText = phrase || (
      this.profile === 'nigerian_commanding'
        ? 'Attention please. Sunday school review begins now. You have twenty minutes.'
        : this.profile === 'commanding_male'
        ? 'Attention please. Praise and worship begins now. You have twenty minutes.'
        : 'Attention please. Keynote address begins now. You have twenty minutes.'
    );
    this.speak(sampleText);
  }
}

export const SpeechEngine = new VoiceEngine();
