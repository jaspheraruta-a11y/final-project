import { ShieldCheck, AlertCircle } from "lucide-react"

export default function PrivacyConsentSection({ register, errors }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 p-4 rounded-xl bg-white/5 border border-white/10">
        <div className="h-10 w-10 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-center">
          <ShieldCheck className="h-5 w-5 text-red-300" />
        </div>
        <div className="space-y-1">
          <p className="text-sm text-white font-semibold">Privacy notice</p>
          <p className="text-sm text-gray-300 leading-relaxed">
            We collect your personal information to verify residency, create your account, and support incident reporting within the barangay.
            Your information will be handled securely and used only for legitimate barangay service purposes.
          </p>
        </div>
      </div>

      <label className="flex items-start gap-3 text-sm text-gray-200 cursor-pointer">
        <input type="checkbox" className="mt-1.5 accent-red-500" {...register('agreeToTerms')} />
        <span>I confirm that the information provided is accurate and that I agree to the barangay&apos;s terms of service.</span>
      </label>
      {errors.agreeToTerms && (
        <p className="text-xs text-red-300 flex items-center gap-1">
          <AlertCircle className="h-4 w-4" />
          {errors.agreeToTerms.message}
        </p>
      )}

      <label className="flex items-start gap-3 text-sm text-gray-200 cursor-pointer">
        <input type="checkbox" className="mt-1.5 accent-red-500" {...register('acknowledgePrivacyPolicy')} />
        <span>I acknowledge the privacy policy and consent to the secure processing of my personal data for barangay services.</span>
      </label>
      {errors.acknowledgePrivacyPolicy && (
        <p className="text-xs text-red-300 flex items-center gap-1">
          <AlertCircle className="h-4 w-4" />
          {errors.acknowledgePrivacyPolicy.message}
        </p>
      )}
    </div>
  )
}
