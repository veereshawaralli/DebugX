import './globals.css';
import type { Metadata } from 'next';

const icon = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='-4 -4 32 32'><rect x='-4' y='-4' width='32' height='32' rx='7' fill='%23141415'/><path d='M2 8.5h5V4l7 8-7 8v-4.5H2z' fill='%23f2b33d'/><path d='M16 5h6v3.5h-6zM18 10.25h4v3.5h-4zM16 15.5h6V19h-6z' fill='%23ededed'/></svg>";

export const metadata: Metadata = {
  title: 'DebugX · Find, fix and verify bugs',
  description: 'DebugX diagnoses failing Python code, writes a scoped fix, verifies it in a sandbox, and prepares a draft pull request for your review.',
  icons: { icon: 'data:image/svg+xml,' + icon },
};

const themeScript = "try{var t=localStorage.getItem('debugx-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
