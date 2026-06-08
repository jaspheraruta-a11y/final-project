import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  ClipboardList,
  FileSearch,
  MapPinned,
  ShieldCheck,
  Users,
} from 'lucide-react'
import HelpChatWidget from './HelpChatWidget.jsx'

const highlights = [
  {
    title: 'Fast incident reporting',
    description: 'Residents can submit reports with location details, category, evidence files, and clear descriptions in one guided flow.',
    icon: ClipboardList,
  },
  {
    title: 'Transparent status tracking',
    description: 'Each report moves through pending, in review, and resolved states so users always know what is happening.',
    icon: BellRing,
  },
  {
    title: 'Admin oversight',
    description: 'Administrators can review submissions, assign priority, update outcomes, and manage the incident history in one dashboard.',
    icon: ShieldCheck,
  },
]

const features = [
  'Resident registration with account verification',
  'Role-based access for residents and administrators',
  'Incident forms with attachments and location support',
  'Search, filtering, and status management tools',
  'Supabase-backed authentication, storage, and database security',
  'Responsive interface for desktop and mobile use',
]

const audience = [
  {
    title: 'For residents',
    points: 'Create an account, report concerns quickly, upload proof, and follow the progress of every submission.',
    icon: Users,
  },
  {
    title: 'For barangay staff',
    points: 'Centralize incoming incidents, prioritize urgent cases, review updates, and respond with clearer accountability.',
    icon: FileSearch,
  },
  {
    title: 'For the community',
    points: 'Support a more organized, transparent, and traceable incident response process for local public service.',
    icon: MapPinned,
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen px-4 py-6 md:px-8 md:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-7xl flex-col">
        <header className="sticky top-3 z-20 w-full max-w-md self-start rounded-[28px] border border-white/8 bg-[rgba(12,17,26,0.88)] px-5 py-4 backdrop-blur-xl md:static md:max-w-none md:self-auto md:bg-black/10">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
                <img
                  src="/barangay-logo.png"
                  alt="Barangay Sugod Incident Report System"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-red-200/80">Valencia City, Bukidnon</p>
                <h1 className="text-xl font-bold leading-tight text-white md:text-2xl">Barangay Sugod Incident Report System</h1>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to="/login" className="btn-secondary">
                Sign in
              </Link>
              <Link to="/register" className="btn-primary inline-flex items-center gap-2">
                Create account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 py-8 md:py-10">
          <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="card overflow-hidden p-8 md:p-10">
              <div className="max-w-3xl">
                <p className="mb-3 text-sm uppercase tracking-[0.28em] text-red-200/75">Project overview</p>
                <h2 className="text-4xl font-black leading-tight text-white md:text-6xl">
                  A clearer way to report, monitor, and manage barangay incidents.
                </h2>
                <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
                  Barangay Sugod Incident Report System is a web-based platform designed to help residents of
                  Valencia City, Bukidnon submit incident reports and help administrators review, prioritize, and
                  resolve them through one secure and organized workflow.
                </p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Link to="/register" className="btn-primary inline-flex items-center gap-2">
                    Get started
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/login" className="btn-secondary">
                    I already have an account
                  </Link>
                </div>
              </div>

              <div className="mt-10 grid gap-4 md:grid-cols-3">
                {highlights.map(({ title, description, icon: Icon }) => (
                  <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl border border-red-300/20 bg-red-400/10 text-red-200">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-white">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{description}</p>
                  </article>
                ))}
              </div>
            </div>

            <aside className="space-y-6">
              <section className="card p-6 md:p-7">
                <p className="text-sm uppercase tracking-[0.2em] text-slate-400">About this project</p>
                <p className="mt-4 text-sm leading-7 text-slate-300">
                  This system was built to replace scattered and manual incident handling with a digital process that is
                  easier to access, easier to track, and easier to manage.
                </p>
                <div className="mt-6 grid gap-3">
                  {features.map(feature => (
                    <div
                      key={feature}
                      className="rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3 text-sm text-slate-200"
                    >
                      {feature}
                    </div>
                  ))}
                </div>
              </section>

              <section className="card p-6 md:p-7">
                <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Who it helps</p>
                <div className="mt-5 space-y-4">
                  {audience.map(({ title, points, icon: Icon }) => (
                    <article key={title} className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-red-200">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-white">{title}</h3>
                          <p className="mt-1 text-sm leading-6 text-slate-300">{points}</p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </aside>
          </section>

        </main>
      </div>
      <HelpChatWidget variant="landing" />
    </div>
  )
}
