"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
  LineChart, Line, XAxis, YAxis, Tooltip,
  CartesianGrid, ResponsiveContainer, Legend,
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
  const [form, setForm] = useState({
    mood: 5,
    energy: 5,
    sleep_hours: 7,
    symptoms: "",
    pulse: "",
    pressure: "",
    temperature: "",
    meds: "",
    notes: "",
  });

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
    } else {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      loadEntries();
    }
  }, [router]);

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
      await axios.post(`${API}/entries`, payload);
      setForm({
        mood: 5, energy: 5, sleep_hours: 7, symptoms: "",
        pulse: "", pressure: "", temperature: "", meds: "", notes: "",
      });
      setMessage("✅ Запись сохранена");
      await loadEntries();
    } catch {
      setMessage("❌ Ошибка при сохранении");
    } finally {
      setLoading(false);
    }
  };

  const getSummary = async () => {
    setSummary("");
    setSummaryError("");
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
    date: new Date(e.created_at).toLocaleDateString("ru-RU", {
      day: "2-digit", month: "2-digit",
    }),
    Настроение: e.mood,
    Энергия: e.energy,
    Сон: e.sleep_hours,
  }));

  return (
    <main className="max-w-3xl mx-auto p-6 space-y-6">
      <header className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Дневник самочувствия</h1>
          <p className="text-gray-600 mt-1">Отмечайте состояние — и следите за динамикой.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={downloadPdf}
            className="text-sm bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded"
          >
            📄 Скачать отчёт
          </button>
          <button
            onClick={() => { localStorage.removeItem("token"); router.push("/login"); }}
            className="text-sm text-red-500 hover:underline border border-red-500 px-3 py-1 rounded"
          >
            Выйти
          </button>
        </div>
      </header>

      <form onSubmit={submit} className="bg-white border rounded-lg p-5 space-y-4 shadow-sm">
        <h2 className="text-xl font-semibold">Новая запись</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-sm text-gray-700">Настроение (1–10)</span>
            <input type="range" min={1} max={10} value={form.mood}
              onChange={(e) => setForm({ ...form, mood: +e.target.value })}
              className="w-full" />
            <span className="font-bold">{form.mood}</span>
          </label>
          <label className="block">
            <span className="text-sm text-gray-700">Энергия (1–10)</span>
            <input type="range" min={1} max={10} value={form.energy}
              onChange={(e) => setForm({ ...form, energy: +e.target.value })}
              className="w-full" />
            <span className="font-bold">{form.energy}</span>
          </label>
          <label className="block">
            <span className="text-sm text-gray-700">Сон, часов</span>
            <input type="number" step={0.5} min={0} max={24} value={form.sleep_hours}
              onChange={(e) => setForm({ ...form, sleep_hours: +e.target.value })}
              className="w-full border rounded p-2" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-sm text-gray-700">Пульс (уд/мин)</span>
            <input type="number" value={form.pulse}
              onChange={(e) => setForm({ ...form, pulse: e.target.value })}
              placeholder="72"
              className="w-full border rounded p-2" />
          </label>
          <label className="block">
            <span className="text-sm text-gray-700">Давление</span>
            <input type="text" value={form.pressure}
              onChange={(e) => setForm({ ...form, pressure: e.target.value })}
              placeholder="120/80"
              className="w-full border rounded p-2" />
          </label>
          <label className="block">
            <span className="text-sm text-gray-700">Температура (°C)</span>
            <input type="number" step={0.1} value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: e.target.value })}
              placeholder="36.6"
              className="w-full border rounded p-2" />
          </label>
        </div>

        <label className="block">
          <span className="text-sm text-gray-700">Симптомы</span>
          <input value={form.symptoms}
            onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
            placeholder="например: головная боль, усталость"
            className="w-full border rounded p-2" />
        </label>

        <label className="block">
          <span className="text-sm text-gray-700">Лекарства</span>
          <input type="text" value={form.meds}
            onChange={(e) => setForm({ ...form, meds: e.target.value })}
            placeholder="например: витамин D, магний"
            className="w-full border rounded p-2" />
        </label>

        <label className="block">
          <span className="text-sm text-gray-700">Заметки</span>
          <textarea value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="как прошёл день, что принимали"
            rows={2}
            className="w-full border rounded p-2" />
        </label>

        <button disabled={loading}
          className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-6 py-2 rounded">
          {loading ? "Сохранение…" : "Сохранить запись"}
        </button>
        {message && <p className="text-sm">{message}</p>}
      </form>

      <section className="bg-white border rounded-lg p-5 shadow-sm">
        <h2 className="text-xl font-semibold mb-3">Динамика</h2>
        {chartData.length === 0 ? (
          <p className="text-gray-500">Пока нет записей — добавьте первую выше.</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis domain={[0, 10]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="Настроение" stroke="#3b82f6" strokeWidth={2} />
              <Line type="monotone" dataKey="Энергия" stroke="#22c55e" strokeWidth={2} />
              <Line type="monotone" dataKey="Сон" stroke="#a855f7" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      <section className="bg-white border rounded-lg p-5 shadow-sm space-y-3">
        <h2 className="text-xl font-semibold">ИИ-анализ</h2>
        <p className="text-gray-600 text-sm">
          Нажмите — ИИ посмотрит последние записи и найдёт паттерны. Это не медицинская рекомендация.
        </p>
        <button onClick={getSummary}
          className="bg-purple-600 hover:bg-purple-700 text-white px-6 py-2 rounded">
          🤖 Получить анализ
        </button>
        {summaryError && <p className="text-red-600 text-sm">{summaryError}</p>}
        {summary && (
          <div className="whitespace-pre-wrap bg-purple-50 p-4 rounded text-sm">{summary}</div>
        )}
      </section>

      <section className="bg-white border rounded-lg p-5 shadow-sm">
        <h2 className="text-xl font-semibold mb-3">Последние записи</h2>
        {entries.length === 0 ? (
          <p className="text-gray-500">Записей пока нет.</p>
        ) : (
          <ul className="space-y-2">
            {entries.map((e) => (
              <li key={e.id} className="border-b pb-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium">{new Date(e.created_at).toLocaleString("ru-RU")}</span>
                  <span className="text-gray-500">
                    настроение {e.mood}/10 · энергия {e.energy}/10 · сон {e.sleep_hours}ч
                  </span>
                </div>
                {e.symptoms && <div className="text-gray-700">Симптомы: {e.symptoms}</div>}
                <div className="text-gray-600 text-xs mt-1">
                  {e.pulse && <span className="mr-2">Пульс: {e.pulse}</span>}
                  {e.pressure && <span className="mr-2">Давление: {e.pressure}</span>}
                  {e.temperature && <span className="mr-2">Темп.: {e.temperature}°C</span>}
                  {e.meds && <span className="mr-2">Лекарства: {e.meds}</span>}
                </div>
                {e.notes && <div className="text-gray-500 italic">{e.notes}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
