function parseDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
  iso: string;
} | null {
  if (!dateStr || typeof dateStr !== "string") return null;

  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  const datePart = trimmed.includes("T")
    ? trimmed.split("T")[0].trim()
    : trimmed.includes(" ")
      ? trimmed.split(" ")[0].trim()
      : trimmed;

  let y = "";
  let m = "";
  let d = "";

  if (datePart.includes("-")) {
    const parts = datePart.split("-");
    if (parts.length === 3) {
      [y, m, d] = parts;
    }
  } else if (datePart.includes("/")) {
    const parts = datePart.split("/");
    if (parts.length === 3) {
      [d, m, y] = parts;
    }
  }

  const yearNum = Number(y);
  const monthNum = Number(m);
  const dayNum = Number(d);

  if (
    !Number.isInteger(yearNum) ||
    !Number.isInteger(monthNum) ||
    !Number.isInteger(dayNum) ||
    yearNum < 2000 ||
    monthNum < 1 ||
    monthNum > 12 ||
    dayNum < 1 ||
    dayNum > 31
  ) {
    return null;
  }

  const mm = String(monthNum).padStart(2, "0");
  const dd = String(dayNum).padStart(2, "0");

  return {
    year: yearNum,
    month: monthNum,
    day: dayNum,
    iso: `${yearNum}-${mm}-${dd}`,
  };
}

function parseTimeRange(timeStr?: string): { start: string; end: string } {
  const cleaned = (timeStr || "")
    .replace(/wib/gi, "")
    .replace(/–|—/g, "-")
    .trim();

  if (!cleaned) {
    return { start: "00:00", end: "23:59" };
  }

  if (cleaned.includes("-")) {
    const [rawStart, rawEnd] = cleaned.split("-").map((part) => part.trim());
    const startMatch = rawStart.match(/(\d{1,2}):(\d{2})/);
    const endMatch = rawEnd.match(/(\d{1,2}):(\d{2})/);

    const start = startMatch
      ? `${startMatch[1].padStart(2, "0")}:${startMatch[2]}`
      : "00:00";
    const end = endMatch
      ? `${endMatch[1].padStart(2, "0")}:${endMatch[2]}`
      : "23:59";

    return { start, end };
  }

  const singleMatch = cleaned.match(/(\d{1,2}):(\d{2})/);
  if (singleMatch) {
    return {
      start: `${singleMatch[1].padStart(2, "0")}:${singleMatch[2]}`,
      end: "23:59",
    };
  }

  return { start: "00:00", end: "23:59" };
}

export function getSmartStatus(agenda: {
  date: string;
  endDate?: string;
  time: string;
  status: string;
  type?: string;
}) {
  if (agenda.status === "Pending") return "Pending";
  if (agenda.status === "Ditolak") return "Ditolak";
  if (agenda.status === "Dibatalkan") return "Dibatalkan";

  const startParsed = parseDateParts(agenda.date);
  if (!startParsed) {
    return agenda.status || "Disetujui";
  }

  try {
    const { start: startT, end: endT } = parseTimeRange(agenda.time);
    const [sh, sm] = startT.split(":").map(Number);
    const [eh, em] = endT.split(":").map(Number);

    const startTime = new Date(
      startParsed.year,
      startParsed.month - 1,
      startParsed.day,
      sh,
      sm,
      0,
    );

    const endParsed = agenda.endDate ? parseDateParts(agenda.endDate) : null;
    const effectiveEnd =
      endParsed && endParsed.iso >= startParsed.iso ? endParsed : startParsed;

    const endTime = new Date(
      effectiveEnd.year,
      effectiveEnd.month - 1,
      effectiveEnd.day,
      eh,
      em,
      0,
    );

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
      return agenda.status || "Disetujui";
    }

    const now = new Date();
    if (now < startTime) return "Disetujui";
    if (now >= startTime && now <= endTime) return "Sedang Berlangsung";
    if (now > endTime) return "Selesai";
  } catch {
    return agenda.status || "Disetujui";
  }

  return agenda.status || "Disetujui";
}

export function formatDateIndo(dateStr: string): string {
  if (!dateStr || typeof dateStr !== "string") return "";
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Ags",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];

  const parsed = parseDateParts(dateStr);
  if (!parsed) {
    return dateStr;
  }

  return `${parsed.day} ${months[parsed.month - 1]}`;
}

// Format Tanggal Indonesia Sesuai Kaidah (Hari, Tanggal Bulan Tahun)
export function formatAgendaDate(
  dateStr?: string,
  endDateStr?: string,
): string {
  if (!dateStr) return "-";

  try {
    const startParsed = parseDateParts(dateStr);
    if (!startParsed) return String(dateStr).split("T")[0].trim() || "-";

    const endParsed = endDateStr ? parseDateParts(endDateStr) : null;
    const effectiveEnd =
      endParsed && endParsed.iso >= startParsed.iso ? endParsed : startParsed;

    const options: Intl.DateTimeFormatOptions = {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    };

    const startDateObj = new Date(
      startParsed.year,
      startParsed.month - 1,
      startParsed.day,
    );
    const formattedStart = startDateObj.toLocaleDateString("id-ID", options);

    if (startParsed.iso === effectiveEnd.iso) {
      return formattedStart;
    }

    const endDateObj = new Date(
      effectiveEnd.year,
      effectiveEnd.month - 1,
      effectiveEnd.day,
    );
    const formattedEnd = endDateObj.toLocaleDateString("id-ID", options);
    return `${formattedStart} s.d. ${formattedEnd}`;
  } catch {
    return dateStr;
  }
}
