import { Link } from "react-router-dom"
import { ShieldCheck, PhoneCall, CheckCircle2, LockKeyhole, Fingerprint } from "lucide-react"
import MultiStepForm from "./components/registration/MultiStepForm.jsx"
import HelpChatWidget from "./HelpChatWidget.jsx"

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-6xl space-y-8 animate-fade-in-up">
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden">
              <img
                src="/barangay-logo.png"
                alt="Barangay Sugod Incident Report System"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-gray-400">Valencia City, Bukidnon</p>
              <h1 className="text-2xl md:text-3xl font-bold text-white">Barangay Sugod Incident Report System</h1>
              <p className="text-gray-300 text-sm">Resident registration</p>
              <p className="text-gray-400 text-sm">Secure onboarding for residents. Takes about 3-5 minutes.</p>
            </div>
          </div>
          <Link
            to="/"
            className="btn-secondary inline-flex items-center gap-2 self-start md:self-auto"
          >
            <ShieldCheck className="h-4 w-4" />
            Back to overview
          </Link>
        </header>

        <div className="text-sm text-gray-400">
          Already registered?{' '}
          <Link to="/login" className="text-red-200 hover:text-white transition-colors">
            Sign in here
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FeaturePill icon={CheckCircle2} title="Verified identity" caption="Admins review every submission" />
          <FeaturePill icon={LockKeyhole} title="Secure by default" caption="Encrypted in transit & storage" />
          <FeaturePill icon={Fingerprint} title="One form, no repeats" caption="Re-usable profile for future requests" />
        </div>

        <MultiStepForm />

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-sm text-gray-400">
          <div className="flex items-center gap-2">
            <PhoneCall className="h-4 w-4" />
            Need help? Visit the barangay helpdesk or call (02) 1234 5678.
          </div>
          <p className="text-xs text-gray-500">Your data is encrypted in transit and stored securely for verification.</p>
        </div>
      </div>
      <HelpChatWidget variant="register" />
    </div>
  )
}

function FeaturePill({ icon: Icon, title, caption }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
      <div className="h-10 w-10 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center text-red-200">
        <Icon className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <p className="text-sm text-white font-semibold">{title}</p>
        <p className="text-xs text-gray-400">{caption}</p>
      </div>
    </div>
  )
}
