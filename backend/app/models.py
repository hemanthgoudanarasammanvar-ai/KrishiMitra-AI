
from datetime import datetime
from sqlalchemy import (
    Column, DateTime, Integer, String,
    Float, ForeignKey, Text, Boolean
)
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    preferred_language = Column(String(30), default="Kannada", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Crop(Base):
    __tablename__ = "crops"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    crop_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), nullable=False)
    quantity_kg = Column(Float, nullable=False)
    expected_price_per_kg = Column(Float, nullable=False)
    location = Column(String(200), nullable=False)
    quality = Column(String(80), nullable=False)
    description = Column(Text, nullable=True)

    status = Column(String(20), default="active", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Bid(Base):
    __tablename__ = "bids"

    id = Column(Integer, primary_key=True, index=True)

    crop_id = Column(Integer, ForeignKey("crops.id"), nullable=False, index=True)
    buyer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    offered_price_per_kg = Column(Float, nullable=False)
    quantity_kg = Column(Float, nullable=False)

    message = Column(Text, nullable=True)

    status = Column(String(20), default="pending", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)

    recipient_id = Column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )

    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), default="general", nullable=False)

    related_bid_id = Column(Integer, ForeignKey("bids.id"), nullable=True)
    related_crop_id = Column(Integer, ForeignKey("crops.id"), nullable=True)

    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
