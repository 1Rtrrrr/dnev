# Дневник самочувствия

Веб-приложение для ежедневного отслеживания здоровья: настроение, сон, симптомы, пульс, давление, температура.

## Возможности
- Регистрация и вход (у каждого свои данные).
- Записи с медполями и симптомами.
- Графики, средние показатели, сравнение периодов.
- Календарь с деталями по дням.
- Круговая диаграмма частых симптомов.
- Экспорт PDF для врача.
- Тёмная тема и мобильная вёрстка.
- Редактирование и удаление записей.

## Стек
**Фронт:** Next.js, TypeScript, Tailwind, Recharts  
**Бэк:** FastAPI, SQLAlchemy, SQLite, JWT, ReportLab

## Запуск
https://dnev-alpha.vercel.app/
ИЛИ
1. `cd backend` → `python3 -m venv venv` → `source venv/bin/activate`
2. `pip install -r requirements.txt`
3. Создай `backend/.env`: `SECRET_KEY=любая_длинная_строка`
4. `uvicorn main:app --reload --port 8000`
5. В другом терминале: `cd frontend` → `npm install`
6. Создай `frontend/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:8000`
7. `npm run dev` → открой `http://localhost:3000`


