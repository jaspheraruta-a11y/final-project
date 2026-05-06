import '../index.css'

export const metadata = {
  title: 'IncidentIQ',
  description: 'Incident report management system',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}



