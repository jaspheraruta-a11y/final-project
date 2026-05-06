import { motion } from "framer-motion"
import { AlertCircle } from "lucide-react"

export default function InputField({
  label,
  name,
  register,
  required,
  error,
  icon: Icon,
  helperText,
  className = '',
  ...rest
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`space-y-1.5 ${className}`}
    >
      <label htmlFor={name} className="label text-sm text-gray-300">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <div className="relative group focus-within:-translate-y-[0.5px] transition-transform duration-150">
        {Icon && (
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center justify-center text-gray-500 transition-colors duration-150 group-focus-within:text-red-200">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <input
          id={name}
          name={name}
          aria-invalid={!!error}
          aria-describedby={error ? `${name}-error` : undefined}
          className={`input-field ${Icon ? 'pr-11' : ''} ${
            error ? 'border-red-500/60 focus:ring-2 focus:ring-red-500/40' : ''
          }`}
          {...register(name)}
          {...rest}
        />
      </div>
      {helperText && !error && (
        <p className="text-xs text-gray-400 leading-snug">{helperText}</p>
      )}
      {error && (
        <div
          id={`${name}-error`}
          className="text-xs text-red-300 flex items-center gap-1"
        >
          <AlertCircle className="h-4 w-4" />
          <span>{error.message}</span>
        </div>
      )}
    </motion.div>
  )
}

