type ClassValue = string | false | null | undefined;

/** Junta classes CSS, ignorando as condicionais que deram falso. */
export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ');
}
