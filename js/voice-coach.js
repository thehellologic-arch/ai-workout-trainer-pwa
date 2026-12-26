// =========================================================
// Voice & Audio Coach (iOS Safari PWA hardened)
// Fixes iOS WebKit cancel()+speak() silent-drop bug and gives
// clear rep counting, posture rejection, correction, and rest cues
// =========================================================

export class VoiceCoach {
  constructor(onCaption) {
    this.onCaption = onCaption || (() => {});
    this.muted = false;
    this.audioCtx = null;
    this.preferredVoice = null;
    this.lastFaultCueAt = 0;
    this.lastSpeakAt = 0;
    this._pendingSpeakTimer = null;
    this._pickVoice();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
    }
  }

  _pickVoice() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return;
    this.preferredVoice =
      voices.find(v => /en[-_]IN|en[-_]US|en[-_]GB/i.test(v.lang) && /Samantha|Rishi|Daniel|Alex|Google|Moira|Karen/i.test(v.name)) ||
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
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        window.speechSynthesis.speak(u);
      }
    } catch (e) {}
  }

  setMuted(flag) {
    this.muted = !!flag;
    if (this.muted) this.stop();
  }

  stop() {
    clearTimeout(this._pendingSpeakTimer);
    this._pendingSpeakTimer = null;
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
      if (now - this.lastFaultCueAt < 3200) return;
      this.lastFaultCueAt = now;
    }
    this.lastSpeakAt = now;

    if (!("speechSynthesis" in window)) return;
    try {
      const synth = window.speechSynthesis;
      const shouldCancel = interrupt || priority === "urgent" || priority === "fault";

      const fire = () => {
        try {
          if (synth.paused) synth.resume();
          const utter = new SpeechSynthesisUtterance(text);
          if (this.preferredVoice) utter.voice = this.preferredVoice;
          utter.rate = 1.05;
          utter.pitch = 1.0;
          utter.volume = 1.0;
          // Keep reference to prevent GC cut-off on Chrome/Safari
          this._activeUtterance = utter;
          synth.speak(utter);
        } catch (e) {}
      };

      clearTimeout(this._pendingSpeakTimer);
      if (shouldCancel && (synth.speaking || synth.pending)) {
        synth.cancel();
        // iOS Safari drops speak() if called synchronously right after cancel()
        this._pendingSpeakTimer = setTimeout(fire, 55);
      } else {
        fire();
      }
    } catch (e) {}
  }

  speakRep(count, target) {
    this.playTone("rep");
    let spoken = String(count);
    let caption = target ? `✓ Good rep ${count} of ${target}` : `✓ Rep ${count}`;

    if (target && count === target) {
      spoken = `${count}!`;
      caption = `✓ Rep ${count} of ${target} — Target reached!`;
    } else if (target && count === Math.floor(target / 2) && target >= 8) {
      spoken = `${count}! Halfway there, keep going!`;
      caption = `✓ Rep ${count} of ${target} — Halfway there!`;
    } else if (target && count === target - 2 && target >= 6) {
      spoken = `${count}! Two more!`;
      caption = `✓ Rep ${count} of ${target} — Two more!`;
    } else if (count % 5 === 0 && count > 0) {
      spoken = `${count}! Great rhythm!`;
      caption = `✓ Rep ${count}${target ? ` of ${target}` : ""} — Great rhythm!`;
    }

    this.onCaption(caption);
    if (!this.muted) {
      this.speak(spoken, { priority: "normal", interrupt: true, caption: false });
    }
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
        beep(740, 0, 0.11, 0.1, "triangle");
        beep(987, 0.06, 0.14, 0.09, "triangle");
      } else if (type === "countdown") {
        beep(520, 0, 0.13, 0.1, "sine");
      } else if (type === "go") {
        beep(660, 0, 0.12, 0.12, "triangle");
        beep(880, 0.1, 0.24, 0.14, "triangle");
      } else if (type === "fault") {
        beep(280, 0, 0.16, 0.1, "sawtooth");
        beep(220, 0.14, 0.18, 0.09, "sawtooth");
      } else if (type === "fixed") {
        beep(587, 0, 0.1, 0.09, "sine");
        beep(880, 0.08, 0.18, 0.1, "sine");
      } else if (type === "setDone") {
        beep(523, 0, 0.14, 0.11, "triangle");
        beep(659, 0.12, 0.14, 0.11, "triangle");
        beep(784, 0.24, 0.28, 0.13, "triangle");
      } else if (type === "boost") {
        beep(523, 0, 0.12, 0.11, "triangle");
        beep(659, 0.11, 0.12, 0.11, "triangle");
        beep(784, 0.22, 0.12, 0.11, "triangle");
        beep(1046, 0.33, 0.34, 0.14, "triangle");
      }
    } catch (e) {}
  }
}
