import mongoose from 'mongoose'

let isConnected = false

export const connectMongoDB = async () => {
  if (isConnected) {
    console.log('MongoDB already connected')
    return
  }

  try {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/studyguide'
    await mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    })

    isConnected = true
    console.log('✅ MongoDB connected')

    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err)
      isConnected = false
    })

    mongoose.connection.on('disconnected', () => {
      console.log('MongoDB disconnected')
      isConnected = false
    })
  } catch (error) {
    console.error('MongoDB connection failed:', error)
    throw error
  }
}

export const disconnectMongoDB = async () => {
  if (isConnected) {
    await mongoose.disconnect()
    isConnected = false
    console.log('MongoDB disconnected')
  }
}