import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { courseApi } from '../api/gatewayClient'

const CourseContext = createContext(null)

export function CourseProvider({ children }) {
  const [courses, setCourses] = useState([])
  const [activeCourse, setActiveCourse] = useState(null)
  const [loading, setLoading] = useState(false)

  const refreshCourses = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await courseApi.list()
      const list = data.courses || data || []
      setCourses(list)
      setActiveCourse((current) => current || list[0] || null)
    } finally {
      setLoading(false)
    }
  }, [])

  const value = useMemo(
    () => ({ courses, activeCourse, setActiveCourse, loading, refreshCourses }),
    [courses, activeCourse, loading, refreshCourses],
  )

  return <CourseContext.Provider value={value}>{children}</CourseContext.Provider>
}

export function useCourse() {
  const context = useContext(CourseContext)
  if (!context) {
    throw new Error('useCourse must be used within a CourseProvider')
  }
  return context
}
