// Tiny WebAudio synth — all sounds are generated, no assets.

export class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  muted = false

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC: typeof AudioContext =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.28
      this.master.connect(this.ctx.destination)
      const len = this.ctx.sampleRate
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = this.noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  setMuted(m: boolean) {
    this.muted = m
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.28, this.ctx.currentTime, 0.01)
    }
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
  ) {
    if (!this.ctx || !this.master) return
    const t = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(20, f0), t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private noise(dur: number, vol: number, cutoff0: number, cutoff1: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuf) return
    const t = this.ctx.currentTime + delay
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff0, t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff1), t + dur)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter).connect(g).connect(this.master)
    src.start(t)
    src.stop(t + dur + 0.02)
  }

  shoot() {
    this.tone('square', 920, 240, 0.09, 0.12)
  }
  enemyShoot() {
    this.tone('triangle', 340, 160, 0.1, 0.07)
  }
  hit() {
    this.tone('square', 640, 140, 0.06, 0.1)
    this.noise(0.05, 0.08, 3000, 800)
  }
  explode() {
    this.noise(0.28, 0.22, 2600, 120)
    this.tone('sawtooth', 220, 40, 0.24, 0.12)
  }
  bigExplode() {
    this.noise(0.55, 0.3, 3200, 80)
    this.tone('sawtooth', 160, 30, 0.5, 0.16)
    this.tone('sine', 100, 28, 0.6, 0.2)
  }
  dive() {
    this.tone('triangle', 880, 320, 0.22, 0.045)
  }
  waveStart() {
    const notes = [440, 554, 659, 880]
    notes.forEach((n, i) => this.tone('square', n, n, 0.09, 0.09, i * 0.09))
  }
  extend() {
    const notes = [523, 659, 784, 1046, 1318]
    notes.forEach((n, i) => this.tone('square', n, n, 0.1, 0.1, i * 0.08))
  }
  gameOver() {
    const notes = [392, 330, 262, 196, 131]
    notes.forEach((n, i) => this.tone('sawtooth', n, n * 0.98, 0.22, 0.1, i * 0.18))
  }
  powerup() {
    const notes = [660, 880, 1320]
    notes.forEach((n, i) => this.tone('triangle', n, n * 1.02, 0.09, 0.12, i * 0.06))
  }
  powerDown() {
    this.tone('triangle', 520, 260, 0.22, 0.08)
  }
  deflect() {
    this.tone('sine', 1400, 900, 0.07, 0.1)
  }
  ui() {
    this.tone('square', 700, 900, 0.06, 0.07)
  }
}
