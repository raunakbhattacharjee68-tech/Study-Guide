import mongoose from 'mongoose'

const messageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ['user', 'assistant', 'system'],
    required: true,
  },
  content: { type: String, required: true },
  agent: {
    type: String,
    enum: ['tutor', 'skeptic', 'quizmaster', 'summarizer', 'researcher', 'verifier', 'pyq_ranker'],
  },
  citations: [{
    documentId: String,
    pageNumber: Number,
    section: String,
    quote: String,
    score: Number,
  }],
  metadata: { type: mongoose.Schema.Types.Mixed },
  timestamp: { type: Date, default: Date.now },
}, { _id: false })

const contextSchema = new mongoose.Schema({
  currentTopic: { type: String },
  topicIds: [{ type: String }],
  documentIds: [{ type: String }],
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz' },
  messages: [messageSchema],
  quizState: { type: mongoose.Schema.Types.Mixed },
  activeAgent: { type: String },
}, { _id: false })

const sessionSchema = new mongoose.Schema({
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
  mode: {
    type: String,
    enum: ['study_room', 'quiz_arena'],
    required: true,
  },
  title: { type: String },
  status: {
    type: String,
    enum: ['active', 'paused', 'completed', 'abandoned'],
    default: 'active',
  },
  context: { type: contextSchema, default: {} },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date },
  duration: { type: Number }, // seconds
  // Summary generated on wrap-up
  summary: {
    cheatSheet: { type: String },
    flashcards: [{ front: String, back: String }],
    comparisonTables: [{ title: String, content: String }],
    keyTakeaways: [String],
    generatedAt: { type: Date },
  },
}, {
  timestamps: true,
})

// Indexes
sessionSchema.index({ userId: 1, courseId: 1, startedAt: -1 })
sessionSchema.index({ userId: 1, status: 1 })
sessionSchema.index({ courseId: 1, mode: 1 })

export const Session = mongoose.model('Session', sessionSchema)