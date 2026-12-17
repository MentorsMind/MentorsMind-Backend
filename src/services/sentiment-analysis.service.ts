import { logger } from "../utils/logger.utils";

export interface SentimentScore {
  positive: number;
  negative: number;
  neutral: number;
  overall: "positive" | "negative" | "neutral";
}

export interface EmotionAnalysis {
  joy: number;
  anger: number;
  sadness: number;
  fear: number;
  surprise: number;
  dominant: string;
}

export interface MeetingSentiment {
  meetingId: string;
  overallSentiment: SentimentScore;
  timelineSentiment: Array<{ timestamp: number; sentiment: SentimentScore }>;
  participantSentiments: Map<string, SentimentScore>;
  emotions: EmotionAnalysis;
}

type EmotionKey = "joy" | "anger" | "sadness" | "fear" | "surprise";

const EMOTION_KEYS: readonly EmotionKey[] = [
  "joy",
  "anger",
  "sadness",
  "fear",
  "surprise",
];

const EMOTION_LEXICON: Record<EmotionKey, ReadonlySet<string>> = {
  joy: new Set([
    "happy", "glad", "joy", "love", "great", "excellent", "amazing",
    "wonderful", "awesome", "excited", "delighted", "thanks", "thank",
    "pleased", "fantastic", "enjoy", "enjoyed",
  ]),
  anger: new Set([
    "angry", "mad", "furious", "hate", "annoyed", "annoying", "frustrated",
    "frustrating", "irritated", "outraged", "unacceptable", "ridiculous",
  ]),
  sadness: new Set([
    "sad", "unhappy", "disappointed", "disappointing", "depressed", "upset",
    "sorry", "miss", "lonely", "hurt", "regret", "unfortunately",
  ]),
  fear: new Set([
    "afraid", "scared", "fear", "worried", "worry", "anxious", "nervous",
    "terrified", "concerned", "panic", "stressed",
  ]),
  surprise: new Set([
    "surprised", "surprise", "surprising", "wow", "unexpected", "shocked",
    "amazed", "astonished", "unbelievable", "suddenly",
  ]),
};

const POSITIVE_WORDS: ReadonlySet<string> = new Set([
  "good",
  "great",
  "excellent",
  "happy",
  "love",
  "amazing",
]);

const NEGATIVE_WORDS: ReadonlySet<string> = new Set([
  "bad",
  "terrible",
  "hate",
  "angry",
  "sad",
  "awful",
]);

export class SentimentAnalysisService {
  private meetingSentiments: Map<string, MeetingSentiment> = new Map();

  async analyzeSentiment(text: string): Promise<SentimentScore> {
    logger.debug("Analyzing sentiment for text");

    // Deterministic lexicon-based sentiment scoring
    const positive = this.calculatePositiveScore(text);
    const negative = this.calculateNegativeScore(text);
    const neutral = Math.max(0, 1 - positive - negative);

    let overall: "positive" | "negative" | "neutral";
    if (positive > negative && positive > neutral) {
      overall = "positive";
    } else if (negative > positive && negative > neutral) {
      overall = "negative";
    } else {
      overall = "neutral";
    }

    return { positive, negative, neutral, overall };
  }

  /**
   * Deterministic, lexicon-based emotion scoring. Each emotion score is the
   * share of tokens that match its keyword list (scaled and capped at 1), so
   * the same text always yields the same result.
   */
  async analyzeEmotion(text: string): Promise<EmotionAnalysis> {
    const words = this.tokenize(text);

    const emotions: Record<EmotionKey, number> = {
      joy: this.keywordScore(words, EMOTION_LEXICON.joy),
      anger: this.keywordScore(words, EMOTION_LEXICON.anger),
      sadness: this.keywordScore(words, EMOTION_LEXICON.sadness),
      fear: this.keywordScore(words, EMOTION_LEXICON.fear),
      surprise: this.keywordScore(words, EMOTION_LEXICON.surprise),
    };

    let dominant = "neutral";
    let highest = 0;
    for (const key of EMOTION_KEYS) {
      if (emotions[key] > highest) {
        highest = emotions[key];
        dominant = key;
      }
    }

    return { ...emotions, dominant };
  }

  async trackMeetingSentiment(
    meetingId: string,
    speaker: string,
    text: string,
    timestamp: number,
  ): Promise<void> {
    let meeting = this.meetingSentiments.get(meetingId);

    if (!meeting) {
      meeting = {
        meetingId,
        overallSentiment: {
          positive: 0,
          negative: 0,
          neutral: 1,
          overall: "neutral",
        },
        timelineSentiment: [],
        participantSentiments: new Map(),
        emotions: {
          joy: 0,
          anger: 0,
          sadness: 0,
          fear: 0,
          surprise: 0,
          dominant: "neutral",
        },
      };
      this.meetingSentiments.set(meetingId, meeting);
    }

    const sentiment = await this.analyzeSentiment(text);

    // Update timeline
    meeting.timelineSentiment.push({ timestamp, sentiment });

    // Update participant sentiment
    const participantSentiment = meeting.participantSentiments.get(speaker) || {
      positive: 0,
      negative: 0,
      neutral: 1,
      overall: "neutral" as const,
    };

    participantSentiment.positive =
      (participantSentiment.positive + sentiment.positive) / 2;
    participantSentiment.negative =
      (participantSentiment.negative + sentiment.negative) / 2;
    participantSentiment.neutral =
      (participantSentiment.neutral + sentiment.neutral) / 2;

    if (
      participantSentiment.positive > participantSentiment.negative &&
      participantSentiment.positive > participantSentiment.neutral
    ) {
      participantSentiment.overall = "positive";
    } else if (
      participantSentiment.negative > participantSentiment.positive &&
      participantSentiment.negative > participantSentiment.neutral
    ) {
      participantSentiment.overall = "negative";
    } else {
      participantSentiment.overall = "neutral";
    }

    meeting.participantSentiments.set(speaker, participantSentiment);

    // Update overall sentiment
    this.updateOverallSentiment(meeting);
  }

  async getMeetingSentiment(
    meetingId: string,
  ): Promise<MeetingSentiment | null> {
    return this.meetingSentiments.get(meetingId) || null;
  }

  async getSentimentTrend(
    meetingId: string,
  ): Promise<Array<{ timestamp: number; score: number }>> {
    const meeting = this.meetingSentiments.get(meetingId);
    if (!meeting) return [];

    return meeting.timelineSentiment.map((item) => ({
      timestamp: item.timestamp,
      score: item.sentiment.positive - item.sentiment.negative,
    }));
  }

  private calculatePositiveScore(text: string): number {
    return this.keywordScore(this.tokenize(text), POSITIVE_WORDS);
  }

  private calculateNegativeScore(text: string): number {
    return this.keywordScore(this.tokenize(text), NEGATIVE_WORDS);
  }

  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .split(/[^a-z']+/)
      .map((word) => word.replace(/^'+|'+$/g, ""))
      .filter((word) => word.length > 0);
  }

  private keywordScore(words: string[], keywords: ReadonlySet<string>): number {
    if (words.length === 0) return 0;
    const count = words.filter((word) => keywords.has(word)).length;
    return Math.min((count / words.length) * 5, 1);
  }

  private updateOverallSentiment(meeting: MeetingSentiment): void {
    const sentiments = Array.from(meeting.participantSentiments.values());
    if (sentiments.length === 0) return;

    const avgPositive =
      sentiments.reduce((sum, s) => sum + s.positive, 0) / sentiments.length;
    const avgNegative =
      sentiments.reduce((sum, s) => sum + s.negative, 0) / sentiments.length;
    const avgNeutral =
      sentiments.reduce((sum, s) => sum + s.neutral, 0) / sentiments.length;

    let overall: "positive" | "negative" | "neutral";
    if (avgPositive > avgNegative && avgPositive > avgNeutral) {
      overall = "positive";
    } else if (avgNegative > avgPositive && avgNegative > avgNeutral) {
      overall = "negative";
    } else {
      overall = "neutral";
    }

    meeting.overallSentiment = {
      positive: avgPositive,
      negative: avgNegative,
      neutral: avgNeutral,
      overall,
    };
  }
}

export const sentimentAnalysisService = new SentimentAnalysisService();
