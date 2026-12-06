import { NavLink } from 'react-router-dom'

const links = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/study-room', label: 'Study Room' },
  { to: '/quiz-arena', label: 'Quiz Arena' },
]

export default function Sidebar() {
  return (
    <aside className="flex w-56 flex-col gap-1 border-r border-slate-200 bg-slate-50 p-3">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          className={({ isActive }) =>
            `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white'}`
          }
        >
          {link.label}
        </NavLink>
      ))}
    </aside>
  )
}
