import { useState } from "react"
import { Eye, EyeOff, AlertCircle } from "lucide-react"

export default function PasswordField({
  label,
  name,
  register,
  error,
  strength,
  helperText,
  className = '',
  ...rest
}) {
  const [show, setShow] = useState(false)

  return (
    <div className={`space-y-1.5 ${className}`}>
      <label htmlFor={name} className="label text-sm text-gray-300">
        {label} <span className="text-red-400">*</span>
      </label>
      <div className="relative group focus-within:-translate-y-[0.5px] transition-transform duration-150">
        <input
          id={name}
          type={show ? 'text' : 'password'}
          className={`input-field pr-11 ${
            error ? 'border-red-500/60 focus:ring-2 focus:ring-red-500/40' : ''
          }`}
          aria-invalid={!!error}
          aria-describedby={error ? `${name}-error` : undefined}
          {...register(name)}
          {...rest}
        />
        <button
          type="button"
          aria-label={show ? 'Hide password' : 'Show password'}
          onClick={() => setShow((prev) => !prev)}
          className="absolute inset-y-0 right-4 flex items-center text-gray-400 hover:text-white"
        >
          {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
      {helperText && !error && (
        <p className="text-xs text-gray-400 leading-snug">{helperText}</p>
      )}
      {strength && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>Password strength</span>
            <span className={`font-medium ${strength.color}`}>{strength.label}</span>
          </div>
          <div className="h-2 rounded-full bg-gray-800 overflow-hidden">
            <div
              className={`h-full ${strength.barColor}`}
              style={{ width: `${strength.percent}%` }}
            />
          </div>
        </div>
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
    </div>
  )
}
