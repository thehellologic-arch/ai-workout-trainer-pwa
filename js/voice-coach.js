// =========================================================
// Voice & Audio Coach (iOS Safari PWA safe)
// =========================================================

export class VoiceCoach {
  constructor(onCaption) {
    this.onCaption = onCaption || (() => {});
    this.muted = false;
    this.audioCtx = null;
    this.preferredVoice = null;
    this.lastFaultCueAt = 0;
    this.lastSpeakAt = 0;
    this._pickVoice();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
    }
  }

  _pickVoice() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return;
    // Prefer natural English voices on iOS/macOS/Chrome
    this.preferredVoice =
      voices.find(v => /en[-_]US|en[-_]GB|en[-_]IN/i.test(v.lang) && /Samantha|Daniel|Alex|Google|Rishi|Moira|Karen/i.test(v.name)) ||
      voices.find(v => /^en/i.test(v.lang)) ||
      voices[0];
  }

  /**
   * Must be called synchronously inside a user tap/click to unlock iOS Safari audio & TTS.
   */
  unlock() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && !this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
    } catch (e) {}

    try {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance("");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch (e) {}
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.muted && "speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  stop() {
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  speak(text, { priority = "normal", interrupt = false, caption = true } = {}) {
    if (!text) return;
    if (caption) this.onCaption(text);
    if (this.muted) return;
    const now = performance.now();
    if (priority === "fault") {
      if (now - this.lastFaultCueAt < 4800) return;
      this.lastFaultCueAt = now;
    }
    this.lastSpeakAt = now;

    if (!("speechSynthesis" in window)) return;
    try {
      if (interrupt || priority === "urgent" || priority === "fault") {
        window.speechSynthesis.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      if (this.preferredVoice) utter.voice = this.preferredVoice;
      utter.rate = 1.04;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch (e) {}
  }

  speakRep(count, target) {
    this.playTone("rep");
    if (this.muted) return;
    let phrase = String(count);
    if (target && count === Math.floor(target / 2) && target >= 8) {
      phrase = `${count}! Halfway there!`;
    } else if (target && count === target - 2 && target >= 6) {
      phrase = `${count}! Two more!`;
    } else if (target && count === target) {
      phrase = `${count}! Great set!`;
    }
    this.speak(phrase, { priority: "normal", interrupt: true, caption: false });
  }

  playTone(type) {
    if (this.muted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) this.audioCtx = new Ctx();
      if (this.audioCtx.state === "suspended") this.audioCtx.resume().catch(() => {});
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const beep = (freq, startOffset, dur, gainPeak = 0.1, wave = "sine") => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.linearRampToValueAtTime(gainPeak, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      if (type === "rep") {
        beep(740, 0, 0.12, 0.09, "triangle");
        beep(987, 0.06, 0.14, 0.08, "triangle");
      } else if (type === "countdown") {
        beep(520, 0, 0.14, 0.1, "sine");
      } else if (type === "go") {
        beep(660, 0, 0.12, 0.12, "triangle");
        beep(880, 0.1, 0.24, 0.14, "triangle");
      } else if (type === "fault") {
        beep(310, 0, 0.18, 0.08, "sawtooth");
      } else if (type === "fixed") {
        beep(587, 0, 0.1, 0.08, "sine");
        beep(880, 0.08, 0.18, 0.09, "sine");
      } else if (type === "setDone") {
        beep(523, 0, 0.14, 0.1, "triangle");
        beep(659, 0.12, 0.14, 0.1, "triangle");
        beep(784, 0.24, 0.28, 0.12, "triangle");
      } else if (type === "boost") {
        beep(523, 0, 0.12, 0.11, "triangle");
        beep(659, 0.11, 0.12, 0.11, "triangle");
        beep(784, 0.22, 0.12, 0.11, "triangle");
        beep(1046, 0.33, 0.34, 0.14, "triangle");
      }
    } catch (e) {}
  }
}
