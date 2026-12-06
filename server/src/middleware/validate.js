export const validate = (schema) => (req, res, next) => {
  try {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    })

    if (!result.success) {
      const errors = result.error.flatten()
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.fieldErrors,
      })
    }

    req.body = result.data.body
    req.query = result.data.query
    req.params = result.data.params
    next()
  } catch (error) {
    next(error)
  }
}