jest.mock('expo-speech', () => ({
  stop: jest.fn(),
  speak: jest.fn(),
}));

import * as Speech from 'expo-speech';
import {
  DEFAULT_TTS_LANGUAGE,
  DEFAULT_TTS_RATE,
  normalizeTtsOptions,
  speakWord,
  stopSpeaking,
} from '../src/domain/speech';

const mockStop = Speech.stop as jest.Mock;
const mockSpeak = Speech.speak as jest.Mock;

describe('Offline TTS speech helper', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('calls Speech.stop() before Speech.speak() with normalized options', () => {
    const callOrder: string[] = [];
    mockStop.mockImplementation(() => callOrder.push('stop'));
    mockSpeak.mockImplementation(() => callOrder.push('speak'));

    speakWord('  Capricious  ', { language: 'en-GB', rate: 0.75 });

    expect(callOrder).toEqual(['stop', 'speak']);
    expect(mockSpeak).toHaveBeenCalledWith('Capricious', {
      language: 'en-GB',
      rate: 0.75,
    });
  });

  test('ignores empty or whitespace-only text', () => {
    speakWord('   ');
    expect(mockStop).not.toHaveBeenCalled();
    expect(mockSpeak).not.toHaveBeenCalled();
  });

  test('applies safe defaults and clamps out-of-range rates', () => {
    expect(normalizeTtsOptions()).toEqual({
      language: DEFAULT_TTS_LANGUAGE,
      rate: DEFAULT_TTS_RATE,
    });
    expect(normalizeTtsOptions({ rate: 0.1 }).rate).toBe(0.5);
    expect(normalizeTtsOptions({ rate: 3.0 }).rate).toBe(1.5);
  });

  test('fails silently when native TTS throws', () => {
    mockStop.mockImplementation(() => {
      throw new Error('TTS unavailable');
    });
    expect(() => speakWord('Ephemeral')).not.toThrow();
    expect(() => stopSpeaking()).not.toThrow();
  });
});
