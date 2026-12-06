import mongoose from 'mongoose'

const masterySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
  },
  topicId: {
    type: String,
    required: true,
  },
  topicName: {
    type: String,
    required: true,
  },
  score: {
    type: Number,
    required: true,
    min: 0,
    max: 1,
    default: 0,
  },
  confidence: {
    type: Number,
    min: 0,
    max: 1,
    default: 0.5,
  },
  // Practice tracking
  totalAttempts: { type: Number, default: 0 },
  correctAttempts: { type: Number, default: 0 },
  lastPracticedAt: { type: Date },
  // Weakness tracking
  weaknessTags: [{ type: String }],
  // Prerequisites
  prerequisiteTopics: [{ type: String }],
  // Spaced repetition
  nextReviewAt: { type: Date },
  reviewInterval: { type: Number, default: 1 }, // days
  easeFactor: { type: Number, default: 2.5 },
  // History
  history: [{
    score: Number,
    timestamp: { type: Date, default: Date.now },
    source: { type: String, enum: ['quiz', 'session', 'manual'] },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz' },
  }],
}, {
  timestamps: true,
})

// Compound unique index
masterySchema.index({ userId: 1, courseId: 1, topicId: 1 }, { unique: true })
masterySchema.index({ userId: 1, courseId: 1, score: 1 })
masterySchema.index({ userId: 1, nextReviewAt: 1 })

export const Mastery = mongoose.model('Mastery', masterySchema)