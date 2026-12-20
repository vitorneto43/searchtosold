/** Who runs Search to Sold and how to reach them (shown on the legal and support pages). */
export const COMPANY = "Veiga Softwares";
export const COUNTRY = "Brazil";
export const SITE = "searchtosold.net";
export const LEGAL_UPDATED = "December 20, 2026";
/** Public support contacts (can be changed with SUPPORT_EMAIL / SUPPORT_WHATSAPP). */
export const supportEmail = () => process.env.SUPPORT_EMAIL || "veiganeto46@gmail.com";
export const supportWhatsapp = () => process.env.SUPPORT_WHATSAPP || "+5581920013218";
export const whatsappLink = (text = "Hi! I need help with Search to Sold.") =>
  `https://wa.me/${supportWhatsapp().replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
export const prettyPhone = () => {
  const d = supportWhatsapp().replace(/\D/g, "");
  return d.length === 13 ? `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 9)}-${d.slice(9)}` : supportWhatsapp();
};
