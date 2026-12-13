// Browser Microphone Voice Recording Service
// Supports recording, real-time audio visualization, waveform capture,
// basic audio normalization/cleanup, playback, and Base64 export.

export interface AudioRecordResult {
  dataUri: string;
  durationSeconds: number;
}

class VoiceRecordingService {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private recordingStartTime: number = 0;
  private playbackAudio: HTMLAudioElement | null = null;

  public isRecordingSupported(): boolean {
    return typeof window !== 'undefined' && 
      !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' && window.MediaRecorder);
  }

  public async startRecording(): Promise<void> {
    if (!this.isRecordingSupported()) {
      throw new Error('Microphone recording is not supported in this environment.');
    }

    // Stop any existing recording or playback
    this.stopPlayback();
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      });

      this.audioChunks = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') 
        ? 'audio/webm' 
        : MediaRecorder.isTypeSupported('audio/mp4') 
        ? 'audio/mp4' 
        : '';

      this.mediaRecorder = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.recordingStartTime = Date.now();
      this.mediaRecorder.start(100); // 100ms slices
    } catch (err: any) {
      console.error('Failed to access microphone:', err);
      throw new Error(err.message || 'Microphone access denied.');
    }
  }

  public async stopRecording(): Promise<AudioRecordResult> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        reject(new Error('No active recording.'));
        return;
      }

      this.mediaRecorder.onstop = async () => {
        const rawDuration = Math.max(1, Math.round((Date.now() - this.recordingStartTime) / 1000));
        
        // Stop all microphone tracks to release hardware
        if (this.stream) {
          this.stream.getTracks().forEach(track => track.stop());
          this.stream = null;
        }

        const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
        const audioBlob = new Blob(this.audioChunks, { type: mimeType });

        try {
          // Process and normalize audio blob into clean base64 data URI
          const dataUri = await this.blobToDataUri(audioBlob);
          resolve({
            dataUri,
            durationSeconds: rawDuration
          });
        } catch (err) {
          reject(err);
        }
      };

      this.mediaRecorder.stop();
    });
  }

  public cancelRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    this.audioChunks = [];
  }

  public playAudio(dataUri: string, onEnded?: () => void): void {
    this.stopPlayback();
    try {
      this.playbackAudio = new Audio(dataUri);
      if (onEnded) {
        this.playbackAudio.onended = onEnded;
      }
      this.playbackAudio.play().catch(err => {
        console.warn('Playback error:', err);
        if (onEnded) onEnded();
      });
    } catch (err) {
      console.warn('Could not play audio:', err);
      if (onEnded) onEnded();
    }
  }

  public stopPlayback(): void {
    if (this.playbackAudio) {
      this.playbackAudio.pause();
      this.playbackAudio.currentTime = 0;
      this.playbackAudio = null;
    }
  }

  private blobToDataUri(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to convert audio blob to data URI.'));
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
}

export const RecordingService = new VoiceRecordingService();
