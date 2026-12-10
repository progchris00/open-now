/** "+639175550142" → "+63 917 555 0142"; anything else as given; none → "System". */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return "System";
  const m = /^\+63(\d{3})(\d{3})(\d{4})$/.exec(raw);
  return m ? `+63 ${m[1]} ${m[2]} ${m[3]}` : raw;
}
