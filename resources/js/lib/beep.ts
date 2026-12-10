import { useState } from 'react';

export type Beep = 'add' | 'success' | 'error';

const storageKey = 'pos.sound';
let context: AudioContext | null = null;

/** Notes as [frequency in Hz, start in seconds, length in seconds]; no audio files are shipped. */
const tones: Record<Beep, { wave: OscillatorType; notes: [number, number, number][] }> = {
    add: { wave: 'sine', notes: [[1175, 0, 0.07]] },
    success: {
        wave: 'sine',
        notes: [
            [880, 0, 0.09],
            [1319, 0.1, 0.16],
        ],
    },
    error: { wave: 'square', notes: [[196, 0, 0.22]] },
};

function enabled(): boolean {
    try {
        return localStorage.getItem(storageKey) !== 'off';
    } catch {
        return true;
    }
}

/** Plays a short tone. Call it from a click or from an effect that follows one: browsers only unlock audio after a gesture. */
export function beep(kind: Beep): void {
    if (!enabled() || typeof AudioContext === 'undefined') {
        return;
    }

    context ??= new AudioContext();
    void context.resume();

    const { wave, notes } = tones[kind];
    const now = context.currentTime;

    for (const [frequency, start, length] of notes) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = wave;
        oscillator.frequency.value = frequency;
        // A quick fade in and out keeps the tone from clicking.
        gain.gain.setValueAtTime(0, now + start);
        gain.gain.linearRampToValueAtTime(0.15, now + start + 0.01);
        gain.gain.linearRampToValueAtTime(0, now + start + length);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(now + start);
        oscillator.stop(now + start + length + 0.02);
    }
}

/** Whether sounds are on, remembered per browser, with a setter that plays a sample when turning them on. */
export function useSound(): [boolean, (on: boolean) => void] {
    const [on, setOn] = useState(enabled);

    return [
        on,
        (next) => {
            try {
                localStorage.setItem(storageKey, next ? 'on' : 'off');
            } catch {
                // Storage can be unavailable (private mode); the choice still holds for this visit.
            }
            setOn(next);
            if (next) {
                beep('add');
            }
        },
    ];
}
