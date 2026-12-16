import mongoose from 'mongoose'

const summarySchema = new mongoose.Schema({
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
  title: {
    type: String,
    required: true,
    trim: true,
  },
  mode: {
    type: String,
    enum: ['summary', 'formulas'],
    required: true,
  },
  documentIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
  }],
  documentNames: [{
    type: String,
  }],
  content: {
    type: String,
    required: true,
  },
  chunkCount: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
})

summarySchema.index({ userId: 1, courseId: 1, createdAt: -1 })

export const Summary = mongoose.model('Summary', summarySchema)
