import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { googleLoginSchema, loginSchema, registerSchema } from '../validators/authValidator.js'
import { getMe, googleLogin, login, refreshToken, register } from '../controllers/authController.js'

const router = Router()

router.post('/register', validate(registerSchema), register)
router.post('/login', validate(loginSchema), login)
router.post('/google', validate(googleLoginSchema), googleLogin)
router.get('/me', authMiddleware, getMe)
router.post('/refresh', authMiddleware, refreshToken)

export default router
