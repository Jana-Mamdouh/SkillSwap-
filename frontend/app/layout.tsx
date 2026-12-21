import './globals.css';
import Sidebar from '@/components/Sidebar';

export const metadata = { title: 'SkillSwap', description: 'Exchange skills, not money' };

// Main layout shared by every page (team task "Next.js Frontend — Initial Setup & Main Layout").
// Left sidebar with the grouped links: skills (Person 1) · exchange (Person 2) · communication (Person 4) · sessions (Person 3) · learning (Person 5) · identity.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Sidebar />
          <div className="content">
            {children}
            <footer className="footer">SkillSwap — exchange skills, not money</footer>
          </div>
        </div>
      </body>
    </html>
  );
}
