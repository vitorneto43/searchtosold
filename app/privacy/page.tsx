import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { COMPANY, COUNTRY, LEGAL_UPDATED, prettyPhone, supportEmail, whatsappLink } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy • Search to Sold" };

export default function Privacy() {
  const email = supportEmail();
  return (
    <LegalPage title="Privacy Policy" updated={LEGAL_UPDATED}>
      <p>
        Search to Sold (&quot;we&quot;) helps investors find properties for sale around the world. This policy explains which
        personal data we process, why, and the rights you have under Brazil&apos;s General Data Protection Law (LGPD, Law
        13,709/2018), the EU/UK General Data Protection Regulation (GDPR) and similar laws. We keep it short and plain.
      </p>

      <h2>1. Who is responsible for your data</h2>
      <p>
        The data controller is <strong>{COMPANY}</strong>, {COUNTRY}. Our Data Protection Officer (&quot;Encarregado&quot;
        under the LGPD) can be reached through the <Link href="/support">Support page</Link>
        , by e-mail at <a href={`mailto:${email}`}>{email}</a> or on WhatsApp at{" "}
        <a href={whatsappLink("Hi! I have a privacy / personal data request about Search to Sold.")} target="_blank" rel="noopener">{prettyPhone()}</a>.
      </p>

      <h2>2. What we collect and why</h2>
      <table>
        <thead>
          <tr><th>Data</th><th>Why</th><th>Legal basis</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>E-mail, name and password (stored only as a secure hash)</td>
            <td>To create and protect your account</td>
            <td>Performance of a contract (LGPD art. 7, V · GDPR art. 6(1)(b))</td>
          </tr>
          <tr>
            <td>Agency details (agencies only): agency name, city, country, website, phone</td>
            <td>To show your properties and let investors contact you</td>
            <td>Performance of a contract</td>
          </tr>
          <tr>
            <td>Plan and number of searches used</td>
            <td>To apply the 3 free searches and the Pro plan limits</td>
            <td>Performance of a contract</td>
          </tr>
          <tr>
            <td>Free contact: which property you opened, whether your e-mail was confirmed, a scrambled code of your e-mail (kept up to 12 months) and of your connection (kept about 1 day)</td>
            <td>To give one free seller&apos;s contact per person and prevent abuse</td>
            <td>Performance of a contract; legitimate interest (fraud prevention)</td>
          </tr>
          <tr>
            <td>Payment status and Stripe customer ID</td>
            <td>To manage your Pro subscription. <strong>We never see or store your card number</strong>: payments are processed by Stripe.</td>
            <td>Performance of a contract; legal obligation (tax records)</td>
          </tr>
          <tr>
            <td>Messages you send to Support</td>
            <td>To answer you</td>
            <td>Legitimate interest / your request</td>
          </tr>
          <tr>
            <td>Business contact details of real-estate agencies shown on public listings</td>
            <td>To let investors contact the agency that published the property</td>
            <td>Legitimate interest (LGPD art. 7, IX · GDPR art. 6(1)(f)); the data is already public on the agency&apos;s own website</td>
          </tr>
        </tbody>
      </table>

      <h2>3. Your searches stay private</h2>
      <ul>
        <li>We do <strong>not</strong> keep a history of what you search, unless you ask us to.</li>
        <li>In &quot;Your data&quot; you can turn on <strong>Keep my searches</strong>, to compare properties and create reports. It is off by default. When it is on, we keep your last 20 searches (what you typed, the place and the properties found) for up to 180 days after your last search. Turning it off erases them at once.</li>
        <li>If you connect your account to <strong>ANT</strong>, the assistant by Veiga Softwares, it reads those searches to create the report you ask for.</li>
        <li>To make repeating the same search free for 15 minutes, we keep a scrambled code (hash) of the search for 15 minutes, then it is deleted automatically.</li>
        <li>To find the place you typed on the map, only the place name (for example &quot;Lisbon, Portugal&quot;) is sent to OpenStreetMap Nominatim, never your name or e-mail.</li>
        <li>We do not sell your data and we do not show you third-party advertising.</li>
      </ul>

      <h2>4. Cookies</h2>
      <p>
        We use <strong>one essential cookie</strong>, <code>sts_session</code>, that keeps you logged in (valid for 30 days,
        not readable by scripts). We use <strong>no</strong> analytics, advertising or tracking cookies. Because this cookie
        is strictly necessary for the service you asked for, no consent banner is needed.
      </p>

      <h2>5. Who we share data with</h2>
      <p>Only with the service providers we need to run Search to Sold, under contracts that protect your data:</p>
      <ul>
        <li><strong>Vercel</strong> (website hosting, USA)</li>
        <li><strong>Upstash</strong> (database)</li>
        <li><strong>Stripe</strong> (payments)</li>
        <li><strong>OpenStreetMap Nominatim</strong> (finding places on the map; receives place names only)</li>
      </ul>
      <p>
        Some of these providers are outside Brazil and the EU. These international transfers follow LGPD art. 33 and GDPR
        chapter V (standard contractual clauses or equivalent safeguards). When you contact an agency (WhatsApp, phone or
        e-mail), you talk to them directly and their own privacy policy applies.
      </p>

      <h2>6. How long we keep data</h2>
      <ul>
        <li>Account data: while your account exists. When you delete your account, it is erased immediately.</li>
        <li>Payment records: kept by Stripe for as long as tax law requires.</li>
        <li>Support messages: up to 12 months.</li>
        <li>Search codes for free repeats: 15 minutes.</li>
        <li>Searches you chose to keep: up to 180 days after your last search, or until you turn it off.</li>
      </ul>

      <h2>7. Your rights</h2>
      <p>Under the LGPD (art. 18) and the GDPR you can, at any time and for free:</p>
      <ul>
        <li>confirm whether we process your data and <strong>access</strong> it;</li>
        <li><strong>correct</strong> incomplete or wrong data;</li>
        <li>receive a <strong>copy</strong> of your data (portability);</li>
        <li><strong>delete</strong> your account and data;</li>
        <li>know who we share data with;</li>
        <li>withdraw consent and object to processing based on legitimate interest;</li>
        <li>file a complaint with the Brazilian data protection authority (ANPD) or your local authority.</li>
      </ul>
      <p>
        You can download or delete your data yourself on the <Link href="/account">Your data</Link> page. For anything else,
        use the <Link href="/support">Support page</Link>; we answer within 15 days, as the LGPD requires.
      </p>
      <p>
        Agencies that want a listing or their contact details removed from Search to Sold can ask on the Support page; we
        remove it promptly.
      </p>

      <h2>8. Security</h2>
      <p>
        All traffic uses HTTPS. Passwords are stored only as bcrypt hashes. Access to the database is restricted. If a
        security incident could put you at risk, we will tell you and the authorities, as the law requires.
      </p>

      <h2>9. Children</h2>
      <p>Search to Sold is meant for adults (18+). We do not knowingly collect data from children.</p>

      <h2>10. Changes</h2>
      <p>If we change this policy, we will update the date above and, for important changes, let account holders know.</p>
    </LegalPage>
  );
}
