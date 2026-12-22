import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { COMPANY, COUNTRY, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Use • Search to Sold" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated={LEGAL_UPDATED}>
      <p>
        These terms apply when you use Search to Sold, a service run by <strong>{COMPANY}</strong> ({COUNTRY}). By creating
        an account you agree to them and to our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>1. What Search to Sold is</h2>
      <p>
        Search to Sold is a search tool. It gathers properties for sale that real-estate agencies publish on their own
        websites, plus properties that agencies list with us, and shows them with photos, price, location and the
        agency&apos;s contact details.
      </p>
      <p>
        <strong>We are not a real-estate agency or broker.</strong> We do not sell properties, take part in negotiations or
        receive commissions. Every deal is made directly between you and the agency.
      </p>

      <h2>2. Listings come from third parties</h2>
      <p>
        Listing information (price, photos, size, availability) comes from the agencies. We work to keep it current, but we
        cannot guarantee that it is complete, correct or still available. Prices shown in other currencies are approximate.
        Always confirm the details with the agency and do your own checks (documents, title, inspection) before paying
        anything.
      </p>

      <h2>3. Accounts</h2>
      <ul>
        <li>You must be at least 18 years old.</li>
        <li>Give true information and keep your password safe. You are responsible for activity on your account.</li>
        <li>You can delete your account at any time on the <Link href="/account">Your data</Link> page.</li>
      </ul>

      <h2>4. Free searches and the Pro plan</h2>
      <ul>
        <li>Investors get 3 free searches. Repeating the same search within 15 minutes is free.</li>
        <li>Each free investor account can open the contact of 1 seller at no cost (one per person; we may ask you to confirm your e-mail).</li>
        <li>The Pro plan costs <strong>US$5 per month</strong>, charged by Stripe, and renews monthly until you cancel.</li>
        <li>You can cancel at any time in &quot;Manage plan&quot;. You keep Pro until the end of the period already paid; there is no fine.</li>
        <li>Under the Brazilian Consumer Code (art. 49), you may cancel within 7 days of your first payment for a full refund: just ask on the <Link href="/support">Support page</Link>.</li>
        <li>Agencies list their properties and search for free.</li>
      </ul>

      <h2>5. Agencies</h2>
      <p>
        Agencies must only list properties they are authorised to sell, with true information and photos they have the
        right to use. Agencies can ask us at any time to remove a listing or their contact details collected from their
        public website.
      </p>

      <h2>6. Acceptable use</h2>
      <p>Do not:</p>
      <ul>
        <li>copy the listings in bulk or use bots against the service;</li>
        <li>use contact details to send spam or for anything other than a real interest in a property;</li>
        <li>try to break, overload or get around the limits of the service;</li>
        <li>publish false, illegal or misleading content.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>7. Liability</h2>
      <p>
        The service is provided &quot;as is&quot;. To the extent the law allows, we are not responsible for decisions or
        deals made with agencies, for information provided by them, or for losses caused by temporary unavailability of
        the service. Nothing in these terms limits rights you have under consumer protection law.
      </p>

      <h2>8. Changes and law</h2>
      <p>
        We may update these terms; the date above shows the latest version, and important changes will be announced to
        account holders. These terms are governed by the laws of Brazil. If you are a consumer, you may also go to the
        courts of where you live.
      </p>

      <h2>9. Contact</h2>
      <p>Questions? Use the <Link href="/support">Support page</Link>.</p>
    </LegalPage>
  );
}
