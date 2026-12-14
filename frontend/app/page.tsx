"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer, Legend,
  PieChart, Pie, Cell,
} from "recharts";

const API = process.env.NEXT_PUBLIC_API_URL;

type Entry = {
  id: number;
  created_at: string;
  mood: number;
  energy: number;
  sleep_hours: number;
  symptoms: string;
  pulse?: number | null;
  pressure?: string | null;
  temperature?: number | null;
  meds?: string | null;
  notes?: string;
};

export default function Home() {
  const router = useRouter();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [summary, setSummary] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [today, setToday] = useState<Date | null>(null);
  const [period, setPeriod] = useState<number | null>(30);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<number>(0);
  const [calendarYear, setCalendarYear] = useState<number>(2000);
  const [dark, setDark] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    mood: 5, energy: 5, sleep_hours: 7, symptoms: "",
    pulse: "", pressure: "", temperature: "", meds: "", notes: "",
  });

  useEffect(() => {
    const now = new Date();
    setToday(now);
    setCalendarMonth(now.getMonth());
    setCalendarYear(now.getFullYear());

    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
      setDark(true);
      document.documentElement.classList.add("dark");
    }

    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
    } else {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      loadEntries();
    }
  }, [router]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  const loadEntries = async () => {
    try {
      const { data } = await axios.get(`${API}/entries`);
      setEntries(data);
    } catch (err: any) {
      if (err.response?.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
      } else {
        setMessage("Не удалось загрузить записи. Бэкенд запущен?");
      }
    }
  };

  const resetForm = () => {
    setForm({
      mood: 5, energy: 5, sleep_hours: 7, symptoms: "",
      pulse: "", pressure: "", temperature: "", meds: "", notes: "",
    });
    setEditingId(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const payload = {
        ...form,
        pulse: form.pulse ? Number(form.pulse) : null,
        temperature: form.temperature ? Number(form.temperature) : null,
        pressure: form.pressure || null,
        meds: form.meds || null,
        notes: form.notes || null,
      };
      if (editingId !== null) {
        await axios.put(`${API}/entries/${editingId}`, payload);
        setMessage("✅ Запись обновлена");
      } else {
        await axios.post(`${API}/entries`, payload);
        setMessage("✅ Запись сохранена");
      }
      resetForm();
      await loadEntries();
    } catch {
      setMessage("❌ Ошибка при сохранении");
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (e: Entry) => {
    setEditingId(e.id);
    setForm({
      mood: e.mood,
      energy: e.energy,
      sleep_hours: e.sleep_hours,
      symptoms: e.symptoms || "",
      pulse: e.pulse != null ? String(e.pulse) : "",
      pressure: e.pressure || "",
      temperature: e.temperature != null ? String(e.temperature) : "",
      meds: e.meds || "",
      notes: e.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteEntry = async (id: number) => {
    if (!confirm("Удалить запись? Это действие нельзя отменить.")) return;
    try {
      await axios.delete(`${API}/entries/${id}`);
      if (editingId === id) resetForm();
      setMessage("🗑️ Запись удалена");
      await loadEntries();
    } catch {
      setMessage("❌ Не удалось удалить запись");
    }
  };

  const getSummary = async () => {
    setSummary(""); setSummaryError("");
    try {
      const { data } = await axios.get(`${API}/ai/summary`);
      setSummary(data.summary);
    } catch (err: any) {
      setSummaryError(err?.response?.data?.detail || "Не удалось получить анализ");
    }
  };

  const downloadPdf = async () => {
    try {
      const token = localStorage.getItem("token");
      const response = await axios.get(`${API}/export/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "health_report.pdf");
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      setMessage("❌ Не удалось скачать отчёт");
    }
  };

  const chartData = [...entries].reverse().map((e) => ({
    date: new Date(e.created_at).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }),
    Настроение: e.mood,
    Энергия: e.energy,
    Сон: e.sleep_hours,
    Пульс: e.pulse ?? null,
  }));

  const avg = (arr: number[]) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  const computeAverages = (list: Entry[]) => {
    if (list.length === 0) return null;
    const moods = list.map((e) => e.mood);
    const energies = list.map((e) => e.energy);
    const sleeps = list.map((e) => e.sleep_hours);
    const pulses = list.map((e) => e.pulse).filter((v): v is number => v != null);
    return {
      count: list.length,
      mood: avg(moods),
      energy: avg(energies),
      sleep: avg(sleeps),
      pulse: pulses.length ? avg(pulses) : null,
    };
  };

  const calculateAverages = (days: number | null, now: Date) => {
    let filtered = entries;
    if (days !== null) {
      const cutoff = new Date(now);
      cutoff.setDate(cutoff.getDate() - days);
      filtered = entries.filter((e) => new Date(e.created_at) >= cutoff);
    }
    return computeAverages(filtered);
  };

  const calculatePreviousAverages = (days: number | null, now: Date) => {
    if (days === null) return null;
    const endPrev = new Date(now);
    endPrev.setDate(endPrev.getDate() - days);
    const startPrev = new Date(now);
    startPrev.setDate(startPrev.getDate() - 2 * days);
    const filtered = entries.filter((e) => {
      const d = new Date(e.created_at);
      return d >= startPrev && d < endPrev;
    });
    return computeAverages(filtered);
  };

  const formatDelta = (curr: number | null, prev: number | null, unit: string) => {
    if (curr === null || prev === null || prev === 0) return null;
    const diff = curr - prev;
    const pct = (diff / prev) * 100;
    const arrow = diff > 0 ? "↑" : diff < 0 ? "↓" : "→";
    const color = diff > 0 ? "text-green-600 dark:text-green-400" : diff < 0 ? "text-red-600 dark:text-red-400" : "text-gray-500";
    return (
      <span className={`text-xs ${color}`}>
        {arrow} {Math.abs(pct).toFixed(0)}% ({diff > 0 ? "+" : ""}{diff.toFixed(1)}{unit})
      </span>
    );
  };

  const generateCalendar = (year: number, month: number) => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = firstDay === 0 ? 6 : firstDay - 1;
    const days: { date: string; mood: number | null; day: number }[] = [];
    for (let i = 0; i < startOffset; i++) days.push({ date: "", mood: null, day: 0 });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const entry = entries.find((e) => new Date(e.created_at).toISOString().slice(0, 10) === dateStr);
      days.push({ date: dateStr, mood: entry ? entry.mood : null, day: d });
    }
    return days;
  };

  const entriesForDay = (dateStr: string) =>
    entries.filter((e) => new Date(e.created_at).toISOString().slice(0, 10) === dateStr);

  const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

  const calendarDays = today ? generateCalendar(calendarYear, calendarMonth) : [];
  const currentMonth = today ? `${monthNames[calendarMonth]} ${calendarYear}` : "";
  const averages = today ? calculateAverages(period, today) : null;
  const prevAverages = today ? calculatePreviousAverages(period, today) : null;

  const goPrevMonth = () => {
    setSelectedDay(null);
    if (calendarMonth === 0) { setCalendarMonth(11); setCalendarYear(calendarYear - 1); }
    else setCalendarMonth(calendarMonth - 1);
  };
  const goNextMonth = () => {
    setSelectedDay(null);
    if (calendarMonth === 11) { setCalendarMonth(0); setCalendarYear(calendarYear + 1); }
    else setCalendarMonth(calendarMonth + 1);
  };
  const goToday = () => {
    if (!today) return;
    setCalendarMonth(today.getMonth());
    setCalendarYear(today.getFullYear());
    setSelectedDay(null);
  };

  const symptomStats = (() => {
    let filtered = entries;
    if (period !== null && today) {
      const cutoff = new Date(today);
      cutoff.setDate(cutoff.getDate() - period);
      filtered = entries.filter((e) => new Date(e.created_at) >= cutoff);
    }
    const counts: Record<string, number> = {};
    filtered.forEach((e) => {
      if (!e.symptoms) return;
      e.symptoms.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).forEach((s) => {
        counts[s] = (counts[s] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  })();

  const PIE_COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#a855f7"];

  return (
    <main className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6 dark:text-gray-100">
      <header className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold">Дневник самочувствия</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1 text-sm sm:text-base">
            Отмечайте состояние — и следите за динамикой.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={toggleTheme}
            className="text-sm border border-gray-300 dark:border-gray-600 px-3 py-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700">
            {dark ? "☀️" : "🌙"}
          </button>
          <button onClick={downloadPdf}
            className="text-sm bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded">
            📄 Отчёт
          </button>
          <button onClick={() => { localStorage.removeItem("token"); router.push("/login"); }}
            className="text-sm text-red-500 hover:underline border border-red-500 px-3 py-2 rounded">
            Выйти
          </button>
        </div>
      </header>

      <form onSubmit={submit} className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex justify-between items-center">
          <h2 className="text-lg sm:text-xl font-semibold">
            {editingId !== null ? `Редактирование записи #${editingId}` : "Новая запись"}
          </h2>
          {editingId !== null && (
            <button type="button" onClick={resetForm}
              className="text-sm text-gray-500 hover:underline">
              Отменить
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Настроение (1–10)</span>
            <input type="range" min={1} max={10} value={form.mood}
              onChange={(e) => setForm({ ...form, mood: +e.target.value })}
              className="w-full" />
            <span className="font-bold">{form.mood}</span>
          </label>
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Энергия (1–10)</span>
            <input type="range" min={1} max={10} value={form.energy}
              onChange={(e) => setForm({ ...form, energy: +e.target.value })}
              className="w-full" />
            <span className="font-bold">{form.energy}</span>
          </label>
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Сон, часов</span>
            <input type="number" step={0.5} min={0} max={24} value={form.sleep_hours}
              onChange={(e) => setForm({ ...form, sleep_hours: +e.target.value })}
              className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Пульс (уд/мин)</span>
            <input type="number" value={form.pulse}
              onChange={(e) => setForm({ ...form, pulse: e.target.value })}
              placeholder="72"
              className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
          </label>
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Давление</span>
            <input type="text" value={form.pressure}
              onChange={(e) => setForm({ ...form, pressure: e.target.value })}
              placeholder="120/80"
              className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
          </label>
          <label className="block">
            <span className="text-sm text-gray-700 dark:text-gray-300">Температура (°C)</span>
            <input type="number" step={0.1} value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: e.target.value })}
              placeholder="36.6"
              className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
          </label>
        </div>
        <label className="block">
          <span className="text-sm text-gray-700 dark:text-gray-300">Симптомы</span>
          <input value={form.symptoms}
            onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
            placeholder="например: головная боль, усталость"
            className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
        </label>
        <label className="block">
          <span className="text-sm text-gray-700 dark:text-gray-300">Лекарства</span>
          <input type="text" value={form.meds}
            onChange={(e) => setForm({ ...form, meds: e.target.value })}
            placeholder="например: витамин D, магний"
            className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
        </label>
        <label className="block">
          <span className="text-sm text-gray-700 dark:text-gray-300">Заметки</span>
          <textarea value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="как прошёл день, что принимали"
            rows={2}
            className="w-full border dark:border-gray-600 rounded p-2 bg-white dark:bg-gray-700" />
        </label>
        <button disabled={loading}
          className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-6 py-2 rounded">
          {loading ? "Сохранение…" : editingId !== null ? "Обновить запись" : "Сохранить запись"}
        </button>
        {message && <p className="text-sm">{message}</p>}
      </form>

      <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-3">
          <h2 className="text-lg sm:text-xl font-semibold">Средние показатели</h2>
          <div className="flex gap-1 text-sm">
            {[{ label: "7 дней", val: 7 }, { label: "30 дней", val: 30 }, { label: "Всё время", val: null }].map((p) => (
              <button key={p.label} onClick={() => setPeriod(p.val)}
                className={`px-2 sm:px-3 py-1 rounded border ${
                  period === p.val
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600"
                }`}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        {!averages ? (
          <p className="text-gray-500 dark:text-gray-400">За этот период записей нет.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-blue-50 dark:bg-blue-900/30 rounded p-3">
                <div className="text-xs text-gray-600 dark:text-gray-300">Настроение</div>
                <div className="text-xl sm:text-2xl font-bold text-blue-700 dark:text-blue-300">{averages.mood.toFixed(1)}</div>
                {prevAverages && formatDelta(averages.mood, prevAverages.mood, " п.")}
                <div className="text-xs text-gray-500 dark:text-gray-400">из 10</div>
              </div>
              <div className="bg-green-50 dark:bg-green-900/30 rounded p-3">
                <div className="text-xs text-gray-600 dark:text-gray-300">Энергия</div>
                <div className="text-xl sm:text-2xl font-bold text-green-700 dark:text-green-300">{averages.energy.toFixed(1)}</div>
                {prevAverages && formatDelta(averages.energy, prevAverages.energy, " п.")}
                <div className="text-xs text-gray-500 dark:text-gray-400">из 10</div>
              </div>
              <div className="bg-purple-50 dark:bg-purple-900/30 rounded p-3">
                <div className="text-xs text-gray-600 dark:text-gray-300">Сон</div>
                <div className="text-xl sm:text-2xl font-bold text-purple-700 dark:text-purple-300">{averages.sleep.toFixed(1)}</div>
                {prevAverages && formatDelta(averages.sleep, prevAverages.sleep, " ч")}
                <div className="text-xs text-gray-500 dark:text-gray-400">часов</div>
              </div>
              <div className="bg-red-50 dark:bg-red-900/30 rounded p-3">
                <div className="text-xs text-gray-600 dark:text-gray-300">Пульс</div>
                <div className="text-xl sm:text-2xl font-bold text-red-700 dark:text-red-300">
                  {averages.pulse !== null ? averages.pulse.toFixed(0) : "—"}
                </div>
                {prevAverages && formatDelta(averages.pulse, prevAverages.pulse, " уд")}
                <div className="text-xs text-gray-500 dark:text-gray-400">уд/мин</div>
              </div>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
              Учтено записей: {averages.count}
              {prevAverages && ` · в предыдущем периоде: ${prevAverages.count}`}
            </p>
          </>
        )}
      </section>

      {symptomStats.length > 0 && (
        <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm">
          <h2 className="text-lg sm:text-xl font-semibold mb-3">Частые симптомы</h2>
          <div className="flex flex-col md:flex-row items-center gap-4">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={symptomStats} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                  {symptomStats.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <ul className="text-sm space-y-1 min-w-[160px]">
              {symptomStats.map((s, i) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}></span>
                  <span className="dark:text-gray-200">{s.name}</span>
                  <span className="text-gray-500 dark:text-gray-400">({s.value})</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            Учитываются записи за выбранный период (в блоке «Средние показатели»).
          </p>
        </section>
      )}

      <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm">
        <h2 className="text-lg sm:text-xl font-semibold mb-3">Динамика</h2>
        {chartData.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400">Пока нет записей — добавьте первую выше.</p>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={dark ? "#374151" : "#e5e7eb"} />
              <XAxis dataKey="date" stroke={dark ? "#9ca3af" : "#6b7280"} />
              <YAxis yAxisId="left" domain={[0, 10]} stroke={dark ? "#9ca3af" : "#6b7280"} />
              <YAxis yAxisId="right" orientation="right" stroke={dark ? "#9ca3af" : "#6b7280"} />
              <Tooltip contentStyle={{ background: dark ? "#1f2937" : "#fff", border: "1px solid #4b5563" }} />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="Настроение" stroke="#3b82f6" strokeWidth={2} />
              <Line yAxisId="left" type="monotone" dataKey="Энергия" stroke="#22c55e" strokeWidth={2} />
              <Line yAxisId="left" type="monotone" dataKey="Сон" stroke="#a855f7" strokeWidth={2} />
              <Line yAxisId="right" type="monotone" dataKey="Пульс" stroke="#ef4444" strokeWidth={2} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {today && (
        <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm">
          <div className="flex justify-between items-center mb-3">
            <button onClick={goPrevMonth}
              className="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-lg leading-none">
              ‹
            </button>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-xl font-semibold">Календарь: {currentMonth}</h2>
              <button onClick={goToday}
                className="text-xs px-2 py-1 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                Сегодня
              </button>
            </div>
            <button onClick={goNextMonth}
              className="px-2 py-1 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-lg leading-none">
              ›
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-500 dark:text-gray-400 mb-1">
            <div>Пн</div><div>Вт</div><div>Ср</div><div>Чт</div><div>Пт</div><div>Сб</div><div>Вс</div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((d, i) => {
              let bg = "bg-gray-100 dark:bg-gray-700";
              let text = "text-gray-400 dark:text-gray-500";
              if (d.day !== 0) {
                text = "text-gray-800 dark:text-gray-200";
                if (d.mood !== null) {
                  if (d.mood >= 7) bg = "bg-green-400";
                  else if (d.mood >= 4) bg = "bg-yellow-300";
                  else bg = "bg-red-400";
                }
              }
              const isSelected = d.day !== 0 && selectedDay === d.date;
              return (
                <div key={i} onClick={() => d.day !== 0 && setSelectedDay(d.date)}
                  className={`aspect-square flex items-center justify-center rounded text-sm font-medium ${bg} ${text} ${
                    d.day !== 0 ? "cursor-pointer hover:opacity-80" : ""
                  } ${isSelected ? "ring-2 ring-blue-600" : ""}`}
                  title={d.mood !== null ? `Настроение: ${d.mood}/10` : ""}>
                  {d.day !== 0 ? d.day : ""}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-3 text-xs mt-3 text-gray-600 dark:text-gray-300">
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-green-400 rounded"></span> хорошо (7–10)</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-yellow-300 rounded"></span> средне (4–6)</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-red-400 rounded"></span> плохо (1–3)</span>
          </div>

          {selectedDay && (
            <div className="mt-4 border-t dark:border-gray-700 pt-3">
              <h3 className="font-semibold text-sm mb-2">
                Записи за {selectedDay.split("-").reverse().join(".")}
              </h3>
              {entriesForDay(selectedDay).length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 text-sm">Записей в этот день нет.</p>
              ) : (
                <ul className="space-y-2">
                  {entriesForDay(selectedDay).map((e) => (
                    <li key={e.id} className="bg-gray-50 dark:bg-gray-700 rounded p-3 text-sm">
                      <div className="flex flex-col sm:flex-row sm:justify-between">
                        <span className="font-medium">
                          {new Date(e.created_at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400">
                          настроение {e.mood}/10 · энергия {e.energy}/10 · сон {e.sleep_hours}ч
                        </span>
                      </div>
                      {e.symptoms && <div className="text-gray-700 dark:text-gray-300 mt-1">Симптомы: {e.symptoms}</div>}
                      <div className="text-gray-600 dark:text-gray-400 text-xs mt-1">
                        {e.pulse && <span className="mr-2">Пульс: {e.pulse}</span>}
                        {e.pressure && <span className="mr-2">Давление: {e.pressure}</span>}
                        {e.temperature && <span className="mr-2">Темп.: {e.temperature}°C</span>}
                        {e.meds && <span className="mr-2">Лекарства: {e.meds}</span>}
                      </div>
                      {e.notes && <div className="text-gray-500 dark:text-gray-400 italic mt-1">{e.notes}</div>}
                      <div className="flex gap-2 mt-2">
                        <button onClick={() => startEdit(e)}
                          className="text-xs px-2 py-1 rounded border border-blue-400 text-blue-600 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30">
                          ✏️ Изменить
                        </button>
                        <button onClick={() => deleteEntry(e.id)}
                          className="text-xs px-2 py-1 rounded border border-red-400 text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30">
                          🗑️ Удалить
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-lg sm:text-xl font-semibold">ИИ-анализ</h2>
        <p className="text-gray-600 dark:text-gray-400 text-sm">
          Нажмите — ИИ посмотрит последние записи и найдёт паттерны. Это не медицинская рекомендация.
        </p>
        <button onClick={getSummary}
          className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white px-6 py-2 rounded">
          🤖 Получить анализ
        </button>
        {summaryError && <p className="text-red-600 text-sm">{summaryError}</p>}
        {summary && <div className="whitespace-pre-wrap bg-purple-50 dark:bg-purple-900/30 p-4 rounded text-sm">{summary}</div>}
      </section>

       <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4 sm:p-5 shadow-sm">
        <h2 className="text-lg sm:text-xl font-semibold mb-3">Последние записи</h2>
        {entries.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400">Записей пока нет.</p>
        ) : (
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="border-b dark:border-gray-700 pb-2 text-sm">
                <div className="flex flex-col sm:flex-row sm:justify-between">
                  <span className="font-medium">{new Date(e.created_at).toLocaleString("ru-RU")}</span>
                  <span className="text-gray-500 dark:text-gray-400">
                    настроение {e.mood}/10 · энергия {e.energy}/10 · сон {e.sleep_hours}ч
                  </span>
                </div>
                {e.symptoms && <div className="text-gray-700 dark:text-gray-300">Симптомы: {e.symptoms}</div>}
                <div className="text-gray-600 dark:text-gray-400 text-xs mt-1">
                  {e.pulse && <span className="mr-2">Пульс: {e.pulse}</span>}
                  {e.pressure && <span className="mr-2">Давление: {e.pressure}</span>}
                  {e.temperature && <span className="mr-2">Темп.: {e.temperature}°C</span>}
                  {e.meds && <span className="mr-2">Лекарства: {e.meds}</span>}
                </div>
                {e.notes && <div className="text-gray-500 dark:text-gray-400 italic">{e.notes}</div>}
                <div className="flex gap-2 mt-2">
                  <button onClick={() => startEdit(e)}
                    className="text-xs px-2 py-1 rounded border border-blue-400 text-blue-600 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30">
                    ✏️ Изменить
                  </button>
                  <button onClick={() => deleteEntry(e.id)}
                    className="text-xs px-2 py-1 rounded border border-red-400 text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30">
                    🗑️ Удалить
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}