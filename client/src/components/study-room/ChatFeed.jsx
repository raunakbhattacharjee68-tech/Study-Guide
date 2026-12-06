export default function ChatFeed({ messages = [] }) {
  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      {messages.length === 0 && (
        <p className="text-sm text-slate-500">Ask a question about your notes to start the study room.</p>
      )}
      {messages.map((message) => (
        <article
          key={message.id}
          className={`max-w-3xl rounded-lg px-3 py-2 text-sm ${message.role === 'user' ? 'ml-auto bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'}`}
        >
          {message.content}
        </article>
      ))}
    </div>
  )
}
