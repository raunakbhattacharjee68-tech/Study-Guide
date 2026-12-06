import mongoose from 'mongoose'

const graphNodeSchema = new mongoose.Schema({
  topicId: { type: String, required: true },
  topicName: { type: String, required: true },
  weight: { type: Number, default: 1 }, // Exam importance weight
  difficulty: { type: Number, default: 0.5 }, // 0-1
  estimatedStudyTime: { type: Number }, // minutes
}, { _id: false })

const graphEdgeSchema = new mongoose.Schema({
  from: { type: String, required: true }, // prerequisite topicId
  to: { type: String, required: true }, // dependent topicId
  weight: { type: Number, default: 1 }, // Strength of dependency
  type: {
    type: String,
    enum: ['hard', 'soft', 'recommended'],
    default: 'hard',
  },
}, { _id: false })

const prerequisiteGraphSchema = new mongoose.Schema({
  courseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  nodes: [graphNodeSchema],
  edges: [graphEdgeSchema],
  // Computed weights
  topicWeights: { type: Map, of: Number }, // topicId -> computed priority weight
  // PYQ analysis
  pyqFrequency: { type: Map, of: Number }, // topicId -> frequency in past papers
  // Version for cache invalidation
  version: { type: Number, default: 1 },
  lastComputedAt: { type: Date },
}, {
  timestamps: true,
})

prerequisiteGraphSchema.index({ userId: 1, courseId: 1 }, { unique: true })

export const PrerequisiteGraph = mongoose.model('PrerequisiteGraph', prerequisiteGraphSchema)