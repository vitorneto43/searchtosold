/** E-mail through Brevo (free plan: 300 a day). Needs BREVO_API_KEY and MAIL_FROM (a sender validated in Brevo). */
export const mailConfigured = () => !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

export async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  if (!mailConfigured()) return false;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email: process.env.MAIL_FROM, name: "Search to Sold" }, to: [{ email: to }], subject, htmlContent: html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("mail failed", res.status);
    return res.ok;
  } catch (err) {
    console.error("mail failed", err);
    return false;
  }
}
