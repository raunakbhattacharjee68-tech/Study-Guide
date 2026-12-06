import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import api from '../../services/api'
import {
  BookOpen,
  Trophy,
  Upload,
  TrendingUp,
  Clock,
  Target,
  ExternalLink,
  Plus,
  ArrowRight,
} from 'lucide-react'
import clsx from 'clsx'

const statCards = [
  { name: 'Courses', icon: BookOpen, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/30' },
  { name: 'Study Sessions', icon: Clock, color: 'text-green-500', bg: 'bg-green-50 dark:bg-green-900/30' },
  { name: 'Quizzes Taken', icon: Trophy, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/30' },
  { name: 'Avg. Mastery', icon: TrendingUp, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-900/30' },
]

const quickActions = [
  { name: 'Start Studying', href: '/study-room', icon: BookOpen, description: 'Enter the Study Room' },
  { name: 'Take a Quiz', href: '/quiz-arena', icon: Trophy, description: 'Test your knowledge' },
  { name: 'Upload Notes', href: '/ingestion', icon: Upload, description: 'Add study materials' },
]

export default function Dashboard() {
  const { user } = useAuth()
  const [stats, setStats] = useState({
    courses: 0,
    sessions: 0,
    quizzes: 0,
    avgMastery: 0,
  })
  const [recentCourses, setRecentCourses] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchDashboardData()
  }, [])

  const fetchDashboardData = async () => {
    try {
      const [coursesRes, sessionsRes, quizzesRes] = await Promise.all([
        api.get('/courses'),
        api.get('/sessions?limit=5'),
        api.get('/quizzes?limit=5'),
      ])

      const courses = coursesRes.data.courses || []
      const sessions = sessionsRes.data.sessions || []
      const quizzes = quizzesRes.data.quizzes || []

      // Calculate average mastery
      let totalMastery = 0
      let masteryCount = 0
      for (const course of courses) {
        if (course.stats?.averageMastery) {
          totalMastery += course.stats.averageMastery
          masteryCount++
        }
      }

      setStats({
        courses: courses.length,
        sessions: sessions.length,
        quizzes: quizzes.length,
        avgMastery: masteryCount > 0 ? Math.round(totalMastery / masteryCount * 100) : 0,
      })

      setRecentCourses(courses.slice(0, 4))
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900 dark:text-white">
            Welcome back, {user?.name?.split(' ')[0] || 'Student'}!
          </h1>
          <p className="text-secondary-600 dark:text-secondary-400 mt-1">
            Here's your exam preparation overview
          </p>
        </div>
        <Link
          to="/ingestion"
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Course
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Courses', value: stats.courses, icon: BookOpen, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/30' },
          { label: 'Sessions', value: stats.sessions, icon: Clock, color: 'text-green-500', bg: 'bg-green-50 dark:bg-green-900/30' },
          { label: 'Quizzes', value: stats.quizzes, icon: Trophy, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/30' },
          { label: 'Avg. Mastery', value: `${stats.avgMastery}%`, icon: TrendingUp, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-900/30' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white dark:bg-secondary-800 rounded-xl border border-secondary-200 dark:border-secondary-700 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-secondary-500 dark:text-secondary-400">{stat.label}</p>
                <p className="text-2xl font-bold text-secondary-900 dark:text-white mt-1">{stat.value}</p>
              </div>
              <div className={clsx('p-3 rounded-lg', stat.bg)}>
                <stat.icon className={clsx('w-6 h-6', stat.color)} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {quickActions.map((action) => (
          <Link
            key={action.name}
            to={action.href}
            className="bg-white dark:bg-secondary-800 rounded-xl border border-secondary-200 dark:border-secondary-700 p-5 hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="p-2 bg-primary-50 dark:bg-primary-900/30 rounded-lg">
                  <action.icon className="w-6 h-6 text-primary-500" />
                </div>
                <h3 className="mt-3 font-semibold text-secondary-900 dark:text-white">{action.name}</h3>
                <p className="mt-1 text-sm text-secondary-500 dark:text-secondary-400">{action.description}</p>
              </div>
              <ExternalLink className="w-5 h-5 text-secondary-400" />
            </div>
          </Link>
        ))}
      </div>

      {/* Recent courses */}
      {recentCourses.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-secondary-900 dark:text-white">Recent Courses</h2>
            <Link to="/dashboard" className="text-sm text-primary-500 hover:text-primary-600 flex items-center gap-1">
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentCourses.map((course) => (
              <Link
                key={course._id}
                to={`/study-room?courseId=${course._id}`}
                className="bg-white dark:bg-secondary-800 rounded-xl border border-secondary-200 dark:border-secondary-700 p-5 hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="p-2 bg-primary-50 dark:bg-primary-900/30 rounded-lg">
                    <BookOpen className="w-5 h-5 text-primary-500" />
                  </div>
                </div>
                <h3 className="font-semibold text-secondary-900 dark:text-white truncate">{course.name}</h3>
                <p className="text-sm text-secondary-500 dark:text-secondary-400 mt-1">{course.code}</p>
                <div className="mt-4 flex items-center justify-between text-xs text-secondary-500 dark:text-secondary-400">
                  <span>{course.stats?.documentCount || 0} docs</span>
                  <span>{course.stats?.quizCount || 0} quizzes</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Empty state */}
      {recentCourses.length === 0 && (
        <div className="text-center py-12 bg-white dark:bg-secondary-800 rounded-xl border border-secondary-200 dark:border-secondary-700">
          <BookOpen className="w-16 h-16 text-secondary-300 dark:text-secondary-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-secondary-900 dark:text-white">No courses yet</h3>
          <p className="text-secondary-500 dark:text-secondary-400 mt-2">Add your first course to start preparing for exams</p>
          <Link
            to="/ingestion"
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Course
          </Link>
        </div>
      )}
    </div>
  )
}