import multer from 'multer'
import os from 'os'
import path from 'path'

const storage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (_req, file, cb) => {
    const safeName = path.basename(file.originalname).replace(/[^\w.\-]+/g, '_')
    cb(null, `${Date.now()}-${safeName}`)
  },
})

function pdfOnly(_req, file, cb) {
  const isPdf = file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')
  if (!isPdf) {
    cb(new Error('Only PDF uploads are allowed'))
    return
  }
  cb(null, true)
}

export const uploadPdf = multer({
  storage,
  fileFilter: pdfOnly,
  limits: { fileSize: 50 * 1024 * 1024 },
}).single('file')
