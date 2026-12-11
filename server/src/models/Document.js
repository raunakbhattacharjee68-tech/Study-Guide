import mongoose from 'mongoose'

const documentSchema = new mongoose.Schema({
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
  type: {
    type: String,
    enum: ['notes', 'pyq', 'syllabus', 'reference'],
    required: true,
    default: 'notes',
  },
  originalName: {
    type: String,
    required: true,
  },
  mimeType: {
    type: String,
    required: true,
  },
  size: {
    type: Number,
    required: true,
  },
  fileHash: {
    type: String,
    default: null,
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  // Processing metadata
  pageCount: { type: Number, default: 0 },
  chunkCount: { type: Number, default: 0 },
  vectorIds: [{ type: String }], // Qdrant point IDs
  error: { type: String, default: null },
  // Content metadata
  metadata: {
    title: String,
    author: String,
    subject: String,
    keywords: [String],
    language: { type: String, default: 'en' },
  },
}, {
  timestamps: true,
})

// Indexes
documentSchema.index({ userId: 1, courseId: 1, createdAt: -1 })
documentSchema.index({ userId: 1, type: 1 })
documentSchema.index({ status: 1 })
documentSchema.index(
  { userId: 1, courseId: 1, type: 1, fileHash: 1 },
  {
    unique: true,
    partialFilterExpression: { fileHash: { $type: 'string' } },
  }
)

export const Document = mongoose.model('Document', documentSchema)