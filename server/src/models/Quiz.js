import mongoose from 'mongoose'

const questionSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  type: {
    type: String,
    enum: ['mcq', 'true_false', 'short_answer', 'numerical', 'proof', 'code'],
    required: true,
  },
  question: { type: String, required: true },
  options: [{ type: String }], // For MCQ
  correctAnswer: { type: mongoose.Schema.Types.Mixed, required: true },
  explanation: { type: String },
  citation: {
    documentId: String,
    pageNumber: Number,
    section: String,
    quote: String,
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'medium',
  },
  topicIds: [{ type: String }],
  source: {
    type: String,
    enum: ['pyq', 'generated', 'manual'],
    default: 'generated',
  },
  pyqYear: { type: Number },
  pyqExam: { type: String },
}, { _id: false })

const resultSchema = new mongoose.Schema({
  questionId: { type: String, required: true },
  userAnswer: { type: mongoose.Schema.Types.Mixed },
  isCorrect: { type: Boolean, required: true },
  correctAnswer: { type: mongoose.Schema.Types.Mixed },
  explanation: { type: String },
  citation: {
    documentId: String,
    pageNumber: Number,
    section: String,
    quote: String,
  },
  timeSpent: { type: Number }, // seconds
}, { _id: false })

const quizSchema = new mongoose.Schema({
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
  topicIds: [{ type: String }],
  title: { type: String },
  description: { type: String },
  questions: [questionSchema],
  questionCount: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['generating', 'ready', 'in_progress', 'completed', 'expired'],
    default: 'generating',
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard', 'mixed'],
    default: 'mixed',
  },
  source: {
    type: String,
    enum: ['pyq', 'generated', 'mixed'],
    default: 'mixed',
  },
  timeLimit: { type: Number }, // minutes
  startedAt: { type: Date },
  completedAt: { type: Date },
  results: [resultSchema],
  score: { type: Number, min: 0, max: 1 },
  // Mastery impact
  masteryUpdates: [{
    topicId: String,
    previousScore: Number,
    newScore: Number,
    delta: Number,
  }],
}, {
  timestamps: true,
})

// Indexes
quizSchema.index({ userId: 1, courseId: 1, createdAt: -1 })
quizSchema.index({ userId: 1, status: 1 })
quizSchema.index({ courseId: 1, status: 1 })

export const Quiz = mongoose.model('Quiz', quizSchema)