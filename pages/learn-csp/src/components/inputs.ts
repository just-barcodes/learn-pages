/** Props for fields that hold code: no spell check, autocorrect or autofill. */
export const PLAIN_TEXT_INPUT_PROPS = {
  spellCheck: false,
  autoCapitalize: "off",
  autoComplete: "off",
} as const;
