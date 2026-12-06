export const orderConfig = {
  galleryEmail: "kontakt@cortez-malarz.pl",
  reservationDays: 7,
  bankRecipient: "[odbiorca do uzupełnienia]",
  bankAccount: "[numer konta do uzupełnienia]",
  transferTitlePrefix: "Zakup obrazu",
  shippingInfo: "Informacje o wysyłce i płatności zostaną uzupełnione przez galerię.",
};

export function hasBankDetails() {
  return !/[\[\]]/.test(orderConfig.bankRecipient) && !/[\[\]]/.test(orderConfig.bankAccount);
}
