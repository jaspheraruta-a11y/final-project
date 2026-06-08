import '../src/index.css'

export const metadata = {
  title: 'Barangay Sugod Incident Report System',
  description: 'Web-based incident reporting and management system for Barangay Sugod, Valencia City, Bukidnon.',
  icons: {
    icon: '/favicon.ico',
  },
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  )
}
