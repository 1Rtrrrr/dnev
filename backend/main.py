import os
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from database import Base, engine, get_db
import models, schemas, auth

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
        # Расшифровываем токен
        payload = jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id_str = payload.get("sub")
        if user_id_str is None:
            raise HTTPException(status_code=401, detail="Неверный токен")
        user_id = int(user_id_str)
    except (JWTError, ValueError):
        raise HTTPException(status_code=401, detail="Неверный или истёкший токен")
    
    # Ищем пользователя в базе
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")
    return user

def get_openai_client():
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        raise HTTPException(503, "OPENROUTER_API_KEY не настроен")
    from openai import OpenAI
    return OpenAI(
        api_key=key,
        base_url="https://openrouter.ai/api/v1"
    )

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
    # Записываем ID текущего пользователя, а не хардкод 1
    e = models.Entry(user_id=current_user.id, **entry.model_dump())
    db.add(e); db.commit(); db.refresh(e)
    return e

@app.get("/entries", response_model=list[schemas.EntryOut])
def list_entries(db: Session = Depends(get_db), current_user: models.User = Depends(get_current_user)):
    return db.query(models.Entry).filter(models.Entry.user_id == current_user.id).order_by(models.Entry.created_at.desc()).all()

@app.get("/ai/summary")
def ai_summary(db: Session = Depends(get_db)):
    entries = db.query(models.Entry).order_by(models.Entry.created_at.desc()).limit(30).all()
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
