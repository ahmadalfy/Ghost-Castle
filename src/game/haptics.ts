/**
 * Feature-detected Haptic Feedback helper using the Web Vibration API.
 * Gracefully no-ops on desktop browsers or devices without vibration support.
 */
class HapticsEngine {
  private enabled = true;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private pulse(pattern: number | number[]) {
    if (!this.enabled || !this.isSupported()) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore browser permission/gesture restrictions gracefully
    }
  }

  public tap() {
    this.pulse(16);
  }

  public diceRoll() {
    this.pulse([22, 45, 22, 45, 32, 50, 42]);
  }

  public hop() {
    this.pulse(12);
  }

  public skullRattle() {
    this.pulse([20, 60, 20, 60, 25, 60, 35]);
  }

  public trapImpact() {
    this.pulse([110, 40, 170]);
  }

  public spooked() {
    this.pulse([55, 35, 55, 35, 130]);
  }

  public magicItem() {
    this.pulse([28, 40, 55]);
  }

  public victory() {
    this.pulse([70, 50, 70, 50, 160]);
  }
}

export const haptics = new HapticsEngine();
