import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import SupportForm from "@/components/SupportForm";
import { prettyPhone, supportEmail, whatsappLink } from "@/lib/legal";

export const metadata: Metadata = { title: "Support • Search to Sold" };

const FAQ: [string, React.ReactNode][] = [
  ["Is Search to Sold a real-estate agency?", "No. We are a search tool. You talk and close the deal directly with the agency that published the property, using the WhatsApp, phone or e-mail shown on each listing."],
  ["Are the listings real?", "Yes. They come from real-estate agencies' own websites or are listed by the agencies themselves. Prices and availability can change, so always confirm with the agency before paying anything."],
  ["How do the free searches work?", "Every investor gets 3 free searches. Repeating the same search within 15 minutes is free, so you can see new properties our robot collects."],
  ["How do I cancel the Pro plan?", "Click \"Manage plan\" at the top of the page. You can cancel in one click and keep Pro until the end of the month you paid. In the first 7 days you can ask for a full refund here."],
  ["Is my data safe?", <>Yes. We don&apos;t keep a history of your searches unless you turn that on, we never see your card number (payments are by Stripe) and we don&apos;t sell data. You can download or delete everything on <Link href="/account">Your data</Link>. Details in the <Link href="/privacy">Privacy Policy</Link>.</>],
  ["I'm an agency. How do I remove a listing?", "Send us a message below with the listing link and we remove it promptly."],
];

export default function Support() {
  const email = supportEmail();
  return (
    <LegalPage title="Support">
      <p>We&apos;re here to help investors and agencies, in English, Portuguese or Spanish.</p>

      <div className="panel">
        <p><strong>💬 WhatsApp:</strong> <a href={whatsappLink()} target="_blank" rel="noopener">{prettyPhone()}</a></p>
        <p><strong>✉️ E-mail:</strong> <a href={`mailto:${email}`}>{email}</a></p>
        <p className="muted small">Usually within 2 business days. Privacy and personal-data requests (LGPD / GDPR) are answered within 15 days at most.</p>
      </div>

      <h2>Frequently asked questions</h2>
      {FAQ.map(([q, a]) => (
        <details key={q} className="panel" style={{ gap: 6 }}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>{q}</summary>
          <p>{a}</p>
        </details>
      ))}

      <h2>Send us a message</h2>
      <SupportForm />
    </LegalPage>
  );
}
