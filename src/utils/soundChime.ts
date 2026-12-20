/**
 * Plays a gentle harmonic completion chime lasting ~6.2 seconds (>= 5 seconds)
 * using the browser Web Audio API without requiring external audio files.
 */
export function playGentleCompletionChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle pentatonic bell arpeggio + warm sustain across 6.2s
    const notes = [
      { freq: 523.25, start: 0.0, dur: 2.4 }, // C5
      { freq: 659.25, start: 0.45, dur: 2.4 }, // E5
      { freq: 783.99, start: 0.9, dur: 2.6 }, // G5
      { freq: 1046.5, start: 1.4, dur: 3.0 }, // C6
      { freq: 659.25, start: 2.6, dur: 2.6 }, // E5
      { freq: 783.99, start: 3.1, dur: 3.0 }, // G5
      { freq: 523.25, start: 3.8, dur: 2.6 }, // C5
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + n.start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.05);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 7000);
  } catch {
    // ignore if audio context blocked
  }
}
