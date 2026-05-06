import { motion } from "framer-motion"

export default function ProgressIndicator({ steps, currentStep }) {
  const progress = (currentStep / (steps.length - 1)) * 100

  return (
    <div className="mb-6">
      <div className="flex justify-between items-center text-xs text-gray-400 mb-2">
        <span>Step {currentStep + 1} of {steps.length}</span>
        <span className="text-gray-200 font-semibold">{steps[currentStep].title}</span>
      </div>
      <div className="h-2 rounded-full bg-white/5 overflow-hidden relative">
        <motion.div
          className="h-full bg-gradient-to-r from-red-500 via-pink-500 to-orange-400"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
        />
      </div>
      <div className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-3">
        {steps.map((step, idx) => {
          const isActive = idx === currentStep
          const isDone = idx < currentStep
          const Icon = step.icon
          return (
            <div
              key={step.id}
              className={`rounded-xl border px-3 py-3 flex items-center gap-2 text-sm transition-all ${
                isActive
                  ? 'border-red-400/60 bg-red-500/10 text-white'
                  : isDone
                  ? 'border-green-400/40 bg-green-500/5 text-green-100'
                  : 'border-white/10 bg-white/5 text-gray-300'
              }`}
            >
              <div className={`h-9 w-9 rounded-lg flex items-center justify-center border ${
                isActive
                  ? 'border-red-400/60 bg-red-500/20'
                  : isDone
                  ? 'border-green-400/50 bg-green-500/10'
                  : 'border-white/10 bg-white/5'
              }`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <p className="font-semibold text-xs">{step.title}</p>
                <p className="text-[11px] text-gray-400">{step.caption}</p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
