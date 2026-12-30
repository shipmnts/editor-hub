// Characters XML 1.0 does not allow (C0 controls except tab, line feed and carriage return, and U+FFFE / U+FFFF): Word
// reports a .docx that holds them as corrupt.
export const stripXmlControl = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
