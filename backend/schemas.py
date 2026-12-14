
from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional

class UserCreate(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: int
    email: str
    class Config: from_attributes = True

class EntryCreate(BaseModel):
    mood: int
    energy: int
    sleep_hours: float
    symptoms: str = ""
    pulse: Optional[int] = None
    pressure: Optional[str] = None
    temperature: Optional[float] = None
    meds: Optional[str] = None
    notes: Optional[str] = None

class EntryOut(EntryCreate):
    id: int
    created_at: datetime
    class Config: from_attributes = True
