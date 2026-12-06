import { useEffect, useState } from 'react'
import { courseApi, masteryApi } from '../api/gatewayClient'
import PrerequisiteGraphView from '../components/mastery/PrerequisiteGraphView'
import WeakSpotBadges from '../components/mastery/WeakSpotBadges'
import PYQPriorityBoard from '../components/quiz-arena/PYQPriorityBoard'

export default function DashboardPage() {
  const [courses, setCourses] = useState([])
  const [graph, setGraph] = useState({ nodes: [], edges: [] })
  const [weakSpots, setWeakSpots] = useState([])
  const [pyq, setPyq] = useState([])

  useEffect(() => {
    courseApi.list().then(({ data }) => setCourses(data.courses || data || [])).catch(() => {})
  }, [])

  async function openCourse(courseId) {
    const [graphRes, pyqRes] = await Promise.all([
      masteryApi.graph(courseId),
      masteryApi.pyqPriority(courseId),
    ])
    setGraph(graphRes.data.graph || graphRes.data)
    setWeakSpots(graphRes.data.weakSpots || [])
    setPyq(pyqRes.data.items || pyqRes.data || [])
  }

  return (
    <main className="space-y-6 p-6">
      <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
      <section>
        <h2 className="text-sm font-medium text-slate-700">Courses</h2>
        <ul className="mt-2 space-y-2">
          {courses.map((course) => (
            <li key={course._id || course.id}>
              <button type="button" onClick={() => openCourse(course._id || course.id)} className="text-sm text-slate-900 underline">
                {course.title || course.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <WeakSpotBadges topics={weakSpots} />
      <PrerequisiteGraphView nodes={graph.nodes} edges={graph.edges} />
      <PYQPriorityBoard items={pyq} />
    </main>
  )
}
