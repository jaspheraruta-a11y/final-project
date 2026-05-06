import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircleMore, Send, X } from 'lucide-react'

const VARIANT_CONFIG = {
  landing: {
    title: 'Project Help',
    subtitle: 'Ask about the system',
    welcome: 'Hello. I can explain the purpose of the system, who can use it, how reporting works, and where to start.',
    suggestions: [
      'What is the purpose of this system?',
      'Who can use this platform?',
      'How do I submit a report?',
      'Is my data secure here?',
    ],
  },
  register: {
    title: 'Registration Guide',
    subtitle: 'Help for new users',
    welcome: 'Hello. I can guide you through registration, explain the fields, and tell you which documents are accepted.',
    suggestions: [
      'What documents are accepted?',
      'Why do I need proof of residency?',
      'How long does registration take?',
      'Why can’t I continue?',
    ],
  },
}

function createBotMessage(text, cta = null) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sender: 'bot',
    text,
    cta,
  }
}

function normalize(text = '') {
  return text.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function getBotReply(variant, input) {
  const text = normalize(input)

  if (text.includes('purpose') || text.includes('what is this') || text.includes('unsa ni') || text.includes('system')) {
    return createBotMessage(
      'This system helps residents submit incident reports online and helps barangay staff review, prioritize, and respond to those reports in one organized workflow.',
      variant === 'landing' ? { label: 'Create account', to: '/register' } : null
    )
  }

  if (text.includes('who can use') || text.includes('kinsa') || text.includes('resident') || text.includes('admin')) {
    return createBotMessage('Residents can register, submit incident reports, and track updates. Barangay administrators can review reports, manage users, and update incident status.')
  }

  if (text.includes('submit') || text.includes('report') || text.includes('unsaon') || text.includes('how do i report')) {
    return createBotMessage(
      'To submit a report, sign in to your account, open the Submit Report page, fill in the incident details, choose the exact location on the map, and attach supporting evidence if available.',
      { label: 'Go to sign in', to: '/login' }
    )
  }

  if (text.includes('secure') || text.includes('privacy') || text.includes('safe') || text.includes('data')) {
    return createBotMessage('Your account and report details are stored digitally for verification and incident management. The system uses authenticated access, protected storage, and role-based pages for residents and admins.')
  }

  if (text.includes('document') || text.includes('proof') || text.includes('residency') || text.includes('requirements')) {
    return createBotMessage('Accepted proof of residency files include PDF, JPG, JPEG, PNG, WEBP, HEIC, and HEIF. Examples include a barangay certificate, certificate of residency, utility bill with address, or a valid ID with address.')
  }

  if (text.includes('why do i need proof') || text.includes('verification') || text.includes('verify')) {
    return createBotMessage('Proof of residency is required so barangay staff can confirm that the account belongs to a real resident before giving full access to incident reporting features.')
  }

  if (text.includes('how long') || text.includes('3-5 minutes') || text.includes('registration take')) {
    return createBotMessage('Registration usually takes around 3 to 5 minutes if your information and proof of residency file are ready.')
  }

  if (text.includes('cant continue') || text.includes('cannot continue') || text.includes('error') || text.includes('invalid')) {
    return createBotMessage('Please check the required fields first. Common blockers are missing proof of residency, invalid mobile number format, incomplete address details, or passwords that do not match the security rules.')
  }

  if (text.includes('status') || text.includes('pending') || text.includes('resolved') || text.includes('in review')) {
    return createBotMessage('Pending means the report was submitted. In Review means barangay staff are checking it. Resolved means the issue was reviewed and completed. Blocked means the report could not proceed because it lacked valid or verifiable information.')
  }

  if (text.includes('location') || text.includes('map') || text.includes('pin')) {
    return createBotMessage('When reporting an incident, you can click the map, use your current location, or paste coordinates so the system can pinpoint the exact area of the incident.')
  }

  if (text.includes('login') || text.includes('sign in')) {
    return createBotMessage(
      'If you already have an approved account, use the sign-in page to access your dashboard, submit reports, and review your previous incident posts.',
      { label: 'Open sign in', to: '/login' }
    )
  }

  return createBotMessage(
    variant === 'register'
      ? 'I can help with registration, accepted documents, password rules, and required fields. Try asking about proof of residency, account verification, or form errors.'
      : 'I can explain the system purpose, how reporting works, user roles, data privacy, and how to create an account.'
  )
}

function ChatMessage({ message }) {
  const isBot = message.sender === 'bot'

  return (
    <div className={`flex ${isBot ? 'justify-start' : 'justify-end'}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
        isBot
          ? 'border border-white/10 bg-white/[0.05] text-slate-200'
          : 'border border-[#C62828]/40 bg-[#C62828]/18 text-white'
      }`}>
        <p>{message.text}</p>
        {message.cta && (
          <Link
            to={message.cta.to}
            className="mt-3 inline-flex rounded-lg border border-white/15 bg-black/20 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black/35"
          >
            {message.cta.label}
          </Link>
        )}
      </div>
    </div>
  )
}

export default function HelpChatWidget({ variant = 'landing' }) {
  const config = VARIANT_CONFIG[variant] || VARIANT_CONFIG.landing
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState(() => [createBotMessage(config.welcome)])

  const quickQuestions = useMemo(() => config.suggestions, [config.suggestions])

  function sendQuestion(question) {
    const trimmed = question.trim()
    if (!trimmed) return

    setMessages(prev => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sender: 'user',
        text: trimmed,
      },
      getBotReply(variant, trimmed),
    ])
    setInput('')
    setOpen(true)
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[24px] border border-white/10 bg-[#0E131D]/95 shadow-[0_24px_70px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <div className="flex items-start justify-between gap-3 border-b border-white/8 bg-gradient-to-r from-[#C62828]/18 via-[#121720] to-[#121720] px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-white">{config.title}</p>
              <p className="text-xs text-slate-400">{config.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="max-h-[380px] space-y-3 overflow-y-auto px-4 py-4">
            {messages.map(message => (
              <ChatMessage key={message.id} message={message} />
            ))}
          </div>

          <div className="border-t border-white/8 px-4 py-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {quickQuestions.map(question => (
                <button
                  key={question}
                  type="button"
                  onClick={() => sendQuestion(question)}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 transition hover:border-[#F2B8B5]/35 hover:text-white"
                >
                  {question}
                </button>
              ))}
            </div>

            <form
              onSubmit={e => {
                e.preventDefault()
                sendQuestion(input)
              }}
              className="flex items-center gap-2"
            >
              <input
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-[#C62828]/45"
                placeholder="Type your question here..."
                value={input}
                onChange={e => setInput(e.target.value)}
              />
              <button type="submit" className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C62828] text-white shadow-lg shadow-[#C62828]/30 transition hover:bg-[#d93a3a]">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="inline-flex items-center gap-3 rounded-full border border-[#C62828]/35 bg-[#121720]/95 px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_40px_rgba(0,0,0,0.4)] backdrop-blur-xl transition hover:border-[#F2B8B5]/45 hover:bg-[#161c27]"
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C62828]/18 text-[#F7C5C0]">
          <MessageCircleMore className="h-5 w-5" />
        </span>
        <span className="text-left leading-tight">
          <span className="block">Help Chat</span>
          <span className="block text-[11px] font-normal text-slate-400">
            {variant === 'register' ? 'Registration support' : 'Project questions'}
          </span>
        </span>
      </button>
    </div>
  )
}
