export const PREF_SECTIONS = [
  { key: "branding", title: "Branding", icon: "palette", desc: "Business name, contact info, colors & logo shown inside the app and on customer pages." },
  { key: "calendar", title: "Calendar", icon: "calendar", desc: "Customize your internal calendar." },
  { key: "booking", title: "Online Booking", icon: "globe", desc: "Booking page, website embed, hours, blocked dates and booking requests." },
  { key: "job", title: "Job", icon: "jobs", desc: "Reminder messages, message templates, saved fees/discounts and the equipment checklist." },
  { key: "appointment", title: "Appointment Page", icon: "calendar", desc: "The page customers get in the Job Scheduled and Job Reminder texts: wording, what it shows and the Confirm button." },
  { key: "notifications", title: "Notifications", icon: "bell", desc: "Push alerts on your phone and automatic texts to customers." },
  { key: "proposal", title: "Quote", icon: "quotes", desc: "Quote comment, deposit to book and the quote link text." },
  { key: "payment", title: "Payment", icon: "money", desc: "Payment request comment, receipts, tipping and custom payment methods." },
  { key: "pdf", title: "PDF", icon: "doc", desc: "Customize the memo, terms and what shows on quotes and invoices." },
  { key: "tax", title: "Tax", icon: "percent", desc: "Set up tax rates and pick a default for new jobs." },
  { key: "urls", title: "URLs", icon: "link", desc: "Links to your terms, reviews and social media." },
] as const;
