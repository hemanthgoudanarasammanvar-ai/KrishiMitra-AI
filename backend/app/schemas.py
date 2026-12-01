
from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ConfigDict,
    field_validator
)


# =========================
# AUTHENTICATION SCHEMAS
# =========================

class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["farmer", "buyer"]
    preferred_language: str = Field(default="Kannada", max_length=30)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    preferred_language: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# =========================
# CROP MARKETPLACE SCHEMAS
# =========================

class CropCreate(BaseModel):
    crop_name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=80)
    quantity_kg: float = Field(gt=0)
    expected_price_per_kg: float = Field(gt=0)
    location: str = Field(min_length=2, max_length=200)
    quality: str = Field(min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("crop_name", "category", "location", "quality")
    @classmethod
    def validate_text(cls, value):
        if not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()


class CropUpdate(BaseModel):
    crop_name: str | None = Field(default=None, min_length=2, max_length=120)
    category: str | None = Field(default=None, min_length=2, max_length=80)
    quantity_kg: float | None = Field(default=None, gt=0)
    expected_price_per_kg: float | None = Field(default=None, gt=0)
    location: str | None = Field(default=None, min_length=2, max_length=200)
    quality: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=1000)
    status: Literal["active", "sold"] | None = None


class CropResponse(BaseModel):
    id: int
    farmer_id: int
    crop_name: str
    category: str
    quantity_kg: float
    expected_price_per_kg: float
    location: str
    quality: str
    description: str | None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# =========================
# BUYER BIDDING SCHEMAS
# =========================

class BidCreate(BaseModel):
    crop_id: int = Field(gt=0)
    offered_price_per_kg: float = Field(gt=0)
    quantity_kg: float = Field(gt=0)
    message: str | None = Field(default=None, max_length=1000)


class BidStatusUpdate(BaseModel):
    status: Literal["accepted", "rejected"]


class BidResponse(BaseModel):
    id: int
    crop_id: int
    buyer_id: int
    farmer_id: int
    offered_price_per_kg: float
    quantity_kg: float
    message: str | None
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
