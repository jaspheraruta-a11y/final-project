import { useEffect } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { CheckCircle2, AlertTriangle, X } from "lucide-react"

export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(onClose, 3200)
    return () => clearTimeout(timer)
  }, [toast, onClose])

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.98 }}
          className={`fixed right-6 bottom-6 z-50 w-[320px] rounded-xl border shadow-2xl backdrop-blur-md p-4 flex gap-3 ${
            toast.type === 'success'
              ? 'bg-green-500/15 border-green-400/40 text-green-50'
              : 'bg-red-500/15 border-red-400/40 text-red-50'
          }`}
        >
          <div className="mt-0.5">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
          </div>
          <div className="flex-1 text-sm leading-relaxed">
            <p className="font-semibold">
              {toast.type === 'success' ? 'Success' : 'Something went wrong'}
            </p>
            <p className="text-white/80">{toast.message}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
