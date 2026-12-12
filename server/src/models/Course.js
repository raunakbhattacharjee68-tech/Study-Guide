import mongoose from 'mongoose'

const syllabusTopicSchema = new mongoose.Schema({
  topic: { type: String, required: true },
  subtopics: [{ type: String }],
  weight: { type: Number, min: 0, max: 100, default: 0 },
  order: { type: Number, default: 0 },
}, { _id: false })

const courseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
  },
  code: {
    type: String,
    trim: true,
    maxlength: 20,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  syllabusText: {
    type: String,
    trim: true,
    default: '',
    maxlength: 50000,
  },
  syllabus: [syllabusTopicSchema],
  isActive: {
    type: Boolean,
    default: true,
  },
  settings: {
    autoGenerateQuizzes: { type: Boolean, default: true },
    masteryThreshold: { type: Number, default: 0.7 },
    spacedRepetition: { type: Boolean, default: true },
  },
  stats: {
    documentCount: { type: Number, default: 0 },
    quizCount: { type: Number, default: 0 },
    averageMastery: { type: Number, default: 0 },
    lastStudiedAt: Date,
  },
}, {
  timestamps: true,
})

// Indexes
courseSchema.index({ userId: 1, createdAt: -1 })
courseSchema.index(
  { userId: 1, code: 1 },
  {
    unique: true,
    partialFilterExpression: { code: { $type: 'string', $ne: '' } },
  }
)

export const Course = mongoose.model('Course', courseSchema)