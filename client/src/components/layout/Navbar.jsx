export default function Navbar({ title = 'Study Guide', user, onLogout }) {
  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
      <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
      <div className="flex items-center gap-3 text-sm text-slate-600">
        {user?.name && <span>{user.name}</span>}
        {onLogout && (
          <button type="button" onClick={onLogout} className="rounded-md px-2 py-1 hover:bg-slate-100">
            Log out
          </button>
        )}
      </div>
    </header>
  )
}
