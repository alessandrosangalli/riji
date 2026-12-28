/** Small Android-only bridge for completion feedback: system haptics and the phone's ringer mode. */
import { registerPlugin } from '@capacitor/core'

export type HapticKind = 'tick' | 'seal'

const Feedback = registerPlugin<{
  haptic(options: { kind: HapticKind }): Promise<void>
  ringer(): Promise<{ normal: boolean }>
}>('Feedback')

export const nativeHaptic = (kind: HapticKind) => Feedback.haptic({ kind })

/** False when the phone is on vibrate or silent, so completion sounds stay quiet. */
export const ringerNormal = () => Feedback.ringer().then((r) => r.normal)
