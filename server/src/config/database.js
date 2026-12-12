import mongoose from 'mongoose'

let isConnected = false
let listenersRegistered = false

export const connectMongoDB = async () => {
  if (isConnected) {
    console.log('MongoDB already connected')
    return
  }

  const uri = process.env.MONGODB_URI
  if (!uri) {
    throw new Error('MONGODB_URI is required. Set it to a reachable MongoDB Atlas connection string.')
  }

  try {
    await mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    })

    isConnected = true
    console.log('✅ MongoDB connected')

    if (!listenersRegistered) {
      listenersRegistered = true
      mongoose.connection.on('error', (err) => {
        console.error('MongoDB connection error:', err)
        isConnected = false
      })

      mongoose.connection.on('disconnected', () => {
        console.log('MongoDB disconnected')
        isConnected = false
      })
    }
  } catch (error) {
    throw new Error(
      'MongoDB connection failed. Check MONGODB_URI and make sure the database is reachable.',
      { cause: error },
    )
  }
}

export const disconnectMongoDB = async () => {
  if (isConnected) {
    await mongoose.disconnect()
    isConnected = false
    console.log('MongoDB disconnected')
  }
}