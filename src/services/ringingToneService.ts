import { BellTone, RingingTone } from '../types';
import { handBellAudio } from '../assets/branding';
const STORAGE_KEY = 'timeflow_ringing_tones_v1';
export const DEFAULT_RINGING_TONE: BellTone = 'timeflow_hand_bell';
export const MAX_RINGING_TONE_BYTES = 2 * 1024 * 1024;

export const RingingToneService = {
  normalizeId(id?: BellTone): BellTone {
    return id?.startsWith('custom:') ? id : DEFAULT_RINGING_TONE;
  },
  getCustomTones(): RingingTone[] {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some(t => !t.id?.startsWith('custom:') || typeof t.audioDataUri !== 'string')) {
      throw new Error('The saved ringing-tone library is invalid. Restore a valid backup.');
    }
    return parsed;
  },
  getTones(): RingingTone[] {
    return [{ id: DEFAULT_RINGING_TONE, name: 'TIMEFLOW Hand Bell' }, ...this.getCustomTones()];
  },
  getSource(id?: BellTone): string {
    const normalized = this.normalizeId(id);
    if (normalized === DEFAULT_RINGING_TONE) return handBellAudio;
    const tone = this.getCustomTones().find(candidate => candidate.id === normalized);
    if (!tone?.audioDataUri) throw new Error(`Ringing tone ${normalized} is missing. Choose a tone in Settings.`);
    return tone.audioDataUri;
  },
  async importFile(file: File, durationSeconds: number): Promise<RingingTone> {
    if (!file.size || file.size > MAX_RINGING_TONE_BYTES) throw new Error('Choose an audio file up to 2 MB.');
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error('The selected file could not be decoded as audio.');
    const audioDataUri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Audio file was empty.'));
      reader.onerror = () => reject(reader.error || new Error('Could not read the ringing-tone file.'));
      reader.readAsDataURL(file);
    });
    const tone: RingingTone = {
      id: `custom:${crypto.randomUUID()}`, name: file.name.replace(/\.(mp3\.mpeg|mp3|wav|ogg|m4a|mpeg)$/i, ''),
      audioDataUri, durationSeconds, createdAt: new Date().toISOString()
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...this.getCustomTones(), tone])); }
    catch (error) {
      console.error('TIMEFLOW could not save the custom ringing tone:', error);
      throw new Error('The ringing tone could not be saved. Local storage may be full; use a smaller audio file.');
    }
    return tone;
  },
  restoreCustomTones(tones: RingingTone[]): void {
    if (!Array.isArray(tones) || tones.some(t => !t.id?.startsWith('custom:') || typeof t.audioDataUri !== 'string')) throw new Error('Backup contains an invalid ringing-tone library.');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tones));
  }
};
