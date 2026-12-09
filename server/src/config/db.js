import mongoose from 'mongoose'

let isConnected = false

export async function connectDB() {
  if (isConnected) return mongoose.connection

  const uri = process.env.MONGO_URI || process.env.MONGODB_URI
  if (!uri) {
    throw new Error('MONGODB_URI is required. Set it to a reachable MongoDB Atlas connection string.')
  }

  await mongoose.connect(uri)
  isConnected = true
  return mongoose.connection
}

export async function disconnectDB() {
  if (!isConnected) return
  await mongoose.disconnect()
  isConnected = false
}
