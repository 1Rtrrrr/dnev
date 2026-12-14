from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from database import Base

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    created_at = Column(DateTime, server_default=func.now())

class Entry(Base):
    __tablename__ = "entries"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, server_default=func.now())
    mood = Column(Integer)
    energy = Column(Integer)
    sleep_hours = Column(Float)
    symptoms = Column(Text)
    pulse = Column(Integer, nullable=True)
    pressure = Column(String, nullable=True)
    temperature = Column(Float, nullable=True)
    meds = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
