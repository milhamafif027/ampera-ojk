"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Room, Agenda, StatusPengajuan } from "@/types";
import { getSmartStatus } from "@/lib/utils";
import RoomBookingModal from "@/components/dashboard/RoomBookingModal";
import RoomCard from "@/components/dashboard/RoomCard";
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  X,
  Save,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Users,
} from "lucide-react";

interface LocalUser {
  id: number;
  name: string;
  email: string;
  role: string;
  nip?: string;
}

interface ExtendedAgenda extends Agenda {
  endDate?: string;
}

const cleanText = (text: any): string => {
  if (!text) return "";
  const str = String(text);
  if (str.includes("[cite")) {
    return str.split("[cite")[0].trim();
  }
  return str.trim().replace(/\s+/g, " ");
};

const normalizeRoomName = (name: any): string => cleanText(name).toLowerCase();

const isSameRoomName = (aName: any, bName: any): boolean => {
  const normA = normalizeRoomName(aName);
  const normB = normalizeRoomName(bName);
  if (!normA || !normB) return false;
  return normA === normB || normA.includes(normB) || normB.includes(normA);
};

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function RuanganPage() {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [agendas, setAgendas] = useState<ExtendedAgenda[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCapacity, setFilterCapacity] = useState<number | "">("");
  const [isLoading, setIsLoading] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [selectedRoomForBooking, setSelectedRoomForBooking] =
    useState<Room | null>(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<any>(null);

  const [customAlert, setCustomAlert] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "error" | "success";
  }>({
    isOpen: false,
    title: "",
    message: "",
    type: "error",
  });

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [roomsRes, agendasRes] = await Promise.allSettled([
        fetch("/api/ruangan", { cache: "no-store" }).then(async (res) => ({
          ok: res.ok,
          body: await res.json(),
        })),
        fetch("/api/agendas", { cache: "no-store" }).then(async (res) => ({
          ok: res.ok,
          body: await res.json(),
        })),
      ]);

      if (
        roomsRes.status === "fulfilled" &&
        roomsRes.value.ok &&
        Array.isArray(roomsRes.value.body?.data)
      ) {
        const mappedRooms: Room[] = roomsRes.value.body.data.map((r: any) => {
          let parsedImgs: string[] = [];
          try {
            parsedImgs = r.imgs ? JSON.parse(r.imgs) : [];
          } catch {
            parsedImgs = [];
          }

          const rawName = cleanText(r.name);
          const rawCapacity = cleanText(r.capacity || "30 Orang");

          return {
            id: String(r.id),
            name: rawName,
            capacity: rawCapacity,
            type:
              r.type ||
              (rawName.toLowerCase().includes("ballroom")
                ? "pertemuan"
                : "rapat"),
            imgs: Array.isArray(parsedImgs) ? parsedImgs.filter(Boolean) : [],
            description:
              cleanText(r.description) ||
              "Perlengkapan: Proyektor | Sound System | AC",
            layout: cleanText(r.layout) || "Theater",
            floor: cleanText(r.floor) || "2",
          };
        });
        setRooms(mappedRooms);
      } else {
        setRooms([]);
      }

      if (
        agendasRes.status === "fulfilled" &&
        agendasRes.value.ok &&
        Array.isArray(agendasRes.value.body?.data)
      ) {
        const mappedAgendas: ExtendedAgenda[] = agendasRes.value.body.data
          .filter((item: any) => {
            if (!item || typeof item !== "object") return false;
            const st = String(item.status || "")
              .trim()
              .toLowerCase();
            return st !== "ditolak" && st !== "dibatalkan";
          })
          .map((item: any) => {
            const formattedDate = item.date
              ? String(item.date).slice(0, 10)
              : "";
            const rawEndDate = item.end_date
              ? String(item.end_date).slice(0, 10)
              : formattedDate;
            const formattedEndDate =
              rawEndDate && (!formattedDate || rawEndDate >= formattedDate)
                ? rawEndDate
                : formattedDate;

            let formattedTime = "";
            if (item.start_time && item.end_time) {
              const startStr = String(item.start_time);
              const endStr = String(item.end_time);

              const cleanStart = startStr.includes("T")
                ? startStr.split("T")[1]
                : startStr;
              const cleanEnd = endStr.includes("T")
                ? endStr.split("T")[1]
                : endStr;

              formattedTime = `${cleanStart.slice(0, 5)} - ${cleanEnd.slice(0, 5)}`;
            } else {
              formattedTime = item.time || "08:00 - 17:00";
            }

            const agendaItem = {
              id: String(item.id),
              title: cleanText(item.title),
              date: formattedDate,
              endDate: formattedEndDate,
              time: formattedTime,
              room: cleanText(item.room_name || item.room || "Ruang Rapat OJK"),
              pic: cleanText(item.pic || "Pegawai OJK"),
              dept: cleanText(item.dept || "OJK Sumsel"),
              status: item.status || "Pending",
              user_id: item.user_id || null,
            };

            return {
              ...agendaItem,
              smartStatus: getSmartStatus(agendaItem) as StatusPengajuan,
            };
          });

        setAgendas(mappedAgendas);
      }
    } catch (error) {
      console.error("Gagal mengambil data:", error);
      setRooms([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const initData = async () => {
      const storedUser = sessionStorage.getItem("local_user");
      if (storedUser && !isCancelled) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (err) {
          console.error("Gagal membaca session user:", err);
        }
      }
      if (!isCancelled) {
        await fetchData();
      }
    };

    initData();

    return () => {
      isCancelled = true;
    };
  }, [fetchData]);

  const isAdmin = user?.role === "admin";

  const sortedRooms = useMemo(() => {
    return [...rooms].sort((a, b) => a.name.localeCompare(b.name));
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return sortedRooms.filter((r) => {
      const matchesSearch =
        r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.capacity.toLowerCase().includes(searchTerm.toLowerCase());

      let matchesCapacity = true;
      if (filterCapacity !== "" && r.capacity) {
        const numbers = String(r.capacity).match(/\d+/g);
        if (numbers && numbers.length > 0) {
          const maxCapacity = Math.max(...numbers.map(Number));
          matchesCapacity = maxCapacity >= Number(filterCapacity);
        }
      }

      return matchesSearch && matchesCapacity;
    });
  }, [sortedRooms, searchTerm, filterCapacity]);

  const conferenceRooms = useMemo(
    () =>
      filteredRooms.filter(
        (r: any) =>
          r.type === "pertemuan" ||
          r.type === "auditorium" ||
          r.name.toLowerCase().includes("komunal") ||
          r.name.toLowerCase().includes("ballroom") ||
          r.name.toLowerCase().includes("auditorium"),
      ),
    [filteredRooms],
  );

  const meetingRooms = useMemo(
    () => filteredRooms.filter((r: any) => !conferenceRooms.includes(r)),
    [filteredRooms, conferenceRooms],
  );

  const getRoomLiveStatus = useCallback(
    (roomName: string) => {
      const todayIso = getLocalTodayIso();
      const activeAgenda = agendas.find((a) => {
        const start = a.date ? a.date.slice(0, 10) : "";
        const end = a.endDate ? a.endDate.slice(0, 10) : start;
        const isInDateRange =
          Boolean(start) && todayIso >= start && todayIso <= end;

        return (
          isSameRoomName(a.room, roomName) &&
          (a.smartStatus === "Sedang Berlangsung" || isInDateRange)
        );
      });

      return activeAgenda && activeAgenda.smartStatus === "Sedang Berlangsung"
        ? { isUsed: true, agenda: activeAgenda }
        : { isUsed: false };
    },
    [agendas],
  );

  const handleOpenBooking = (room?: Room) => {
    if (room) setSelectedRoomForBooking(room);
    setIsBookingOpen(true);
  };

  const handleOpenAddModal = () => {
    setEditingRoom({
      id: "",
      name: "",
      capacity: "",
      type: "pertemuan",
      floor: "2",
      layout: "Theater",
      description: "",
      imgs: [],
      newFiles: [],
    });
    setIsEditModalOpen(true);
  };

  const handleOpenEditModal = (room: any) => {
    setEditingRoom({
      ...room,
      name: cleanText(room.name),
      capacity: cleanText(room.capacity),
      description: cleanText(room.description),
      floor: cleanText(room.floor) || "2",
      layout: cleanText(room.layout) || "Theater",
      imgs:
        room.imgs && room.imgs.length > 0 ? [...room.imgs].filter(Boolean) : [],
      newFiles: [],
    });
    setIsEditModalOpen(true);
  };

  const handleDeleteRoom = async (roomId: string | number) => {
    try {
      const res = await fetch(`/api/ruangan?id=${roomId}`, {
        method: "DELETE",
      });
      const result = await res.json();
      if (res.ok) {
        await fetchData();
        setCustomAlert({
          isOpen: true,
          title: "Berhasil!",
          message: "Ruangan berhasil dihapus dari sistem.",
          type: "success",
        });
      } else {
        setCustomAlert({
          isOpen: true,
          title: "Gagal!",
          message: result.error || "Gagal menghapus ruangan.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Gagal menghapus ruangan:", error);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;

    const currentImgs = editingRoom.imgs
      ? editingRoom.imgs.filter(Boolean)
      : [];

    const existingImgs = currentImgs.filter(
      (img: string) =>
        typeof img === "string" &&
        img.trim() !== "" &&
        !img.startsWith("blob:"),
    );

    const totalImagesCount =
      existingImgs.length + (editingRoom.newFiles?.length || 0);

    if (totalImagesCount === 0) {
      setCustomAlert({
        isOpen: true,
        title: "Perhatian",
        message: "Harap sertakan minimal 1 foto untuk ruangan ini.",
        type: "error",
      });
      return;
    }

    setIsSubmitting(true);

    const formData = new FormData();
    if (editingRoom.id) formData.append("id", String(editingRoom.id));
    formData.append("name", cleanText(editingRoom.name));
    formData.append("capacity", cleanText(editingRoom.capacity));
    formData.append("description", cleanText(editingRoom.description));
    formData.append("type", cleanText(editingRoom.type || "rapat"));
    formData.append("floor", cleanText(editingRoom.floor || "2"));
    formData.append("layout", cleanText(editingRoom.layout || "Theater"));
    formData.append("status", cleanText(editingRoom.status || "Tersedia"));

    formData.append("existingImgs", JSON.stringify(existingImgs));

    if (editingRoom.newFiles && editingRoom.newFiles.length > 0) {
      editingRoom.newFiles.forEach((file: File) => {
        formData.append("images", file);
      });
    }

    try {
      const method = editingRoom.id ? "PUT" : "POST";
      const res = await fetch("/api/ruangan", {
        method: method,
        body: formData,
      });

      const result = await res.json();

      if (res.ok && result.success) {
        setIsEditModalOpen(false);
        await fetchData();
        setCustomAlert({
          isOpen: true,
          title: "Berhasil!",
          message: result.message || "Data ruangan berhasil disimpan.",
          type: "success",
        });
      } else {
        setCustomAlert({
          isOpen: true,
          title: "Gagal!",
          message: result.error || "Gagal menyimpan data ruangan.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Gagal menyimpan data:", error);
      setCustomAlert({
        isOpen: true,
        title: "Terjadi Kesalahan",
        message: "Koneksi ke server bermasalah.",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveImage = (index: number) => {
    setEditingRoom((prev: any) => {
      const cleanImgs = prev.imgs ? prev.imgs.filter(Boolean) : [];
      const newImgs = cleanImgs.filter((_: any, i: number) => i !== index);
      return { ...prev, imgs: newImgs };
    });
  };

  return (
    <div className="space-y-6 pb-12 px-2 sm:px-4 lg:px-6 max-w-7xl mx-auto w-full">
      <style jsx>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
          height: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(159, 21, 33, 0.25);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(159, 21, 33, 0.6);
        }
      `}</style>

      {/* POPUP ALERT */}
      {customAlert.isOpen && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-sm w-full shadow-2xl text-center space-y-4 border border-slate-100 dark:border-slate-800">
            <div
              className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
                customAlert.type === "success"
                  ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
                  : "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
              }`}
            >
              {customAlert.type === "success" ? (
                <CheckCircle2 size={28} />
              ) : (
                <AlertCircle size={28} />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="font-extrabold text-slate-900 dark:text-white text-base">
                {customAlert.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {customAlert.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setCustomAlert({
                  isOpen: false,
                  title: "",
                  message: "",
                  type: "success",
                })
              }
              className={`w-full py-2.5 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer shadow-sm ${
                customAlert.type === "success"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              OK, Mengerti
            </button>
          </div>
        </div>
      )}

      {/* HEADER BAR */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="text-[#9f1521] shrink-0" size={22} /> Katalog
            Ruang Pertemuan & Rapat
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            Kelola dan lihat daftar ketersediaan ruang pertemuan serta rapat di
            Gedung OJK Sumsel.
          </p>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex-wrap sm:flex-nowrap justify-between">
          <button
            onClick={fetchData}
            className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
            title="Refresh Data"
          >
            <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} />
          </button>

          <div className="flex items-center gap-2 flex-1 justify-end flex-wrap sm:flex-nowrap">
            {isAdmin && (
              <button
                onClick={handleOpenAddModal}
                className="flex-1 sm:flex-initial px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer whitespace-nowrap"
              >
                <Plus size={16} /> Tambah Ruangan
              </button>
            )}

            <button
              onClick={() => handleOpenBooking()}
              className="flex-1 sm:flex-initial px-4 py-2.5 bg-[#9f1521] hover:bg-[#7a1019] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-rose-900/10 cursor-pointer whitespace-nowrap"
            >
              <Plus size={16} /> Reservasi Ruangan
            </button>
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            placeholder="Cari nama ruangan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] text-slate-800 dark:text-slate-100 shadow-sm"
          />
        </div>

        <div className="relative w-full sm:w-56">
          <Users
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="number"
            min="1"
            placeholder="Filter Jumlah Orang..."
            value={filterCapacity}
            onChange={(e) =>
              setFilterCapacity(
                e.target.value === "" ? "" : Number(e.target.value),
              )
            }
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] text-slate-800 dark:text-slate-100 shadow-sm"
          />
        </div>
      </div>

      {/* SECTION 1: RUANGAN PERTEMUAN */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
            Ruangan Pertemuan ({conferenceRooms.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            [1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-slate-900 rounded-2xl h-64 animate-pulse border border-slate-200 dark:border-slate-800 w-full"
              />
            ))
          ) : conferenceRooms.length > 0 ? (
            conferenceRooms.map((room: any) => (
              <div key={room.id} className="w-full">
                <RoomCard
                  room={room}
                  isAdmin={isAdmin}
                  user={user}
                  getRoomLiveStatus={getRoomLiveStatus}
                  handleOpenBooking={handleOpenBooking}
                  handleOpenEditModal={handleOpenEditModal}
                  handleDeleteRoom={handleDeleteRoom}
                  agendas={agendas}
                />
              </div>
            ))
          ) : (
            <div className="col-span-full py-8 text-center text-xs text-slate-400 italic bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Tidak ada data ruangan pertemuan yang sesuai dengan filter.
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: RUANGAN RAPAT */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-600"></span>
            Ruangan Rapat ({meetingRooms.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            [1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-slate-900 rounded-2xl h-64 animate-pulse border border-slate-200 dark:border-slate-800 w-full"
              />
            ))
          ) : meetingRooms.length > 0 ? (
            meetingRooms.map((room: any) => (
              <div key={room.id} className="w-full">
                <RoomCard
                  room={room}
                  isAdmin={isAdmin}
                  user={user}
                  getRoomLiveStatus={getRoomLiveStatus}
                  handleOpenBooking={handleOpenBooking}
                  handleOpenEditModal={handleOpenEditModal}
                  handleDeleteRoom={handleDeleteRoom}
                  agendas={agendas}
                />
              </div>
            ))
          ) : (
            <div className="col-span-full py-8 text-center text-xs text-slate-400 italic bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Tidak ada data ruangan rapat yang sesuai dengan filter.
            </div>
          )}
        </div>
      </div>

      {/* MODAL TAMBAH / EDIT DATA RUANGAN */}
      {isEditModalOpen && editingRoom && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl space-y-4 my-auto">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-[#9f1521]">
                  PENGATURAN RUANGAN
                </span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                  {editingRoom.id
                    ? `Edit Ruangan: ${editingRoom.name}`
                    : "Tambah Ruangan Baru"}
                </h3>
              </div>
              <button
                disabled={isSubmitting}
                onClick={() => setIsEditModalOpen(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              className="space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar pr-1"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Ruangan
                </label>
                <input
                  type="text"
                  value={editingRoom.name}
                  onChange={(e) =>
                    setEditingRoom({ ...editingRoom, name: e.target.value })
                  }
                  required
                  disabled={isSubmitting}
                  placeholder="Contoh: Ballroom Sriwidjaja"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kapasitas Ruangan
                  </label>
                  <input
                    type="text"
                    value={editingRoom.capacity}
                    onChange={(e) =>
                      setEditingRoom({
                        ...editingRoom,
                        capacity: e.target.value,
                      })
                    }
                    required
                    disabled={isSubmitting}
                    placeholder="Contoh: 80 - 500 Orang"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tipe / Kategori
                  </label>
                  <select
                    value={editingRoom.type || "pertemuan"}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, type: e.target.value })
                    }
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50 cursor-pointer"
                  >
                    <option value="pertemuan">
                      Ruangan Pertemuan / Ballroom
                    </option>
                    <option value="rapat">Ruangan Rapat</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Lantai
                  </label>
                  <input
                    type="text"
                    value={editingRoom.floor || ""}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, floor: e.target.value })
                    }
                    disabled={isSubmitting}
                    placeholder="Contoh: 2 atau 3"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Layout Ruangan
                  </label>
                  <select
                    value={editingRoom.layout || "Theater"}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      setEditingRoom({ ...editingRoom, layout: e.target.value })
                    }
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50 cursor-pointer"
                  >
                    <option value="Theater">Theater</option>
                    <option value="Klasikal">Klasikal</option>
                    <option value="U-Shape">U-Shape</option>
                    <option value="Round Table">Round Table</option>
                    <option value="Ruang Rapat">Ruang Rapat</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Fasilitas / Deskripsi
                </label>
                <textarea
                  rows={3}
                  value={editingRoom.description || ""}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    setEditingRoom({
                      ...editingRoom,
                      description: e.target.value,
                    })
                  }
                  placeholder="Kapasitas disesuaikan dengan layout yakni Theater (500 Orang), dll..."
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:border-[#9f1521] disabled:opacity-50 resize-none"
                />
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Galeri Foto Ruangan
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Maksimal ukuran file: <strong>2 MB</strong> per foto
                    </span>
                  </div>
                  <label
                    className={`px-3 py-1.5 bg-[#9f1521] hover:bg-[#7a1019] text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm w-fit transition-colors ${
                      isSubmitting
                        ? "opacity-50 cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    <Upload size={13} /> Pilih Foto
                    <input
                      type="file"
                      accept="image/jpeg, image/png, image/jpg, image/webp"
                      multiple
                      disabled={isSubmitting}
                      onChange={(e) => {
                        const files = e.target.files;
                        if (!files || files.length === 0) return;

                        const MAX_SIZE_MB = 2;
                        const validFiles: File[] = [];
                        let hasErrorSize = false;

                        Array.from(files).forEach((file) => {
                          const sizeInMB = file.size / (1024 * 1024);
                          if (sizeInMB > MAX_SIZE_MB) {
                            hasErrorSize = true;
                          } else {
                            validFiles.push(file);
                          }
                        });

                        if (hasErrorSize) {
                          setCustomAlert({
                            isOpen: true,
                            title: "Ukuran File Terlalu Besar",
                            message: `Beberapa file melebihi batas maksimal ${MAX_SIZE_MB} MB dan tidak diikutkan.`,
                            type: "error",
                          });
                        }

                        if (validFiles.length > 0) {
                          const previewUrls = validFiles.map((file) =>
                            URL.createObjectURL(file),
                          );
                          setEditingRoom((prev: any) => ({
                            ...prev,
                            imgs: [...(prev.imgs || []), ...previewUrls].filter(
                              Boolean,
                            ),
                            newFiles: [...(prev.newFiles || []), ...validFiles],
                          }));
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {editingRoom.imgs &&
                  editingRoom.imgs.filter(Boolean).length > 0 ? (
                    editingRoom.imgs
                      .filter(Boolean)
                      .map((imgSrc: string, idx: number) => (
                        <div
                          key={idx}
                          className="relative h-20 rounded-xl overflow-hidden border bg-slate-950"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={imgSrc}
                            alt="Preview"
                            width={120}
                            height={80}
                            loading="lazy"
                            className="w-full h-full object-cover opacity-90"
                          />
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleRemoveImage(idx)}
                            className="absolute top-1 right-1 p-1 bg-rose-600 text-white rounded-lg shadow-md cursor-pointer disabled:opacity-50"
                            title="Hapus Foto"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))
                  ) : (
                    <div className="col-span-2 sm:col-span-3 py-6 text-center text-xs text-slate-400 italic bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-1">
                      <span>Belum ada foto yang dipilih.</span>
                      <span className="text-[10px] text-rose-600 font-bold">
                        Wajib menyertakan minimal 1 foto ruangan.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsEditModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#9f1521] hover:bg-[#7a1019] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-75 transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} /> Simpan Perubahan
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RoomBookingModal
        key={selectedRoomForBooking?.id || "new-booking"}
        isOpen={isBookingOpen}
        onClose={() => {
          setIsBookingOpen(false);
          setSelectedRoomForBooking(null);
        }}
        selectedRoom={selectedRoomForBooking}
        rooms={rooms}
        agendas={agendas}
        onSuccess={fetchData}
        setCustomAlert={(alert: any) => setCustomAlert(alert)}
      />
    </div>
  );
}
