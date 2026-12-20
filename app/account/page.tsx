import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import AccountData from "@/components/AccountData";

export const metadata: Metadata = { title: "Your data • Search to Sold" };

export default function Account() {
  return (
    <LegalPage title="Your data">
      <p>
        Your rights under the LGPD and GDPR, in one place: see what we hold, download a copy or delete your account. For
        anything else (for example correcting data), use <Link href="/support">Support</Link>.
      </p>
      <AccountData />
    </LegalPage>
  );
}
