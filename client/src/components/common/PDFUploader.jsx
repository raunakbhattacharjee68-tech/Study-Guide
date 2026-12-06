export default function PDFUploader({ label = 'Upload PDF', accept = 'application/pdf', onFile }) {
  return (
    <label className="flex cursor-pointer flex-col items-start gap-1 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50">
      <span className="font-medium">{label}</span>
      <span className="text-xs text-slate-500">PDF only</span>
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile?.(file)
          event.target.value = ''
        }}
      />
    </label>
  )
}
