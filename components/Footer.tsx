import Link from "next/link";

export default function Footer() {
  return (
    <footer className="footer muted small">
      <nav className="footer-links">
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Use</Link>
        <Link href="/support">Support</Link>
        <Link href="/account">Your data</Link>
      </nav>
      <p>
        © {new Date().getFullYear()} Search to Sold · Built by{" "}
        <a href="https://www.veigasoftwares.com.br" target="_blank" rel="noopener">Veiga Softwares</a>
        {" "}· LGPD &amp; GDPR compliant
      </p>
    </footer>
  );
}
