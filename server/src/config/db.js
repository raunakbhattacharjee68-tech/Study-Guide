import mongoose from 'mongoose'

let isConnected = false

export async function connectDB() {
  if (isConnected) return mongoose.connection

  const uri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/studyguide'
  await mongoose.connect(uri)
  isConnected = true
  return mongoose.connection
}

export async function disconnectDB() {
  if (!isConnected) return
  await mongoose.disconnect()
  isConnected = false
}
