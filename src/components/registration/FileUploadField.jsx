import { Controller } from "react-hook-form"
import { UploadCloud, FileText, X, AlertCircle } from "lucide-react"

export default function FileUploadField({
  control,
  name,
  label,
  accept,
  maxSizeMB = 5,
  required,
  error,
  helperText,
  optionalLabel,
  icon: Icon = UploadCloud,
}) {
  return (
    <div className="space-y-1.5">
      <label className="label text-sm text-gray-300">
        {label} {required && <span className="text-red-400">*</span>}
        {optionalLabel && <span className="ml-2 text-xs text-gray-500">{optionalLabel}</span>}
      </label>
      <Controller
        name={name}
        control={control}
        render={({ field: { onChange, value, ref } }) => {
          const file = value?.[0]
          return (
            <div className={`rounded-xl border ${error ? 'border-red-500/60 bg-red-500/5' : 'border-white/10 bg-black/20'} p-4 transition-colors duration-200`}>
              <label className="flex flex-col gap-3 cursor-pointer" htmlFor={`${name}-input`}>
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-200">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-white font-medium">Drop or choose a file</p>
                    <p className="text-xs text-gray-400">PDF, JPG, JPEG, PNG · Max {maxSizeMB}MB</p>
                  </div>
                  <div className="text-xs text-gray-400">Browse</div>
                </div>
                <input
                  id={`${name}-input`}
                  type="file"
                  accept={accept}
                  className="hidden"
                  ref={ref}
                  onChange={(e) => onChange(e.target.files)}
                />
              </label>
              {file && (
                <div className="mt-3 flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm text-gray-200">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    <div>
                      <p className="font-medium leading-tight">{file.name}</p>
                      <p className="text-xs text-gray-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="text-gray-400 hover:text-red-400"
                    onClick={() => onChange(undefined)}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {helperText && !error && (
                <p className="text-xs text-gray-400 mt-2">{helperText}</p>
              )}
              {error && (
                <div className="text-xs text-red-300 flex items-center gap-1 mt-2">
                  <AlertCircle className="h-4 w-4" />
                  <span>{error.message}</span>
                </div>
              )}
            </div>
          )
        }}
      />
    </div>
  )
}

