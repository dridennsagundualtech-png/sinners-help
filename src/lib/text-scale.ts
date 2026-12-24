/**
 * How large words are: the size chosen in the app times the phone's own font size, which
 * PhonePlugin.java gives as window.PhoneText (the WebView's own enlarging is off, as it would
 * leave no room for the words). index.html does the same before the first paint.
 */
export const MAX_TEXT_SCALE = 2;
export const phoneTextScale = (): number =>
  Number((window as { PhoneText?: { scale(): number } }).PhoneText?.scale()) || 1;
export const textScaleOf = (chosen: number, phone = phoneTextScale()) =>
  Math.min(MAX_TEXT_SCALE, chosen * phone);
