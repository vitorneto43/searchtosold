import Link from "next/link";
import Footer from "./Footer";

export default function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="nav">
        <Link href="/" className="brand"><span className="logo">🌎</span> Search to Sold</Link>
        <div className="nav-right"><Link className="btn sm" href="/search">← Back to search</Link></div>
      </header>
      <main className="legal">
        <h1>{title}</h1>
        {updated && <p className="muted small">Last updated: {updated}</p>}
        {children}
      </main>
      <Footer />
    </>
  );
}
