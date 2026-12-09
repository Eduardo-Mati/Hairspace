const DEFAULT_PRIMARY = '#C7F36B';
const DEFAULT_ACCENT = '#D7FF8B';
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function getBarbershopTheme(barbershop) {
  const primary = HEX_COLOR.test(barbershop?.primary_color || '')
    ? barbershop.primary_color
    : DEFAULT_PRIMARY;
  const accent = HEX_COLOR.test(barbershop?.accent_color || '')
    ? barbershop.accent_color
    : DEFAULT_ACCENT;

  return {
    '--color-gold': primary,
    '--color-gold-h': accent,
  };
}
