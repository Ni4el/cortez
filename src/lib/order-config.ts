export const orderConfig = {
  galleryEmail: "kontakt@cortez-malarz.pl",
  reservationDays: 7,
  bankRecipient: "[odbiorca do uzupełnienia]",
  bankAccount: "[numer konta do uzupełnienia]",
  transferTitlePrefix: "Zakup obrazu",
  shippingInfo: "Informacje o wysyłce i płatności zostaną uzupełnione przez galerię.",
  seller: {
    name: "Zbigniew Zając",
    address: "ul. Katowicka 36/5, 40-173 Katowice",
  },
};

export function hasBankDetails() {
  return !/[\[\]]/.test(orderConfig.bankRecipient) && !/[\[\]]/.test(orderConfig.bankAccount);
}

export function hasSellerDetails() {
  return Boolean(orderConfig.seller.address);
}
