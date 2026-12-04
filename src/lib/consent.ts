/** Line under the phone field on the booking page. Carriers check this during A2P 10DLC review, so keep it complete. */
export const SMS_CONSENT_TEXT = (business: string) =>
  `By giving your phone number you agree to receive appointment texts from ${business}. Msg frequency varies. Msg & data rates may apply. Reply STOP to opt out, HELP for help.`;
export const SMS_TERMS_PATH = "/sms-terms";
