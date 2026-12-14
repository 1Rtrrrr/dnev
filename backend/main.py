import os
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from database import Base, engine, get_db
import models, schemas, auth
from fastapi.responses import StreamingResponse
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.lib.units import cm
from io import BytesIO
from datetime import datetime
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

pdfmetrics.registerFont(TTFont('DejaVu', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Health Diary API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
security = HTTPBearer()

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security), db: Session = Depends(get_db)):
    token = credentials.credentials
    try:
        payload = jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id_str = payload.get("sub")
        if user_id_str is None:
            raise HTTPException(status_code=401, detail="Неверный токен")
        user_id = int(user_id_str)
    except (JWTError, ValueError):
        raise HTTPException(status_code=401, detail="Неверный или истёкший токен")

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")
    return user

def get_openai_client():
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        raise HTTPException(503, "OPENROUTER_API_KEY не настроен")
    from openai import OpenAI
    return OpenAI(api_key=key, base_url="https://openrouter.ai/api/v1")

@app.get("/")
def root():
    return {"status": "ok", "service": "Health Diary"}

@app.post("/register", response_model=schemas.UserOut)
def register(user: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.query(models.User).filter_by(email=user.email).first():
        raise HTTPException(400, "Email уже занят")
    u = models.User(email=user.email, hashed_password=auth.hash_password(user.password))
    db.add(u); db.commit(); db.refresh(u)
    return u

@app.post("/login")
def login(user: schemas.UserCreate, db: Session = Depends(get_db)):
    u = db.query(models.User).filter_by(email=user.email).first()
    if not u or not auth.verify_password(user.password, u.hashed_password):
        raise HTTPException(401, "Неверные данные")
    return {"access_token": auth.create_token(u.id), "token_type": "bearer"}

@app.post("/entries", response_model=schemas.EntryOut)
def create_entry(entry: schemas.EntryCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    e = models.Entry(user_id=current_user.id, **entry.model_dump())
    db.add(e); db.commit(); db.refresh(e)
    return e

@app.get("/entries", response_model=list[schemas.EntryOut])
def list_entries(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.Entry).filter(models.Entry.user_id == current_user.id).order_by(models.Entry.created_at.desc()).all()

# --- НОВОЕ: обновление записи ---
@app.put("/entries/{entry_id}", response_model=schemas.EntryOut)
def update_entry(entry_id: int, entry: schemas.EntryCreate, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    e = db.query(models.Entry).filter(models.Entry.id == entry_id, models.Entry.user_id == current_user.id).first()
    if not e:
        raise HTTPException(404, "Запись не найдена")
    for key, value in entry.model_dump().items():
        setattr(e, key, value)
    db.commit(); db.refresh(e)
    return e

# --- НОВОЕ: удаление записи ---
@app.delete("/entries/{entry_id}")
def delete_entry(entry_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    e = db.query(models.Entry).filter(models.Entry.id == entry_id, models.Entry.user_id == current_user.id).first()
    if not e:
        raise HTTPException(404, "Запись не найдена")
    db.delete(e); db.commit()
    return {"detail": "Запись удалена"}

@app.get("/ai/summary")
def ai_summary(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    entries = db.query(models.Entry).filter(models.Entry.user_id == current_user.id).order_by(models.Entry.created_at.desc()).limit(30).all()
    if not entries:
        raise HTTPException(400, "Нет данных")
    text = "\n".join(
        f"{e.created_at:%Y-%m-%d}: настроение {e.mood}/10, энергия {e.energy}/10, "
        f"сон {e.sleep_hours}ч, симптомы: {e.symptoms}, заметки: {e.notes or '-'}"
        for e in entries
    )
    prompt = (
        "Ты — помощник дневника самочувствия. НЕ ставь диагнозы. "
        "Кратко (5-7 пунктов) опиши паттерны и на что обратить внимание. "
        "В конце добавь, что это не медицинская рекомендация.\n\nДанные:\n" + text
    )
    client = get_openai_client()
    resp = client.chat.completions.create(
        model="openrouter/free",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
    )
    return {"summary": resp.choices[0].message.content}

@app.get("/export/pdf")
def export_pdf(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    entries = db.query(models.Entry).filter(models.Entry.user_id == current_user.id).order_by(models.Entry.created_at.desc()).limit(30).all()

    buffer = BytesIO()
    p = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    p.setFont("DejaVu", 16)
    p.drawString(2*cm, height - 2*cm, "Отчёт о самочувствии")
    p.setFont("DejaVu", 10)
    p.drawString(2*cm, height - 2.5*cm, f"Пользователь: {current_user.email}")
    p.drawString(2*cm, height - 3*cm, f"Дата отчёта: {datetime.now().strftime('%d.%m.%Y')}")

    y = height - 4*cm
    p.setFont("DejaVu", 12)
    p.drawString(2*cm, y, "Последние записи:")
    y -= 0.7*cm

    p.setFont("DejaVu", 9)
    for e in entries:
        if y < 2*cm:
            p.showPage()
            y = height - 2*cm
            p.setFont("DejaVu", 9)

        date_str = e.created_at.strftime("%d.%m.%Y %H:%M")
        line = f"{date_str} | Настроение: {e.mood}/10 | Энергия: {e.energy}/10 | Сон: {e.sleep_hours}ч"
        p.drawString(2*cm, y, line)
        y -= 0.5*cm

        extra = []
        if e.pulse: extra.append(f"Пульс: {e.pulse}")
        if e.pressure: extra.append(f"Давление: {e.pressure}")
        if e.temperature: extra.append(f"Темп.: {e.temperature}°C")
        if e.meds: extra.append(f"Лекарства: {e.meds}")
        if extra:
            p.drawString(2.5*cm, y, " | ".join(extra))
            y -= 0.5*cm

        if e.symptoms:
            p.drawString(2.5*cm, y, f"Симптомы: {e.symptoms}")
            y -= 0.5*cm
        if e.notes:
            p.drawString(2.5*cm, y, f"Заметки: {e.notes[:80]}")
            y -= 0.5*cm

        y -= 0.3*cm

    p.showPage()
    p.save()
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=health_report.pdf"})