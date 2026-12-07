"use client";

import React, { useState, useEffect, useMemo } from "react";
import { X, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Room, Agenda } from "@/types";

export interface RoomBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  setCustomAlert: (alert: {
    isOpen: boolean;
    title: string;
    message: string;
    type: "error" | "success";
  }) => void;
  selectedRoom?: Room | null;
  editData?: Agenda | null;
  agendas?: Agenda[];
  rooms?: Room[];
  onSuccess?: () => void;
}

interface RawRoomConfig {
  layout_config?: string | Record<string, string | number>;
  name?: string;
  capacity?: string | number;
}

// Helper untuk membersihkan teks sisipan / cite dari string secara tuntas
const cleanText = (text: any): string => {
  if (!text) return "";
  const str = String(text);
  if (str.includes("[cite")) {
    return str.split("[cite")[0].trim();
  }
  return str.trim().replace(/\s+/g, " ");
};

const getRoomLayouts = (room: RawRoomConfig | null | undefined): string[] => {
  if (!room) return ["Ruang Rapat"];

  if (room.layout_config) {
    try {
      const config =
        typeof room.layout_config === "string"
          ? JSON.parse(room.layout_config)
          : room.layout_config;
      const keys = Object.keys(config);
      if (keys.length > 0) return keys;
    } catch (e) {
      console.error("Gagal parse layout_config:", e);
    }
  }

  const name = cleanText(room.name).toLowerCase();
  if (name.includes("ballroom") || name.includes("komunal")) {
    return ["Theater", "Klasikal", "U-Shape", "Round Table"];
  }
  if (name.includes("auditorium")) {
    return ["Theater"];
  }
  return ["Ruang Rapat"];
};

const getRoomCapacity = (
  room: RawRoomConfig | null | undefined,
  layout: string,
): string | number => {
  if (!room) return "-";

  let capacityVal = "";
  if (room.layout_config) {
    try {
      const config =
        typeof room.layout_config === "string"
          ? JSON.parse(room.layout_config)
          : room.layout_config;
      if (config[layout]) {
        capacityVal = String(config[layout]);
      } else {
        const firstVal = Object.values(config)[0];
        if (firstVal) capacityVal = String(firstVal);
      }
    } catch (e) {
      console.error("Gagal membaca kapasitas layout:", e);
    }
  }

  if (!capacityVal) {
    capacityVal = room.capacity ? String(room.capacity) : "-";
  }

  const cleanCapacity = cleanText(capacityVal).replace(/orang/gi, "").trim();
  return cleanCapacity !== "-" && cleanCapacity !== ""
    ? `${cleanCapacity} Orang`
    : "-";
};

function BookingFormContent({
  onClose,
  setCustomAlert,
  selectedRoom,
  editData,
  agendas = [],
  rooms,
  currentUserRole,
  currentUserId,
  onBookingSuccess,
}: {
  onClose: () => void;
  setCustomAlert: RoomBookingModalProps["setCustomAlert"];
  selectedRoom?: Room | null;
  editData?: Agenda | null;
  agendas?: Agenda[];
  rooms: Room[];
  currentUserRole: string;
  currentUserId: number | null;
  onBookingSuccess: () => void;
}) {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fetchedBookings, setFetchedBookings] = useState<Agenda[]>([]);
  const [isCheckingConflict, setIsCheckingConflict] = useState(false);

  // === STATE UNTUK VALIDASI ===
  const [phoneError, setPhoneError] = useState("");
  const [capacityError, setCapacityError] = useState("");

  // Abaikan jadwal yang berstatus Ditolak atau Dibatalkan agar slot langsung tersedia kembali
  const existingBookings = (() => {
    const combined = [...agendas, ...fetchedBookings];
    const unique = Array.from(
      new Map(combined.map((item) => [String(item.id), item])).values(),
    );
    return unique.filter((item: any) => {
      const statusLower = String(item.status || "").toLowerCase();
      return (
        statusLower !== "ditolak" &&
        statusLower !== "dibatalkan" &&
        (!editData?.id || String(item.id) !== String(editData.id))
      );
    });
  })();

  const [formData, setFormData] = useState(() => {
    const agendaRecord = editData as unknown as Record<string, unknown> | null;

    const defaultDept =
      currentUserRole === "internal" || currentUserRole === "admin"
        ? "OJK Sumsel"
        : cleanText(agendaRecord?.dept) || "";

    const activeRoom =
      selectedRoom ||
      (editData &&
        rooms.find((r) => String(r.id) === String(agendaRecord?.room_id))) ||
      (rooms.length > 0 ? rooms[0] : null);

    const validLayouts = getRoomLayouts(activeRoom);
    const existingLayout = cleanText(agendaRecord?.layout);
    const initialLayout =
      existingLayout && validLayouts.includes(existingLayout)
        ? existingLayout
        : validLayouts[0];

    const initialDate = editData?.date ? editData.date.slice(0, 10) : "";
    const rawEndDate = agendaRecord?.end_date as string | undefined;
    const initialEndDate = rawEndDate ? rawEndDate.slice(0, 10) : "";
    const isMultiDayDetected = Boolean(
      initialEndDate && initialEndDate !== initialDate,
    );

    let parsedStartTime = "08:00";
    let parsedEndTime = "10:00";

    if (agendaRecord?.start_time && agendaRecord?.end_time) {
      parsedStartTime = String(agendaRecord.start_time).slice(0, 5);
      parsedEndTime = String(agendaRecord.end_time).slice(0, 5);
    } else if (editData?.time && editData.time.includes("-")) {
      const [sPart, ePart] = editData.time.split("-").map((t) => t.trim());
      parsedStartTime = sPart.slice(0, 5) || "08:00";
      parsedEndTime = ePart.replace(" WIB", "").slice(0, 5) || "10:00";
    }

    return {
      title: cleanText(editData?.title) || "",
      pic: cleanText(editData?.pic) || "",
      dept: defaultDept,
      phone:
        cleanText(agendaRecord?.phone || agendaRecord?.phone_pemohon) || "",
      total_participants: String(agendaRecord?.total_participants || "1"),
      meeting_leader: cleanText(agendaRecord?.meeting_leader) || "",
      room_id: activeRoom ? String(activeRoom.id) : "",
      roomName: cleanText(activeRoom?.name) || "Ruang Rapat OJK",
      isMultiDay: isMultiDayDetected,
      date: initialDate,
      endDate: isMultiDayDetected ? initialEndDate : "",
      startTime: parsedStartTime,
      endTime: parsedEndTime,
      layout: initialLayout,
      notes: cleanText(agendaRecord?.notes || agendaRecord?.note) || "",
    };
  });

  const currentRoom = useMemo(() => {
    return (
      rooms.find(
        (r) =>
          String(r.id) === String(formData.room_id) ||
          cleanText(r.name).toLowerCase() ===
            cleanText(formData.roomName).toLowerCase(),
      ) || null
    );
  }, [rooms, formData.room_id, formData.roomName]);

  const availableLayouts = useMemo(() => {
    return getRoomLayouts(currentRoom);
  }, [currentRoom]);

  const currentCapacityInfo = useMemo(() => {
    return getRoomCapacity(currentRoom, formData.layout);
  }, [currentRoom, formData.layout]);

  const maxAllowedCapacity = useMemo(() => {
    if (!currentRoom) return 1000;
    const rawVal = getRoomCapacity(currentRoom, formData.layout);
    if (rawVal === "-") return 1000;
    return parseInt(String(rawVal).replace(/\D/g, ""), 10) || 1000;
  }, [currentRoom, formData.layout]);

  useEffect(() => {
    let isCancelled = false;
    const fetchAllBookings = async () => {
      setIsCheckingConflict(true);
      try {
        const res = await fetch(`/api/agendas`);
        const result = await res.json();
        if (!isCancelled && res.ok && Array.isArray(result.data)) {
          setFetchedBookings(result.data);
        }
      } catch (error) {
        if (!isCancelled) {
          console.error("Gagal memeriksa ketersediaan jadwal:", error);
        }
      } finally {
        if (!isCancelled) {
          setIsCheckingConflict(false);
        }
      }
    };
    fetchAllBookings();
    return () => {
      isCancelled = true;
    };
  }, []);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const target = e.target;
    const name = target.name;
    const value =
      target.type === "checkbox"
        ? (target as HTMLInputElement).checked
        : target.value;

    if (name === "room_id") {
      const selected = rooms.find((r) => String(r.id) === String(value));
      const layouts = getRoomLayouts(selected);
      const newLayout = layouts[0] || "Ruang Rapat";

      setFormData((prev) => ({
        ...prev,
        room_id: String(value),
        roomName: selected ? cleanText(selected.name) : prev.roomName,
        layout: newLayout,
      }));

      const rawCap = getRoomCapacity(selected, newLayout);
      const newMaxCap =
        rawCap === "-"
          ? 1000
          : parseInt(String(rawCap).replace(/\D/g, ""), 10) || 1000;
      const currentParticipants =
        parseInt(formData.total_participants, 10) || 1;

      if (currentParticipants > newMaxCap) {
        setCapacityError(
          `Melebihi batas! Maksimal kapasitas ruangan ini adalah ${newMaxCap} orang.`,
        );
      } else {
        setCapacityError("");
      }
    } else if (name === "phone") {
      const numericValue = String(value).replace(/\D/g, "");
      setFormData((prev) => ({ ...prev, phone: numericValue }));

      if (
        numericValue.length > 0 &&
        (numericValue.length < 11 || numericValue.length > 13)
      ) {
        setPhoneError(
          "Nomor tidak valid. Harus terdiri dari 11 - 13 digit angka.",
        );
      } else {
        setPhoneError("");
      }
    } else if (name === "total_participants") {
      const participantVal = parseInt(String(value), 10) || 0;
      setFormData((prev) => ({ ...prev, total_participants: String(value) }));

      if (participantVal <= 0) {
        setCapacityError("Jumlah peserta tidak boleh kosong atau 0.");
      } else if (participantVal > maxAllowedCapacity) {
        setCapacityError(
          `Melebihi batas! Maksimal kapasitas layout ini adalah ${maxAllowedCapacity} orang.`,
        );
      } else {
        setCapacityError("");
      }
    } else if (name === "layout") {
      setFormData((prev) => ({ ...prev, layout: String(value) }));

      const rawCap = getRoomCapacity(currentRoom, String(value));
      const newMaxCap =
        rawCap === "-"
          ? 1000
          : parseInt(String(rawCap).replace(/\D/g, ""), 10) || 1000;
      const currentParticipants =
        parseInt(formData.total_participants, 10) || 1;

      if (currentParticipants > newMaxCap) {
        setCapacityError(
          `Melebihi batas! Maksimal kapasitas layout ini adalah ${newMaxCap} orang.`,
        );
      } else {
        setCapacityError("");
      }
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Logika Pengecekan Bentrok Waktu & Rentang Tanggal (Single & Multi-Hari)
  const conflictDetails = (() => {
    if (
      !formData.date ||
      !formData.startTime ||
      !formData.endTime ||
      existingBookings.length === 0
    ) {
      return { hasConflict: false, message: null };
    }

    const targetStartDate = formData.date.slice(0, 10);
    const targetEndDate =
      formData.isMultiDay && formData.endDate
        ? formData.endDate.slice(0, 10)
        : targetStartDate;

    const targetRoomId = String(formData.room_id || "");
    const targetRoomNameLower = cleanText(formData.roomName).toLowerCase();
    const targetLayoutLower = cleanText(formData.layout).toLowerCase();

    const timeToMins = (timeStr: string) => {
      if (!timeStr || !timeStr.includes(":")) return 0;
      const [h, m] = timeStr.split(":").map(Number);
      return h * 60 + (m || 0);
    };

    const extractTime = (val: any) => {
      if (!val) return "";
      const match = String(val).match(/([01]?[0-9]|2[0-3]):([0-5][0-9])/);
      return match ? `${match[1].padStart(2, "0")}:${match[2]}` : "";
    };

    const targetStartMins = timeToMins(formData.startTime);
    const targetEndMins = timeToMins(formData.endTime);

    const parseNum = (val: any) => {
      if (typeof val === "number") return val;
      const clean = String(val || "0").replace(/[^0-9]/g, "");
      return Number(clean) || 0;
    };

    const targetParticipants = parseNum(formData.total_participants);

    const isTargetBallroom =
      targetRoomId === "11" ||
      targetRoomNameLower.includes("ballroom") ||
      targetRoomNameLower.includes("sriwidjaya");
    const isTargetKomunal =
      targetRoomId === "12" || targetRoomNameLower.includes("komunal");
    const isTargetRoundTable = targetLayoutLower.includes("round table");

    // 1. Validasi Batas Kapasitas Mutlak
    if (isTargetBallroom && isTargetRoundTable && targetParticipants > 250) {
      return {
        hasConflict: true,
        message:
          "Kapasitas maksimal Ballroom untuk layout 'Round Table' adalah 250 orang.",
      };
    }

    // 2. Loop Pengecekan Bentrok Jadwal per Ruangan
    for (const booking of existingBookings) {
      const rawBooking = booking as any;
      const bookingStartDate = String(rawBooking.date || "").slice(0, 10);
      if (!bookingStartDate) continue;

      const bookingEndDate = String(
        rawBooking.end_date || bookingStartDate,
      ).slice(0, 10);

      // Cek irisan rentang tanggal: [targetStartDate..targetEndDate] vs [bookingStartDate..bookingEndDate]
      const isDateOverlap =
        targetStartDate <= bookingEndDate && targetEndDate >= bookingStartDate;
      if (!isDateOverlap) continue;

      let exStartStr = extractTime(rawBooking.start_time);
      let exEndStr = extractTime(rawBooking.end_time);

      if (!exStartStr || !exEndStr) {
        if (
          rawBooking.time &&
          typeof rawBooking.time === "string" &&
          rawBooking.time.includes("-")
        ) {
          const parts = rawBooking.time.split("-");
          exStartStr = extractTime(parts[0]);
          exEndStr = extractTime(parts[1]);
        } else {
          continue;
        }
      }

      const exStartMins = timeToMins(exStartStr);
      const exEndMins = timeToMins(exEndStr);

      const isTimeOverlap =
        targetStartMins < exEndMins && targetEndMins > exStartMins;

      if (!isTimeOverlap) continue;

      const bookedRoomId = String(rawBooking.room_id || "");
      const bookedRoomName = cleanText(
        rawBooking.room_name || rawBooking.room || "",
      ).toLowerCase();
      const bookedParticipants = parseNum(rawBooking.total_participants);
      const bookedLayoutLower = cleanText(rawBooking.layout).toLowerCase();

      const isBookedBallroom =
        bookedRoomId === "11" ||
        bookedRoomName.includes("ballroom") ||
        bookedRoomName.includes("sriwidjaya");
      const isBookedKomunal =
        bookedRoomId === "12" || bookedRoomName.includes("komunal");
      const isBookedRoundTable = bookedLayoutLower.includes("round table");

      if (
        (targetRoomId && bookedRoomId === targetRoomId) ||
        (targetRoomNameLower && bookedRoomName === targetRoomNameLower)
      ) {
        return {
          hasConflict: true,
          message: `Ruangan ini sudah terisi/dipesan pada rentang tanggal ${bookingStartDate}${
            bookingEndDate !== bookingStartDate ? ` s.d. ${bookingEndDate}` : ""
          } pukul (${exStartStr} - ${exEndStr}).`,
        };
      }

      if (
        isTargetKomunal &&
        isTargetRoundTable &&
        isBookedBallroom &&
        isBookedRoundTable &&
        bookedParticipants >= 200
      ) {
        return {
          hasConflict: true,
          message: `Layout 'Round Table' di Ruangan Komunal tidak dapat dipesan karena Ballroom Sriwidjaya sedang menggunakan 'Round Table' kapasitas besar (${bookedParticipants} orang) pada jam tersebut.`,
        };
      }

      if (
        isTargetBallroom &&
        isTargetRoundTable &&
        targetParticipants >= 200 &&
        targetParticipants <= 250 &&
        isBookedKomunal &&
        isBookedRoundTable
      ) {
        return {
          hasConflict: true,
          message:
            "Ballroom dengan layout 'Round Table' (200 - 250 orang) tidak dapat dipesan karena Ruangan Komunal sudah terisi layout 'Round Table' pada jam tersebut.",
        };
      }
    }

    return { hasConflict: false, message: null };
  })();

  const hasConflict = conflictDetails.hasConflict;

  const isStep1Valid = Boolean(
    formData.title.trim() &&
    formData.pic.trim() &&
    formData.dept.trim() &&
    formData.phone.trim() &&
    !phoneError &&
    formData.total_participants.trim() &&
    !capacityError &&
    formData.meeting_leader.trim(),
  );

  const isStep2Valid = Boolean(
    (formData.room_id || formData.roomName.trim()) &&
    formData.date &&
    (!formData.isMultiDay ||
      (formData.endDate && formData.endDate >= formData.date)) &&
    formData.startTime &&
    formData.endTime &&
    formData.startTime < formData.endTime &&
    !capacityError &&
    !hasConflict &&
    !isCheckingConflict,
  );

  const handleSubmit = async () => {
    if (hasConflict) {
      setCustomAlert({
        isOpen: true,
        title: "Jadwal / Aturan Bentrok!",
        message:
          conflictDetails.message ||
          "Ruangan tidak dapat dipesan pada ketentuan tersebut.",
        type: "error",
      });
      return;
    }

    if (formData.startTime >= formData.endTime) {
      setCustomAlert({
        isOpen: true,
        title: "Waktu Tidak Valid!",
        message: "Jam mulai harus lebih awal dari jam selesai.",
        type: "error",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const cleanDate = formData.date.slice(0, 10);
      const cleanEndDate =
        formData.isMultiDay && formData.endDate
          ? formData.endDate.slice(0, 10)
          : cleanDate;

      const payload = {
        id: editData?.id ? editData.id : undefined,
        title: cleanText(formData.title),
        pic: cleanText(formData.pic),
        dept: cleanText(formData.dept),
        phone: formData.phone,
        total_participants: Number(formData.total_participants) || 1,
        meeting_leader: cleanText(formData.meeting_leader),
        room_id: formData.room_id ? Number(formData.room_id) : null,
        room_name: cleanText(formData.roomName) || "Ruang Rapat OJK",
        date: cleanDate,
        end_date: cleanEndDate,
        start_time: formData.startTime,
        end_time: formData.endTime,
        layout: cleanText(formData.layout),
        notes: cleanText(formData.notes),
        role: currentUserRole,
        user_id: currentUserId,
      };

      const method = editData?.id ? "PUT" : "POST";
      const res = await fetch("/api/agendas", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          result.message || "Gagal menyimpan pengajuan ke database.",
        );
      }

      onBookingSuccess();
    } catch (error: unknown) {
      const err = error as Error;
      setCustomAlert({
        isOpen: true,
        title: "Gagal Mengajukan Jadwal!",
        message: err.message || "Terjadi kendala saat menghubungi server.",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClassName =
    "w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs font-medium focus:bg-white dark:focus:bg-slate-900 focus:border-[#9f1521] outline-none text-slate-800 dark:text-slate-100 shadow-sm transition-colors disabled:opacity-50";
  const labelClassName =
    "text-[10px] font-extrabold text-slate-500 dark:text-slate-400 mb-1.5 block tracking-wider uppercase";

  const isInternalOrAdmin =
    currentUserRole === "admin" || currentUserRole === "internal";
  const isViewMode = Boolean(editData && editData.id);

  return (
    <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-[2rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] z-10">
      <div className="px-8 py-6 bg-gradient-to-br from-[#9f1521] to-[#7a1019] text-white flex justify-between items-start shrink-0">
        <div>
          {!isViewMode && (
            <span className="text-rose-200 text-[10px] font-black tracking-widest uppercase mb-1 block">
              Langkah {step} dari 2
            </span>
          )}
          <h2 className="text-2xl font-black tracking-tight">
            {isViewMode ? "Detail Agenda / Kegiatan" : "Reservasi Ruangan"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="p-2 hover:bg-white/20 rounded-full transition-colors bg-white/10 cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <div className="p-8 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
        {step === 1 && (
          <>
            <div>
              <label className={labelClassName}>Nama Kegiatan / Acara</label>
              <input
                name="title"
                value={formData.title}
                onChange={handleChange}
                disabled={isSubmitting}
                className={inputClassName}
                placeholder="Contoh: Rapat Koordinasi Satker"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClassName}>Nama Pemesan (PIC)</label>
                <input
                  name="pic"
                  value={formData.pic}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className={inputClassName}
                  placeholder="Contoh: Muhammad Fadli"
                  required
                />
              </div>
              <div>
                <label className={labelClassName}>Satker / Uker</label>
                <input
                  name="dept"
                  value={formData.dept}
                  onChange={handleChange}
                  disabled={isInternalOrAdmin || isSubmitting}
                  className={`${inputClassName} ${
                    isInternalOrAdmin
                      ? "opacity-80 cursor-not-allowed bg-slate-100 dark:bg-slate-800/80"
                      : ""
                  }`}
                  placeholder={
                    isInternalOrAdmin
                      ? "OJK Sumsel"
                      : "Contoh: PT Bank Mandiri / Instansi Luar"
                  }
                  required
                />
              </div>
            </div>

            <div>
              <label className={labelClassName}>
                Nomor WhatsApp / HP Pemohon
              </label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                disabled={isSubmitting}
                className={`${inputClassName} ${
                  phoneError ? "border-rose-500 focus:border-rose-500" : ""
                }`}
                placeholder="Contoh: 081234567890"
                required
              />
              {phoneError && (
                <p className="text-[10px] text-rose-500 font-bold mt-1.5 flex items-center gap-1 animate-in fade-in">
                  <AlertCircle size={12} /> {phoneError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClassName}>Jumlah Peserta (Orang)</label>
                <input
                  type="number"
                  min="1"
                  max={maxAllowedCapacity}
                  name="total_participants"
                  value={formData.total_participants}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className={`${inputClassName} ${
                    capacityError ? "border-rose-500 focus:border-rose-500" : ""
                  }`}
                  placeholder="Contoh: 15"
                  required
                />
                {capacityError && (
                  <p className="text-[10px] text-rose-500 font-bold mt-1.5 flex items-start gap-1 animate-in fade-in leading-tight">
                    <AlertCircle size={12} className="shrink-0 mt-0.5" />
                    {capacityError}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClassName}>Pimpinan Rapat</label>
                <input
                  type="text"
                  name="meeting_leader"
                  value={formData.meeting_leader}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className={inputClassName}
                  placeholder="Contoh: Kepala Kantor OJK"
                  required
                />
              </div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className={labelClassName} style={{ marginBottom: 0 }}>
                  Pilih Ruangan
                </label>
                {currentCapacityInfo !== "-" && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900">
                    Kapasitas ({formData.layout}): {currentCapacityInfo}
                  </span>
                )}
              </div>

              {rooms.length > 0 ? (
                <select
                  name="room_id"
                  value={formData.room_id}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className={inputClassName}
                  required
                >
                  <option value="">-- Pilih Ruangan --</option>
                  {rooms.map((r) => {
                    const cleanName = cleanText(r.name);
                    const cleanCap = String(r.capacity || "-")
                      .replace(/orang/gi, "")
                      .trim();
                    return (
                      <option key={r.id} value={r.id}>
                        {cleanName} - Kapasitas: {cleanCap} Orang
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  name="roomName"
                  value={formData.roomName}
                  onChange={handleChange}
                  disabled={isSubmitting}
                  className={inputClassName}
                  placeholder="Nama Ruangan"
                  required
                />
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <input
                type="checkbox"
                id="isMultiDay"
                name="isMultiDay"
                checked={formData.isMultiDay}
                onChange={handleChange}
                disabled={isSubmitting}
                className="w-4 h-4 rounded border-slate-300 text-[#9f1521] focus:ring-[#9f1521] cursor-pointer"
              />
              <label
                htmlFor="isMultiDay"
                className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none"
              >
                Pemesanan lebih dari satu hari (Multi-Hari)
              </label>
            </div>

            {!formData.isMultiDay ? (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClassName}>Tanggal</label>
                  <input
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={inputClassName}
                    required
                  />
                </div>
                <div>
                  <label className={labelClassName}>Jam Mulai (24 Jam)</label>
                  <input
                    type="time"
                    name="startTime"
                    value={formData.startTime}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={inputClassName}
                    required
                  />
                </div>
                <div>
                  <label className={labelClassName}>Jam Selesai (24 Jam)</label>
                  <input
                    type="time"
                    name="endTime"
                    value={formData.endTime}
                    onChange={handleChange}
                    disabled={isSubmitting}
                    className={inputClassName}
                    required
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 animate-in fade-in duration-200">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClassName}>Tanggal Mulai</label>
                    <input
                      type="date"
                      name="date"
                      value={formData.date}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      className={inputClassName}
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClassName}>Tanggal Selesai</label>
                    <input
                      type="date"
                      name="endDate"
                      value={formData.endDate}
                      min={formData.date}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      className={inputClassName}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClassName}>Jam Mulai (24 Jam)</label>
                    <input
                      type="time"
                      name="startTime"
                      value={formData.startTime}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      className={inputClassName}
                      required
                    />
                  </div>
                  <div>
                    <label className={labelClassName}>
                      Jam Selesai (24 Jam)
                    </label>
                    <input
                      type="time"
                      name="endTime"
                      value={formData.endTime}
                      onChange={handleChange}
                      disabled={isSubmitting}
                      className={inputClassName}
                      required
                    />
                  </div>
                </div>
              </div>
            )}

            {isCheckingConflict && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-2 text-slate-500">
                <Loader2 size={14} className="animate-spin text-[#9f1521]" />
                <span>Memeriksa ketersediaan jadwal ruangan...</span>
              </div>
            )}

            {hasConflict && !isCheckingConflict && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl flex items-center gap-3 text-rose-700 dark:text-rose-400 text-xs font-semibold">
                <AlertCircle size={18} className="shrink-0" />
                <span>
                  {conflictDetails.message ||
                    "Ruangan sudah terisi atau melanggar aturan alokasi kapasitas pada jam tersebut."}
                </span>
              </div>
            )}

            <div>
              <label className={labelClassName}>
                Tata Letak / Layout Ruangan
              </label>
              <select
                name="layout"
                value={formData.layout}
                onChange={handleChange}
                disabled={isSubmitting}
                className={inputClassName}
              >
                {availableLayouts.map((lay, idx) => (
                  <option key={idx} value={lay}>
                    {lay}
                  </option>
                ))}
              </select>
            </div>

            {capacityError && (
              <div className="p-3 mt-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl flex items-start gap-2 text-amber-700 dark:text-amber-400 text-xs font-medium">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>
                  Perhatian: Jumlah peserta yang Anda masukkan di Langkah 1 (
                  {formData.total_participants} Orang) melebihi kapasitas{" "}
                  {formData.layout} untuk ruangan ini. Silakan sesuaikan jumlah
                  peserta Anda.
                </span>
              </div>
            )}

            <div>
              <label className={labelClassName}>
                Catatan Tambahan (Opsional)
              </label>
              <textarea
                name="notes"
                value={formData.notes}
                onChange={handleChange}
                disabled={isSubmitting}
                rows={2}
                className={inputClassName}
                placeholder="Kebutuhan proyektor, kabel extension, sound system..."
              />
            </div>
          </>
        )}
      </div>

      <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50 dark:bg-slate-900 shrink-0">
        {step === 2 && (
          <button
            type="button"
            onClick={() => setStep(1)}
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl font-bold text-slate-600 dark:text-slate-300 bg-slate-200 dark:bg-slate-800 text-xs cursor-pointer disabled:opacity-50"
          >
            Kembali
          </button>
        )}
        {step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            disabled={!isStep1Valid || isSubmitting}
            className="px-8 py-2.5 bg-[#9f1521] hover:bg-[#7a1019] text-white font-bold rounded-xl text-xs disabled:opacity-50 cursor-pointer"
          >
            Selanjutnya
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!isStep2Valid || isSubmitting || hasConflict}
            className="px-8 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs disabled:opacity-50 cursor-pointer flex items-center gap-2"
          >
            {isSubmitting && <Loader2 size={14} className="animate-spin" />}
            {isSubmitting ? "Menyimpan..." : "Kirim Reservasi"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function RoomBookingModal({
  isOpen,
  onClose,
  setCustomAlert,
  selectedRoom,
  editData,
  agendas = [],
  rooms = [],
  onSuccess,
}: RoomBookingModalProps) {
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);

  const localUserData = useMemo(() => {
    if (typeof window === "undefined") {
      return { role: "eksternal", id: null };
    }
    try {
      const storedUser =
        sessionStorage.getItem("local_user") ||
        localStorage.getItem("local_user");
      const parsed = storedUser ? JSON.parse(storedUser) : null;
      return {
        role: (parsed?.role || "eksternal").toLowerCase(),
        id: parsed?.id ? Number(parsed.id) : null,
      };
    } catch {
      return { role: "eksternal", id: null };
    }
  }, []);

  if (!isOpen) return null;

  const handleModalClose = () => {
    setShowSuccessPopup(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
        onClick={handleModalClose}
      />

      {showSuccessPopup ? (
        <div className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-[2rem] p-8 shadow-2xl flex flex-col items-center text-center space-y-4 z-10 animate-in zoom-in-95">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mb-1">
            <CheckCircle2 size={36} />
          </div>
          <div className="space-y-1">
            <h3 className="text-xl font-black text-slate-900 dark:text-white">
              Reservasi Berhasil!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Pengajuan jadwal ruangan rapat Anda telah berhasil disimpan dan
              tercatat di database.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowSuccessPopup(false);
              if (onSuccess) onSuccess();
              onClose();
            }}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold shadow-lg shadow-emerald-600/20 transition-all mt-2 cursor-pointer"
          >
            Selesai / Tutup
          </button>
        </div>
      ) : (
        <BookingFormContent
          key={editData?.id ? `edit-${editData.id}` : "new-booking"}
          onClose={handleModalClose}
          setCustomAlert={setCustomAlert}
          selectedRoom={selectedRoom}
          editData={editData}
          agendas={agendas}
          rooms={rooms}
          currentUserRole={localUserData.role}
          currentUserId={localUserData.id}
          onBookingSuccess={() => setShowSuccessPopup(true)}
        />
      )}
    </div>
  );
}
