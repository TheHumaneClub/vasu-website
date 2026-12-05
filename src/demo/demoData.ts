import rawClip from './demoClip.json';

// Generated exact audio-aligned demo fixture for index4.html.
export type SuggestionStatus = 'open' | 'plan' | 'rejected' | 'hidden';
export type SuggestionOp = 'cut' | 'bleep';

export interface DemoSpeaker {
  id: string;
  label: string;
  named: boolean;
  suggestedName: string;
}

export interface DemoWordToken {
  type: 'word';
  id: string;
  text: string;
  startMs: number;
  endMs: number;
  paragraphIndex: number;
  misheard?: boolean;
  suggestedSpelling?: string;
  wave?: 'red' | 'blue';
}

export interface DemoGapToken {
  type: 'gap';
  id: string;
  kind: 'silence' | 'speech_without_words';
  startMs: number;
  endMs: number;
  durationSec: number;
  paragraphIndex: number;
}

export type DemoToken = DemoWordToken | DemoGapToken;

export interface DemoParagraph {
  id: string;
  speakerId: string;
  chapter: string;
  startMs: number;
  tokens: DemoToken[];
}

export interface DemoSuggestion {
  id: string;
  kind: string;
  op: SuggestionOp;
  tier: 1 | 2;
  status: SuggestionStatus;
  title: string;
  reason: string;
  wordIds: string[];
  gapId?: string;
  startMs: number;
  endMs: number;
  isEdgeSilence?: boolean;
  origin?: 'model' | 'user';
}

export interface DemoCutCheckItem {
  id: string;
  kind: 'doubled_word' | 'short_piece' | 'preserved_voice_in_silence';
  badge: string;
  title: string;
  detail: string;
  startMs: number;
  endMs: number;
  wordIds: string[];
}

export interface DemoClipData {
  clipTitle: string;
  voiceUrl: string;
  musicUrl: string;
  durationMs: number;
  speakers: DemoSpeaker[];
  paragraphs: DemoParagraph[];
  suggestions: DemoSuggestion[];
  speechGuard: DemoCutCheckItem;
  waveformPeaks: number[];
  waveformBodies: number[];
  lufsCurve: number[];
  speechSpans: [number, number][];
}

export const DEMO_CLIP: DemoClipData = rawClip as unknown as DemoClipData;
